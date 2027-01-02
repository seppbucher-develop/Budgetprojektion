// Zentraler Zustand der App: wird komplett im localStorage gehalten,
// es gibt kein Backend. Andere Module lesen/ändern den Zustand nur über
// diese Funktionen, damit Persistenz und Änderungs-Events an einer Stelle bleiben.
import { migriereKategorien } from "./kategorien.js?v=55";
import { migriereTransaktionen } from "./transaktionen.js?v=55";
import { defaultStromAuto } from "./stromAuto.js?v=55";
import { migriereVermoegenKonten } from "./vermoegen.js?v=55";

// Gemeinsames Präfix aller localStorage-Schlüssel dieser App. Das Backup
// (siehe backup.js) sichert generisch JEDEN Schlüssel mit diesem Präfix,
// statt einzelne Schlüssel hart zu verdrahten — neue Schlüssel, die künftig
// dazukommen, werden dadurch automatisch mitgesichert.
export const STORAGE_PREFIX = "budgetprojektion.";
export const STORAGE_KEY = STORAGE_PREFIX + "state.v2";
// Rohkopie eines beim Laden nicht lesbaren Zustands (bewusst OHNE Präfix, damit
// sie weder ins Backup wandert noch vom nächsten Speichern überschrieben wird).
const DEFEKT_KEY = "budgetprojektion-defekt-sicherung";
let ladeFehler = false;
const BACKUP_META_KEY = STORAGE_PREFIX + "backupmeta.v1";

function defaultState() {
  return {
    version: 2,
    // Kategorien (z. B. "Wohnen") und Unterkategorien (z. B. "Miete") mit
    // stabiler ID als Primärschlüssel, siehe kategorien.js. budgetPosten
    // und realTransaktionen referenzieren diese IDs.
    kategorien: [],
    unterkategorien: [],
    budgetPosten: [],
    vermoegenKonten: [],
    vermoegenEintraege: [],
    einstellungen: {
      horizontJahre: 30,
      renditePct: 2,
      inflationPct: 0,
      // Cache-Strategie des Service Workers (siehe sw.js/js/backupTab.js):
      // false = stale-while-revalidate (Standard), true = network-first.
      cacheNetworkFirst: false
    },
    // Einnahmen/Ausgaben, direkt in der App gepflegt (siehe
    // einnahmenAusgabenTab.js). Jede Buchung trägt drei Daten: datum
    // (Buchungsdatum, für den Budgetvergleich), valutadatum (für Cashflow/
    // Rendite-Analyse) und erfasstAm (Zeitstempel der Erfassung, nur intern).
    realTransaktionen: [],
    // Vorlagen für automatisch zu erzeugende Buchungen (z. B. Miete, Abos),
    // siehe wiederkehrendeBuchungen.js. Erzeugte Buchungen landen als
    // normale, unabhängige Einträge in realTransaktionen.
    wiederkehrendeBuchungen: [],
    // Strom Auto: quartalsweise Stromrechnungen + monatliche Ladung ans
    // Elektroauto, siehe stromAuto.js. Daraus erzeugte Buchungen landen
    // (mit stromAutoQuartalId markiert) in realTransaktionen.
    stromAuto: defaultStromAuto(),
    // Notizen im Bereich "Service" (Text- und Todo-Zeilen), siehe notizen.js.
    notizen: [],
    // Buchungsvorschläge aus Bank-Benachrichtigungen (siehe vorschlaege.js):
    // warten hier, bis sie gebucht oder verworfen werden.
    buchungsvorschlaege: []
  };
}

let state = load();

function load() {
  let raw = null;
  try {
    raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultState();
    const parsed = JSON.parse(raw);
    // fehlende Felder aus Default ergänzen (z. B. nach App-Update)
    const s = Object.assign(defaultState(), parsed);
    const kategorienMigriert = migriereKategorien(s, uid);
    const transaktionenMigriert = migriereTransaktionen(s);
    const vermoegenKontenMigriert = migriereVermoegenKonten(s);
    if (kategorienMigriert || transaktionenMigriert || vermoegenKontenMigriert) {
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(s)); } catch (e) { /* siehe persist() */ }
    }
    return s;
  } catch (e) {
    // Nicht lesbarer Zustand (z. B. abgeschnittenes JSON): NICHT stillschweigend
    // durch einen leeren ersetzen -- der nächste persist() würde die Rohdaten
    // sonst unwiederbringlich überschreiben. Erst eine Rohkopie ablegen.
    if (raw) {
      ladeFehler = true;
      try { localStorage.setItem(DEFEKT_KEY, raw); } catch (e2) { /* nichts mehr zu retten */ }
    }
    return defaultState();
  }
}

