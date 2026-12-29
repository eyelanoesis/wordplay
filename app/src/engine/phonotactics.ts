// TS-only (no Swift twin — the native app is frozen at v7.2.0).
import { PhoneticDictionary } from "./phonetics";

export interface Pronounceability {
  /** 0–100: how easily an English speaker could say it */
  score: number;
  /** false when some consonant run can't be split into English syllables */
  legal: boolean;
}

/**
 * Share of the lexicon that must start with a cluster before it counts as an
 * English onset (3 of ~51k words): those below are mostly loans (kvetch,
 * zloty). Codas need only one word — the rare ones are real English, stacked
 * up by inflection (texts, sixths).
 */
const ONSET_SHARE = 5e-5;

// The weights below are judgment calls, tuned by eye on real fusions rather
// than fitted to listener data. Change them freely; the tests pin orderings
// and the legality cap, not exact scores.
/** Cost of a run of n consonants: this × (n − 1)². */
const LENGTH_WEIGHT = 4;
/** Cost per bit of rarity past FREE_BITS, against other runs in the same position. */
const RARITY_WEIGHT = 1.5;
const FREE_BITS = 4;
/** Cost of consonants meeting across a syllable break. */
const JUNCTION_COST = 4;
/** No illegal stream scores above this. */
const ILLEGAL_CAP = 20;

type Edge = "onset" | "coda";

interface Run {
  place: Edge | "medial";
  phones: string[];
}

/** Every ARPABET vowel starts with A/E/I/O/U and no consonant does. */
const isVowel = (phone: string): boolean => /^[AEIOU]/.test(phone);

/**
 * How pronounceable an invented word is, judged by its consonant runs against
 * those of the real lexicon. Vowels and single consonants are free.
 *
 * Legality alone can't rank fusions: both parents are real words sharing 2+
 * phones, so nearly every fusion is legal. The graded part — how long and how
 * rare each run is — does the work; legality is a cap for the rest.
 */
export class Phonotactics {
  private readonly counts: Record<Edge, Map<string, number>> = { onset: new Map(), coda: new Map() };
  private readonly totals: Record<Edge, number> = { onset: 0, coda: 0 };
  private readonly minOnset: number;

  constructor(phonetics: PhoneticDictionary) {
    const lexicon = phonetics.allStrippedPronunciations();
    this.minOnset = Math.max(1, Math.ceil(lexicon.length * ONSET_SHARE));
    for (const { phones } of lexicon) {
      for (const { place, phones: run } of consonantRuns(phones) ?? []) {
        if (place === "medial") continue; // only word edges show what a syllable may start or end with
        const key = run.join(" ");
        this.counts[place].set(key, (this.counts[place].get(key) ?? 0) + 1);
        this.totals[place]++;
      }
    }
  }

  /** Rate a stress-stripped phoneme stream. */
  rate(phones: string[]): Pronounceability {
    const runs = consonantRuns(phones);
    if (!runs) return { score: 0, legal: false }; // no vowel, no syllable
    let cost = 0;
    let legal = true;
    for (const { place, phones: run } of runs) {
      const c = place === "medial" ? this.medialCost(run) : this.edgeCost(place, run);
      if (c === null) legal = false;
      else cost += c;
    }
    const score = Math.max(0, Math.round(100 - cost));
    return { score: legal ? score : Math.min(score, ILLEGAL_CAP), legal };
  }

  /**
   * A run between vowels belongs to two syllables (ek·splain), so it costs
   * its easiest legal split. Null when no split is legal.
   */
  private medialCost(run: string[]): number | null {
    let best: number | null = null;
    for (let i = 0; i <= run.length; i++) {
      const coda = this.edgeCost("coda", run.slice(0, i));
      const onset = this.edgeCost("onset", run.slice(i));
      if (coda === null || onset === null) continue;
      const cost = coda + onset + (i > 0 && i < run.length ? JUNCTION_COST : 0);
      if (best === null || cost < best) best = cost;
    }
    return best;
  }

  /** Cost of a run at a syllable's edge; null when English has no such edge. */
  private edgeCost(place: Edge, run: string[]): number | null {
    if (run.length === 0) return 0; // a syllable may start or end on its vowel
    const count = this.counts[place].get(run.join(" ")) ?? 0;
    if (count < (place === "onset" ? this.minOnset : 1)) return null;
    if (run.length === 1) return 0;
    const bits = Math.log2(this.totals[place] / count);
    return LENGTH_WEIGHT * (run.length - 1) ** 2 + RARITY_WEIGHT * Math.max(0, bits - FREE_BITS);
  }
}

/** The stream's consonant runs by position, or null if it has no vowel. */
function consonantRuns(phones: string[]): Run[] | null {
  const runs: Run[] = [];
  let run: string[] = [];
  let seenVowel = false;
  for (const phone of phones) {
    if (!isVowel(phone)) {
      run.push(phone);
      continue;
    }
    if (run.length > 0) runs.push({ place: seenVowel ? "medial" : "onset", phones: run });
    run = [];
    seenVowel = true;
  }
  if (!seenVowel) return null;
  if (run.length > 0) runs.push({ place: "coda", phones: run });
  return runs;
}
