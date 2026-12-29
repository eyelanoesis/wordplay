// Boot the codex: load data, build the engines, wake the page.
import "./codex/styles.css";
import { loadData } from "./codex/dataSource";
import { initEngines } from "./codex/engineAdapter";
import { loadSettings } from "./codex/settings";
import { initHud } from "./codex/hud";
import { bindInput } from "./codex/input";
import { startRendering } from "./codex/render";
import { M, record, restore, startEvolutionLoop, updateCount } from "./codex/model";
import { initCrossword, startCrosswordLoop } from "./codex/crossword";
import { loadPage, setPage, togglePage, V } from "./codex/view";

async function boot(): Promise<void> {
  const data = await loadData();
  initEngines(data);
  loadSettings();
  loadPage();
  initHud();
  bindInput();
  const restored = restore();
  if (restored > 0) record(`the codex remembers: ${restored} inscriptions restored.`);
  updateCount();
  initCrossword();
  setPage(V.page); // reflect the saved page in the body class + button
  document.getElementById("orrery")?.addEventListener("click", () => togglePage("orrery"));
  document.getElementById("crossword")?.addEventListener("click", () => togglePage("crossword"));
  startRendering();
  startEvolutionLoop();
  startCrosswordLoop();
  document.getElementById("boot")!.classList.add("gone");
  void M; // model is alive; the page draws from it every frame
}

boot().catch((e: unknown) => {
  const boot = document.getElementById("boot")!;
  boot.textContent = `the codex could not be bound: ${String(e)}`;
});