/** true, wenn der gespeicherte Zustand beim Laden nicht lesbar war (Rohkopie unter DEFEKT_KEY). */
export function hatLadeFehler() {
  return ladeFehler;
}

function loadBackupMeta() {
  try {
    const raw = localStorage.getItem(BACKUP_META_KEY);
    if (!raw) return { dirty: false, lastBackupAt: null, lastRestoreAt: null };
    return Object.assign({ dirty: false, lastBackupAt: null, lastRestoreAt: null }, JSON.parse(raw));
  } catch (e) {
    return { dirty: false, lastBackupAt: null, lastRestoreAt: null };
  }
}

function saveBackupMeta(meta) {
  try {
    localStorage.setItem(BACKUP_META_KEY, JSON.stringify(meta));
  } catch (e) {
    // Speichern ist optional; die Dirty-Anzeige ist rein informativ
  }
}

let speichernFehlgeschlagen = false;

function persist() {
  let ok = true;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (e) {
    // Die App läuft im Speicher weiter, aber die Änderung ist NICHT
    // gesichert (z. B. Speicher voll): der Nutzer muss es erfahren, siehe app.js.
    ok = false;
  }
  if (ok !== !speichernFehlgeschlagen) {
    speichernFehlgeschlagen = !ok;
    document.dispatchEvent(new CustomEvent("speicherstatus", { detail: { ok: ok } }));
  }
  const meta = loadBackupMeta();
  if (!meta.dirty) {
    meta.dirty = true;
    saveBackupMeta(meta);
  }
  document.dispatchEvent(new CustomEvent("state-changed"));
}

export function getBackupMeta() {
  return loadBackupMeta();
}

export function markBackupSaved() {
  const meta = loadBackupMeta();
  meta.dirty = false;
  meta.lastBackupAt = new Date().toISOString();
  saveBackupMeta(meta);
  document.dispatchEvent(new CustomEvent("state-changed"));
}

export function markBackupRestored() {
  const meta = loadBackupMeta();
  meta.dirty = false;
  meta.lastRestoreAt = new Date().toISOString();
  saveBackupMeta(meta);
  document.dispatchEvent(new CustomEvent("state-changed"));
}

// Liest alle Schlüssel dieser App (inkl. state & backup-Metadaten) neu aus
// dem localStorage ein — genutzt vom Restore in backup.js, nachdem die
// rohen Schlüssel aus der Backup-Datei direkt geschrieben wurden.
export function reloadStateFromStorage() {
  state = load();
  document.dispatchEvent(new CustomEvent("state-changed"));
}

export function getState() {
  return state;
}

export function updateState(mutator) {
  mutator(state);
  persist();
}

export function replaceState(newState) {
  state = Object.assign(defaultState(), newState);
  persist();
}

// Ändert eine andere App/ein anderer Tab desselben Origins den State im
// localStorage (z. B. das Flugbuch schreibt ein korrigiertes Buchungsdatum
// zurück), wird er hier neu eingelesen — sonst würde die nächste eigene
// Änderung die fremde per persist() wieder überschreiben. Das "storage"-
// Event feuert nur in ANDEREN Dokumenten, nie im schreibenden selbst.
window.addEventListener("storage", function (e) {
  if (e.key !== STORAGE_KEY) return;
  state = load();
  document.dispatchEvent(new CustomEvent("state-changed"));
});

export function onStateChanged(handler) {
  document.addEventListener("state-changed", handler);
}

export function uid() {
  if (window.crypto && window.crypto.randomUUID) return window.crypto.randomUUID();
  return "id-" + Date.now() + "-" + Math.random().toString(16).slice(2);
}
