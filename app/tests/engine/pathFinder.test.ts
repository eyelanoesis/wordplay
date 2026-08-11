// Ported from Tests/AnagramEngineTests/PathFinderTests.swift
import { describe, test, expect } from "vitest";
import { PathFinder, ALL_PATH_RELATIONS } from "../../src/engine/pathFinder";
import { CrypticHelper } from "../../src/engine/cryptic";
import { WordLadder } from "../../src/engine/wordLadder";
import { PhoneticDictionary } from "../../src/engine/phonetics";
import { FusionFinder } from "../../src/engine/fusion";
import { WordList } from "../../src/engine/wordList";
import type { Relation } from "../../src/engine/connections";

const pathCMU = `
brain B R EY1 N
rain R EY1 N
reign R EY1 N
rein R EY1 N
ruin R UW1 AH0 N
dog D AO1 G
cog K AO1 G
cot K AA1 T
cat K AE1 T
`;

function makePathFinder(words: string[]): PathFinder {
  const list = new WordList(words);
  const phonetics = new PhoneticDictionary(pathCMU);
  return new PathFinder({
    cryptic: new CrypticHelper(list),
    ladder: new WordLadder(list),
    phonetics,
    fusion: new FusionFinder(phonetics, list),
  });
}

describe("PathFinder", () => {
  test("classicLadderPath", () => {
    const finder = makePathFinder(["cat", "cot", "cog", "dog"]);
    const steps = finder.path("cat", "dog");
    expect(steps?.map((s) => s.word)).toEqual(["cat", "cot", "cog", "dog"]);
    expect(steps?.slice(1).every((s) => s.relation === "oneLetter")).toBe(true);
  });

  test("mixedDimensionPathBeatsSingleDimension", () => {
    // ruin → rain is a letter step; rain → reign only connects by sound.
    // No pure letter-ladder or pure sound chain can make this trip alone.
    const finder = makePathFinder(["ruin", "rain", "reign"]);
    const steps = finder.path("ruin", "reign");
    expect(steps?.map((s) => s.word)).toEqual(["ruin", "rain", "reign"]);
    expect(steps?.[1]?.relation).toBe("oneLetter");
    const last = steps?.[steps.length - 1]?.relation;
    expect(last === "homophone" || last === "rhyme").toBe(true);
  });

  test("directRhymeIsOneHop", () => {
    // brain and reign share the /EY N/ tail — connected in a single hop.
    const finder = makePathFinder(["brain", "reign"]);
    const steps = finder.path("brain", "reign");
    expect(steps?.length).toBe(2);
  });

  test("unreachableReturnsNil", () => {
    const finder = makePathFinder(["cat", "dog"]); // no bridge words at all
    expect(finder.path("cat", "dog")).toBeNull();
  });

  test("sameWordIsTrivialPath", () => {
    expect(makePathFinder(["cat"]).path("cat", "cat")?.length).toBe(1);
  });

  // ── The Ninefold Way: opt-in search across all nine dimensions ──
  // The default road is still the classic six (see realData: fire→firm→term→
  // water is unchanged). Passing ALL_PATH_RELATIONS opens the deep road.

  test("classicRoadIsUnchangedByDefault", () => {
    // The default relations arg is the classic six — reversal/association are
    // NOT searched unless explicitly requested, so old behavior is preserved.
    const finder = makePathFinder(["cat", "cot", "cog", "dog"]);
    const steps = finder.path("cat", "dog");
    expect(steps?.map((s) => s.word)).toEqual(["cat", "cot", "cog", "dog"]);
  });

  test("reversalIsCrossableOnTheDeepRoad", () => {
    // A reversed word shares all of the original's letters, so ANAGRAM (which
    // the codex enumerates first) usually claims it. To see the reversal
    // dimension in isolation, search with anagram excluded: star ⇄ rats.
    const finder = makePathFinder(["star", "rats"]);
    const revOnly: ReadonlySet<Relation> = new Set<Relation>(["reversal"]);
    // reversal needs the word list injected:
    const list = new WordList(["star", "rats"]);
    const phonetics = new PhoneticDictionary(pathCMU);
    const withWords = new PathFinder({
      cryptic: new CrypticHelper(list),
      ladder: new WordLadder(list),
      phonetics,
      fusion: new FusionFinder(phonetics, list),
      words: list,
    });
    const steps = withWords.path("star", "rats", 60_000, revOnly);
    expect(steps?.map((s) => s.word)).toEqual(["star", "rats"]);
    expect(steps?.[1]?.relation).toBe("reversal");
    void finder;
  });

  test("associationIsCrossableOnTheDeepRoad", () => {
    // A semantic leap the letters and sounds could never make: king → queen,
    // joined only because they keep company. Only reachable on the deep road.
    const list = new WordList(["king", "queen"]);
    const phonetics = new PhoneticDictionary(pathCMU);
    const finder = new PathFinder({
      cryptic: new CrypticHelper(list),
      ladder: new WordLadder(list),
      phonetics,
      fusion: new FusionFinder(phonetics, list),
      words: list,
      associations: (w) => (w === "king" ? ["queen"] : w === "queen" ? ["king"] : []),
    });
    // classic road cannot connect them at all…
    expect(finder.path("king", "queen")).toBeNull();
    // …but the Ninefold Way leaps by meaning.
    const deep = finder.path("king", "queen", 60_000, ALL_PATH_RELATIONS);
    expect(deep?.map((s) => s.word)).toEqual(["king", "queen"]);
    expect(deep?.[1]?.relation).toBe("association");
  });

  test("distinctiveRelationsClaimBeforeAssociation", () => {
    // On the deep road, when a word is reachable both by a letter step and by
    // association, the more distinctive relation wins (association enumerated last).
    const list = new WordList(["cat", "cot"]);
    const phonetics = new PhoneticDictionary(pathCMU);
    const finder = new PathFinder({
      cryptic: new CrypticHelper(list),
      ladder: new WordLadder(list),
      phonetics,
      fusion: new FusionFinder(phonetics, list),
      words: list,
      associations: (w) => (w === "cat" ? ["cot"] : []),
    });
    const steps = finder.path("cat", "cot", 60_000, ALL_PATH_RELATIONS);
    expect(steps?.[1]?.relation).toBe("oneLetter"); // not "association"
  });
});
