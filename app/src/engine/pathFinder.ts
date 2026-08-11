// Ported from Sources/AnagramEngine/PathFinder.swift
import { CrypticHelper } from "./cryptic";
import { WordLadder } from "./wordLadder";
import { PhoneticDictionary } from "./phonetics";
import { FusionFinder } from "./fusion";
import { WordList } from "./wordList";
import { ALL_RELATIONS, type Relation, type AssociationsProvider } from "./connections";

/** The six dimensions the path has always crossed — the classic road that
 * yields the canonical `fire → firm → term → water`. The default. */
export const CLASSIC_PATH_RELATIONS: ReadonlySet<Relation> = new Set<Relation>([
  "homophone",
  "anagram",
  "oneLetter",
  "hidden",
  "rhyme",
  "fusion",
]);

/** All nine dimensions — the Ninefold Way. Adds audible (♃), reversal (♆),
 * and, most powerfully, association (♅): a road that may leap by *meaning*. */
export const ALL_PATH_RELATIONS: ReadonlySet<Relation> = new Set(ALL_RELATIONS);

export interface PathStep {
  word: string;
  /** Relation used to arrive here from the previous step; null for the start. */
  relation: Relation | null;
  detail: string;
}

export interface PathFinderDeps {
  cryptic: CrypticHelper;
  ladder: WordLadder;
  phonetics?: PhoneticDictionary;
  fusion?: FusionFinder;
  /** needed for the reversal dimension (is the word backwards a word?) */
  words?: WordList;
  /** semantic neighbors, for the association dimension */
  associations?: AssociationsProvider;
}

/** Association fan-out is dense and bidirectional; cap it per node so the
 * BFS frontier can't balloon past the maxVisited budget. */
const ASSOCIATION_CAP = 12;

/**
 * Six-degrees mode: the shortest chain between any two words, where each hop
 * may cross a *different* dimension. The road may travel all nine dimensions —
 * anagram, one-letter, homophone, rhyme, fusion, hidden, audible, reversal,
 * association — so it delivers on the codex's full promise: proof, one path at
 * a time, that everything is connected.
 */
export class PathFinder {
  private readonly deps: PathFinderDeps;

  constructor(deps: PathFinderDeps) {
    this.deps = deps;
  }

  /**
   * Bidirectional breadth-first search over the mixed-relation graph
   * (treated as undirected): expand the smaller frontier from each end
   * until the two waves meet. Fusion edges are expensive (a full-dictionary
   * scan), so only the two endpoints get them. Returns null if no path
   * exists within `maxVisited` explored words.
   */
  path(
    start: string,
    goal: string,
    maxVisited = 60_000,
    relations: ReadonlySet<Relation> = CLASSIC_PATH_RELATIONS,
  ): PathStep[] | null {
    const s = start.toLowerCase(),
      t = goal.toLowerCase();
    if (s.length === 0 || t.length === 0) return null;
    if (s === t) return [{ word: s, relation: null, detail: "already there" }];

    const parentF = new Map<string, [string, Relation]>();
    const parentB = new Map<string, [string, Relation]>();
    const visitedF = new Set([s]),
      visitedB = new Set([t]);
    let frontierF = [s],
      frontierB = [t];

    while (
      frontierF.length > 0 &&
      frontierB.length > 0 &&
      visitedF.size + visitedB.size < maxVisited
    ) {
      const forward = frontierF.length <= frontierB.length;
      const nextFrontier: string[] = [];
      for (const u of forward ? frontierF : frontierB) {
        for (const [v, relation] of this.neighbors(u, u === s || u === t, relations)) {
          if (forward) {
            if (visitedF.has(v)) continue;
            visitedF.add(v);
            parentF.set(v, [u, relation]);
            if (visitedB.has(v)) return join(v, s, t, parentF, parentB);
          } else {
            if (visitedB.has(v)) continue;
            visitedB.add(v);
            parentB.set(v, [u, relation]);
            if (visitedF.has(v)) return join(v, s, t, parentF, parentB);
          }
          nextFrontier.push(v);
        }
      }
      if (forward) frontierF = nextFrontier;
      else frontierB = nextFrontier;
    }
    return null;
  }

