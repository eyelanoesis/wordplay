// Which page of the Web tool is showing: the flat codex, or the orrery
// (the same web, in the round). Kept in its own module so render, input, and
// the HUD can all read it without a cycle.

export type PageMode = "codex" | "orrery";

const KEY = "wordplay-codex-page";

export const V = {
  page: "codex" as PageMode,
};

export function loadPage(): void {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === "codex" || saved === "orrery") V.page = saved;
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
  document.body.classList.toggle("in-orrery", p === "orrery");
  const btn = document.getElementById("orrery");
  if (btn) {
    btn.classList.toggle("on", p === "orrery");
    btn.title = p === "orrery" ? "back to the flat codex" : "the orrery — the codex in the round";
  }
}

export function togglePage(): void {
  setPage(V.page === "codex" ? "orrery" : "codex");
}
