import { getState, updateState, onStateChanged, hatLadeFehler } from "./store.js?v=54";
import "./kategorienDialog.js?v=54";
import "./wiederkehrendDialog.js?v=54";
import "./stromAutoDialog.js?v=54";
import "./collapsibleHints.js?v=54";
import "./notizen.js?v=54";
import "./hilfeDialog.js?v=54";
import { verarbeiteVorschlagAusUrl } from "./vorschlaegeDialog.js?v=54";
import { renderBudgetTab } from "./budgetTab.js?v=54";
import { renderVermoegenTab } from "./vermoegenTab.js?v=54";
import { renderProjectionTab } from "./projectionTab.js?v=54";
import { renderEinnahmenAusgabenTab } from "./einnahmenAusgabenTab.js?v=54";
import { renderCompareTab } from "./compareTab.js?v=54";
import { renderIstkostenTab } from "./istkostenTab.js?v=54";
import { renderRenditeTab } from "./renditeTab.js?v=54";
import { renderBackupTab } from "./backupTab.js?v=54";
import { starteSync } from "./sync.js?v=54";
import "./syncTab.js?v=54";
import { ladeAppVersion } from "./version.js?v=54";
import { ermittleFaelligeBuchungen, wendeFaelligeBuchungenAn } from "./wiederkehrendeBuchungen.js?v=54";

const tabPanels = Array.from(document.querySelectorAll(".tab-panel"));

function activateTab(name) {
  tabPanels.forEach(function (panel) { panel.classList.toggle("active", panel.id === "tab-" + name); });
  window.scrollTo(0, 0);
  renderAll();
}

// Home-Karten UND "‹ zurück"-Buttons in den einzelnen Bereichen tragen
// beide data-tab (analog Flugbuch: Karten-Startmenü + Zurück-Pfeil je
// Unterseite, hier als eine gemeinsame SPA statt echter Unterseiten).
document.querySelectorAll("[data-tab]").forEach(function (el) {
  el.addEventListener("click", function () { activateTab(el.dataset.tab); });
});

function renderAll() {
  renderBudgetTab();
  renderVermoegenTab();
  renderProjectionTab();
  renderEinnahmenAusgabenTab();
  renderCompareTab();
  renderIstkostenTab();
  renderRenditeTab();
  renderBackupTab();
}

// Warnbanner: Speichern im Browser-Speicher kann scheitern (voll/blockiert),
// ohne dass sich die App sonst anders verhält -- das muss sichtbar sein.
const warnungEl = document.getElementById("speicher-warnung");
function zeigeWarnung(text) {
  warnungEl.textContent = text;
  warnungEl.hidden = !text;
}
document.addEventListener("speicherstatus", function (e) {
  zeigeWarnung(e.detail.ok ? "" : "⚠ Die letzte Änderung konnte nicht im Browser gespeichert werden (Speicher voll oder blockiert). Bitte jetzt unter „Service“ ein Backup sichern und Platz schaffen.");
});
if (hatLadeFehler()) {
  zeigeWarnung("⚠ Die gespeicherten Daten waren nicht lesbar. Eine Rohkopie liegt im Browser-Speicher (Schlüssel „budgetprojektion-defekt-sicherung“). Bitte ein Backup importieren, bevor du weiterarbeitest.");
}

onStateChanged(renderAll);
renderAll();
ladeAppVersion();
// Erst abgleichen (falls verbunden), dann fällige Buchungen prüfen -- sonst
// erzeugen zwei Geräte dieselbe Miete doppelt.
starteSync().then(pruefeWiederkehrendeBuchungenBeimStart);
verarbeiteVorschlagAusUrl();

// Beim App-Start prüfen, ob wiederkehrende Buchungen (Miete, Abos, ...)
// fällig sind und daraus automatisch echte Buchungen erzeugen, siehe
// wiederkehrendeBuchungen.js. Läuft nach dem ersten Rendern im Hintergrund
// weiter (Kursabfragen bei Fremdwährung sind async); state-changed löst
// danach automatisch ein renderAll() aus.
async function pruefeWiederkehrendeBuchungenBeimStart() {
  if (getState().wiederkehrendeBuchungen.length === 0) return;

  const ergebnis = await ermittleFaelligeBuchungen(getState());
  if (ergebnis.neueBuchungen.length > 0) {
    updateState(function (s) { wendeFaelligeBuchungenAn(s, ergebnis); });
  }

  if (ergebnis.unvollstaendig.length > 0) {
    const namen = ergebnis.unvollstaendig.map(function (u) { return u.name; }).join(", ");
    const weiter = confirm(
      "Für folgende wiederkehrende Buchungen gibt es noch mehr fällige Termine, als auf einmal erzeugt werden (mehr als 60 seit dem Startdatum): " +
      namen + ".\n\nAlle weiteren jetzt ebenfalls erzeugen?"
    );
    if (weiter) {
      const regelIds = ergebnis.unvollstaendig.map(function (u) { return u.regelId; });
      const weitereErgebnis = await ermittleFaelligeBuchungen(getState(), { limit: 100000, nurRegelIds: regelIds });
      updateState(function (s) { wendeFaelligeBuchungenAn(s, weitereErgebnis); });
    }
  }
}
