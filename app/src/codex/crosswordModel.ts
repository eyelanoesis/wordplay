// The living crossword's grid: words laid on an endless letter grid, crossing
// at shared letters. Pure state, no DOM.
//
// Ported 1:1 from `CrosswordModel` in the frozen Swift `WebExplorerView.swift`.
import type { Relation } from "../engine";

export interface Cell {
  x: number;
  y: number;
}

export interface Placed {
  /** the word */
  id: string;
  letters: string[];
  /** how it joined (null = seed) */
  relation: Relation | null;
  detail: string;
  start: Cell;
  horizontal: boolean;
  born: number;
  expanded: boolean;
  viral: boolean;
}

export const MAX_WORDS = 120;

export const cellKey = (c: Cell): string => `${c.x},${c.y}`;

export function cellOf(p: Placed, i: number): Cell {
  return p.horizontal
    ? { x: p.start.x + i, y: p.start.y }
    : { x: p.start.x, y: p.start.y + i };
}

export class CrosswordModel {
  placed: Placed[] = [];
  /** cell → letter */
  letters = new Map<string, string>();
  /** cell → the dimension that tints this crossing */
  crossings = new Map<string, Relation>();
  /** cell → indices into `placed` */
  private owners = new Map<string, number[]>();
  private wordIndex = new Map<string, number>();
  current: string | null = null;

  get isFull(): boolean {
    return this.placed.length >= MAX_WORDS;
  }

  entry(word: string): Placed | undefined {
    const i = this.wordIndex.get(word);
    return i === undefined ? undefined : this.placed[i];
  }

  clear(): void {
    this.placed = [];
    this.letters.clear();
    this.crossings.clear();
    this.owners.clear();
    this.wordIndex.clear();
    this.current = null;
  }

  seed(word: string, now: number): void {
    this.clear();
    const letters = [...word];
    this.commit({
      id: word,
      letters,
      relation: null,
      detail: "seed word",
      start: { x: 0 - Math.floor(letters.length / 2), y: 0 },
      horizontal: true,
      born: now,
      expanded: false,
      viral: false,
    });
    this.current = word;
  }

  /** Try to weave `word` into the grid, crossing `host` at a shared letter. */
  weave(
    word: string,
    host: string,
    relation: Relation,
    detail: string,
    viral: boolean,
    now: number,
  ): boolean {
    const hostEntry = this.entry(host);
    if (this.wordIndex.has(word) || this.isFull || !hostEntry) return false;
    const letters = [...word];

    // Middle-out over host letters, so the grid grows balanced.
    const middle = Math.floor(hostEntry.letters.length / 2);
    const hostOrder = hostEntry.letters
      .map((_, i) => i)
      .sort((a, b) => Math.abs(a - middle) - Math.abs(b - middle));

    for (const i of hostOrder) {
      const cross = cellOf(hostEntry, i);
      for (let j = 0; j < letters.length; j++) {
        if (letters[j] !== hostEntry.letters[i]) continue;
        const horizontal = !hostEntry.horizontal;
        const candidate: Placed = {
          id: word,
          letters,
          relation,
          detail,
          start: horizontal ? { x: cross.x - j, y: cross.y } : { x: cross.x, y: cross.y - j },
          horizontal,
          born: now,
          expanded: false,
          viral,
        };
        if (!this.fits(candidate)) continue;
        this.commit(candidate);
        this.crossings.set(cellKey(cross), relation);
        return true;
      }
    }
    return false;
  }

  markExpanded(word: string): void {
    const e = this.entry(word);
    if (e) e.expanded = true;
    this.current = word;
  }

  /** The topmost word on a cell. */
  wordAt(cell: Cell): string | null {
    const own = this.owners.get(cellKey(cell));
    return own ? this.placed[own[own.length - 1]!]!.id : null;
  }

  private occupied(x: number, y: number): boolean {
    return this.letters.has(cellKey({ x, y }));
  }

  private fits(candidate: Placed): boolean {
    let newCells = 0;
    for (let k = 0; k < candidate.letters.length; k++) {
      const c = cellOf(candidate, k);
      const existing = this.letters.get(cellKey(c));
      if (existing !== undefined) {
        if (existing !== candidate.letters[k]) return false; // letter conflict
        continue;
      }
      newCells++;
      // Crossword hygiene: a fresh cell may not sit flush beside an occupied one.
      const beside = candidate.horizontal
        ? this.occupied(c.x, c.y - 1) || this.occupied(c.x, c.y + 1)
        : this.occupied(c.x - 1, c.y) || this.occupied(c.x + 1, c.y);
      if (beside) return false;
    }
    // Must add something, and the ends must not extend another word.
    if (newCells === 0) return false;
    const before = cellOf(candidate, -1);
    const after = cellOf(candidate, candidate.letters.length);
    return !this.occupied(before.x, before.y) && !this.occupied(after.x, after.y);
  }

  private commit(entry: Placed): void {
    const idx = this.placed.length;
    this.placed.push(entry);
    this.wordIndex.set(entry.id, idx);
    entry.letters.forEach((ch, k) => {
      const key = cellKey(cellOf(entry, k));
      this.letters.set(key, ch);
      const own = this.owners.get(key);
      if (own) own.push(idx);
      else this.owners.set(key, [idx]);
    });
  }
}