  /**
   * Cheap-to-enumerate edges. Ordered so that when several relations reach
   * the same word in one layer, the more distinctive one claims the hop
   * (rhyme last — its fan-out is huge and bland).
   */
  private neighbors(
    u: string,
    isEndpoint: boolean,
    relations: ReadonlySet<Relation>,
  ): Array<[string, Relation]> {
    const { cryptic, ladder, phonetics, fusion, words, associations } = this.deps;
    const out: Array<[string, Relation]> = [];
    const on = (r: Relation): boolean => relations.has(r);

    if (phonetics && on("homophone")) {
      for (const w of phonetics.homophones(u)) out.push([w, "homophone"]);
    }
    if (on("anagram")) {
      for (const w of cryptic.anagramWords(u)) if (w !== u) out.push([w, "anagram"]);
    }
    if (on("oneLetter")) {
      for (const w of ladder.changeOneLetter(u)) out.push([w, "oneLetter"]);
      for (const w of ladder.dropOneLetter(u)) out.push([w, "oneLetter"]);
      for (const w of ladder.addOneLetter(u)) out.push([w, "oneLetter"]);
    }
    // Reversal: the word read backwards, if the dictionary knows it (at most
    // one). Note it shares all of u's letters, so when anagram is also enabled
    // that dimension — enumerated first — will usually claim the same word.
    if (words && on("reversal")) {
      const rev = [...u].reverse().join("");
      if (rev !== u && words.contains(rev)) out.push([rev, "reversal"]);
    }
    if (on("hidden")) {
      for (const h of cryptic.hiddenWords(u, 3)) if (h.word !== u) out.push([h.word, "hidden"]);
    }
    // Audible: words heard inside u's own pronunciation — a bounded per-word scan.
    if (fusion && on("audible")) {
      for (const w of fusion.audibleWords(u)) if (w !== u) out.push([w, "audible"]);
    }
    // Fusion is a full-dictionary scan — only the two endpoints pay for it.
    if (isEndpoint && fusion && on("fusion")) {
      for (const f of fusion.fusions(u, ["before", "after"], 2, 15)) {
        out.push([f.partner, "fusion"]);
      }
    }
    // Rhyme and association have the widest, blandest fan-out — last, so a more
    // distinctive relation claims a word first when several reach it.
    if (phonetics && on("rhyme")) {
      for (const w of phonetics.rhymes(u)) out.push([w, "rhyme"]);
    }
    if (associations && on("association")) {
      for (const w of associations(u, ASSOCIATION_CAP)) if (w !== u) out.push([w, "association"]);
    }
    return out;
  }
}

/** Stitch the two half-paths together at the meeting word. */
function join(
  meeting: string,
  s: string,
  t: string,
  parentF: Map<string, [string, Relation]>,
  parentB: Map<string, [string, Relation]>,
): PathStep[] {
  const forward: PathStep[] = [];
  let cursor = meeting;
  while (cursor !== s) {
    const p = parentF.get(cursor);
    if (!p) break;
    forward.push({ word: cursor, relation: p[1], detail: phrase(p[1], p[0], cursor) });
    cursor = p[0];
  }
  forward.push({ word: s, relation: null, detail: "the journey begins" });
  const steps = forward.reverse();
  cursor = meeting;
  while (cursor !== t) {
    const p = parentB.get(cursor);
    if (!p) break;
    steps.push({ word: p[0], relation: p[1], detail: phrase(p[1], cursor, p[0]) });
    cursor = p[0];
  }
  return steps;
}

function phrase(r: Relation, a: string, b: string): string {
  switch (r) {
    case "anagram":
      return `${b}: the letters of ${a}, rearranged`;
    case "oneLetter":
      return `${b}: one letter away from ${a}`;
    case "homophone":
      return `${b}: pronounced exactly like ${a}`;
    case "rhyme":
      return `${b}: rhymes with ${a}`;
    case "fusion":
      return `${b} sound-overlaps ${a}`;
    case "hidden":
      return `${b} is spelled inside ${a}`;
    case "audible":
      return `you can hear ${b} inside ${a}`;
    case "reversal":
      return `${b}: ${a} spelled backwards`;
    case "association":
      return `${b} keeps company with ${a}`;
  }
}
