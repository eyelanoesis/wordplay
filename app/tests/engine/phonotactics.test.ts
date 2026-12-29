// TS-only: pronounceability has no Swift twin (the native app is frozen).
// Exact scores rest on hand-set weights, so these pin orderings and the
// legality cap over the real lexicon instead.
import { describe, test, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { WordList } from "../../src/engine/wordList";
import { PhoneticDictionary } from "../../src/engine/phonetics";
import { FusionFinder } from "../../src/engine/fusion";
import { Phonotactics } from "../../src/engine/phonotactics";
import { ConnectionWeb } from "../../src/engine/connections";
import { CrypticHelper } from "../../src/engine/cryptic";
import { WordLadder } from "../../src/engine/wordLadder";

const here = dirname(fileURLToPath(import.meta.url));
const data = (name: string): string =>
  readFileSync(join(here, "..", "..", "public", "data", name), "utf-8");

describe("Phonotactics", () => {
  const phonetics = PhoneticDictionary.fromLexicon(data("lexicon.txt"));
  const phonotactics = new Phonotactics(phonetics);
  const rate = (phones: string) => phonotactics.rate(phones.split(" "));
  const rateWord = (word: string) => phonotactics.rate(phonetics.pronunciations(word)[0]!);

  test("harderClustersScoreLower", () => {
    const scores = ["cat", "brain", "spring", "texts", "strengths"].map((w) => rateWord(w).score);
    expect(scores[0]).toBe(100); // single consonants are free
    for (let i = 1; i < scores.length; i++) expect(scores[i]).toBeLessThan(scores[i - 1]!);
  });

  test("rareVowelsAreNotPenalized", () => {
    expect(rateWord("joy").score).toBe(100);
  });

  test("illegalClustersAreCapped", () => {
    // bnick, tlap, a word-initial "ng", a word-final "h"
    for (const phones of ["B N IH K", "T L AE P", "NG AA S", "AE HH"]) {
      const r = rate(phones);
      expect(r.legal).toBe(false);
      expect(r.score).toBeLessThanOrEqual(20);
    }
    expect(rate("B L IH K").legal).toBe(true); // blick: not a word, but could be
  });

  test("consonantsAloneAreUnsayable", () => {
    expect(rate("P T K")).toEqual({ score: 0, legal: false });
  });

  test("medialClustersSplitAcrossSyllables", () => {
    // "explain" is ek·splain: /K S P L/ is no onset, but its split is easy.
    expect(rate("K S P L EY N").legal).toBe(false);
    expect(rateWord("explain").legal).toBe(true);
    expect(rateWord("explain").score).toBeGreaterThan(rateWord("texts").score);
  });

  test("rareInflectedEndingsAreStillEnglish", () => {
    for (const w of ["texts", "sixths", "strengths"]) expect(rateWord(w).legal).toBe(true);
  });

  test("fusionsCarryTheirScore", () => {
    const finder = new FusionFinder(phonetics, WordList.fromText(data("enable.txt")));
    const fusions = finder.fusions("angel", ["before"], 2, 1000);
    const brangel = fusions.find((f) => f.partner === "brain")!;
    expect(brangel.spelling).toBe("brangel");
    expect(brangel.pronounceability).toEqual(phonotactics.rate(brangel.fusedPhones));
    const strangel = fusions.find((f) => f.partner === "strange")!;
    expect(strangel.pronounceability.score).toBeLessThan(brangel.pronounceability.score);
  });

  test("fusionDetailShowsTheScore", () => {
    const list = new WordList(["brain", "angel"]);
    const web = new ConnectionWeb({
      cryptic: new CrypticHelper(list),
      ladder: new WordLadder(list),
      phonetics,
      fusion: new FusionFinder(phonetics, list),
    });
    const [node] = web.connections("angel", 5, new Set(["fusion"]));
    expect(node?.detail).toMatch(/^brain ⋈ angel → “brangel” · sayable \d+\/100$/);
  });
});
