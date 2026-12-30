// Which page of the Web tool is showing: the flat codex, the orrery (the same
// web, in the round), or the crossword (a web of its own, on a grid). Kept in its own module so render, input, and
// the HUD can all read it without a cycle.

export type PageMode = "codex" | "orrery" | "crossword";

const KEY = "wordplay-codex-page";

export const V = {
  page: "codex" as PageMode,
};

const PAGE_TITLES = {
  orrery: "the orrery — the codex in the round",
  crossword: "the crossword — a web that writes itself across an endless grid",
};

let onChange: () => void = () => {};

/** The HUD registers here to re-dress itself when the page turns. */
export function onPageChange(fn: () => void): void {
  onChange = fn;
}

export function loadPage(): void {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === "codex" || saved === "orrery" || saved === "crossword") V.page = saved;
  } catch {
    // storage unavailable — the page just doesn't persist
  }
}

export function setPage(p: PageMode): void {
  V.page = p;
  try {
    localStorage.setItem(KEY, p);
  } catch {
    // ignore
  }
  for (const [page, title] of Object.entries(PAGE_TITLES)) {
    document.body.classList.toggle(`in-${page}`, p === page);
    const btn = document.getElementById(page);
    if (!btn) continue;
    btn.classList.toggle("on", p === page);
    btn.title = p === page ? "back to the flat codex" : title;
  }
  onChange();
}

/** Open a page, or return to the codex if it is already open. */
export function togglePage(p: PageMode): void {
  setPage(V.page === p ? "codex" : p);
}
