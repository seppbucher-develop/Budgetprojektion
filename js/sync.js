// Optionaler Sync zwischen mehreren Geräten/Personen über einen kleinen
// eigenen Server (z. B. auf der Synology-NAS, siehe server/README.md).
// Ohne Konfiguration passiert nichts: die App bleibt rein lokal.
//
// Ablauf eines Abgleichs: Server-Stand holen -> mit dem lokalen Stand und dem
// beim letzten Abgleich gemerkten Stand (Basis) per Drei-Wege-Merge
// zusammenführen (syncMerge.js) -> Ergebnis hochladen (mit der erwarteten
// Revision; hat inzwischen jemand anderes hochgeladen, antwortet der Server
// 409 und es wird neu abgeglichen) -> Ergebnis lokal übernehmen.
//
// Zugangsdaten und Basis liegen bewusst in localStorage-Schlüsseln OHNE das
// Präfix "budgetprojektion." -- so landen weder das Token noch die
// Sync-Basis im Backup, und ein Restore verbindet nicht versehentlich neu.
import { getState, replaceState, onStateChanged } from "./store.js?v=54";
import { merge, gleich } from "./syncMerge.js?v=54";

const CONFIG_KEY = "budgetprojektion-sync.v1";
const BASIS_KEY = "budgetprojektion-sync-basis.v1";
const TIMEOUT_MS = 8000;
const MAX_VERSUCHE = 4;

let laufend = false;
let anwenden = false; // true, solange wir selbst den Zustand ersetzen (keine Rückkopplung)
let timer = null;
let status = { art: "aus", text: "", zeit: null };

function lesen(key) {
  try { return JSON.parse(localStorage.getItem(key)); } catch (e) { return null; }
}

export function getSyncConfig() {
  const c = lesen(CONFIG_KEY);
  return c && c.url && c.token ? c : null;
}

export function setSyncConfig(url, token) {
  const sauber = String(url).trim().replace(/\/+$/, "");
  localStorage.setItem(CONFIG_KEY, JSON.stringify({ url: sauber, token: String(token).trim() }));
}

export function loescheSyncConfig() {
  localStorage.removeItem(CONFIG_KEY);
  localStorage.removeItem(BASIS_KEY);
  setStatus("aus", "");
}

export function getSyncStatus() {
  return status;
}

function setStatus(art, text) {
  status = { art: art, text: text, zeit: new Date().toISOString() };
  document.dispatchEvent(new CustomEvent("sync-status", { detail: status }));
}

async function anfrage(cfg, methode, body) {
  const ctrl = new AbortController();
  const t = setTimeout(function () { ctrl.abort(); }, TIMEOUT_MS);
  try {
    const res = await fetch(cfg.url + "/state", {
      method: methode,
      headers: Object.assign({ Authorization: "Bearer " + cfg.token }, body ? { "Content-Type": "application/json" } : {}),
      body: body ? JSON.stringify(body) : undefined,
      signal: ctrl.signal,
      cache: "no-store"
    });
    if (res.status === 401) throw new Error("Token falsch (vom Server abgelehnt).");
    if (res.status !== 409 && !res.ok) throw new Error("Server-Fehler " + res.status + ".");
    return { status: res.status, daten: await res.json() };
  } catch (e) {
    if (e.name === "AbortError") throw new Error("Server antwortet nicht (Zeitüberschreitung).");
    if (e instanceof TypeError) throw new Error("Server nicht erreichbar (Adresse, Netz oder HTTPS prüfen).");
    throw e;
  } finally {
    clearTimeout(t);
  }
}

/** Prüft URL und Token und liefert, ob auf dem Server schon Daten liegen. */
export async function pruefeVerbindung(url, token) {
  const r = await anfrage({ url: String(url).trim().replace(/\/+$/, ""), token: String(token).trim() }, "GET");
  return { serverHatDaten: r.daten.state != null };
}

/**
 * Gleicht ab. opts.modus "uebernehmen" (nur bei Ersteinrichtung): lokale Daten
 * werden durch den Server-Stand ersetzt statt zusammengeführt.
 * Gibt { ok, text } zurück und wirft nie.
 */
export async function syncJetzt(opts) {
  const cfg = getSyncConfig();
  if (!cfg) return { ok: false, text: "Nicht verbunden." };
  if (laufend) return { ok: true, text: "Läuft bereits." };
  laufend = true;
  setStatus("laeuft", "Gleiche ab …");
  try {
    for (let versuch = 0; versuch < MAX_VERSUCHE; versuch++) {
      const r = await anfrage(cfg, "GET");
      const remote = r.daten; // { rev, state|null }
      const basis = lesen(BASIS_KEY); // { rev, state } | null
      const lokal = getState();

      if (basis && remote.state && remote.rev === basis.rev && gleich(lokal, basis.state)) {
        setStatus("ok", "Aktuell.");
        return { ok: true, text: "Aktuell." };
      }

      let ergebnis;
      if (remote.state == null) ergebnis = lokal;
      else if (!basis && opts && opts.modus === "uebernehmen") ergebnis = remote.state;
      else ergebnis = merge(basis ? basis.state : undefined, lokal, remote.state);

      let rev = remote.rev;
      if (remote.state == null || !gleich(ergebnis, remote.state)) {
        const p = await anfrage(cfg, "PUT", { baseRev: remote.rev, state: ergebnis });
        if (p.status === 409) continue; // jemand war schneller: neu abgleichen
        rev = p.daten.rev;
      }

      if (!gleich(ergebnis, lokal)) {
        anwenden = true;
        try { replaceState(ergebnis); } finally { anwenden = false; }
      }
      try {
        localStorage.setItem(BASIS_KEY, JSON.stringify({ rev: rev, state: getState() }));
      } catch (e) {
        throw new Error("Sync-Stand konnte nicht im Browser gespeichert werden (Speicher voll).");
      }
      setStatus("ok", "Abgeglichen.");
      return { ok: true, text: "Abgeglichen." };
    }
    throw new Error("Abgleich mehrfach durch gleichzeitige Änderungen unterbrochen. Bitte später nochmals versuchen.");
  } catch (e) {
    setStatus("fehler", e.message);
    return { ok: false, text: e.message };
  } finally {
    laufend = false;
  }
}

function planeSync() {
  if (!getSyncConfig()) return;
  clearTimeout(timer);
  timer = setTimeout(function () { syncJetzt(); }, 2500);
}

let gestartet = false;

/**
 * Beim App-Start aufrufen: gleicht einmal ab (falls verbunden) und richtet die
 * automatischen Auslöser ein. Löst immer auf (auch bei Fehlern), damit der
 * Start nie daran hängen bleibt.
 */
export async function starteSync() {
  if (!gestartet) {
    gestartet = true;
    onStateChanged(function () { if (!anwenden) planeSync(); });
    document.addEventListener("visibilitychange", function () {
      if (document.visibilityState === "visible" && getSyncConfig()) syncJetzt();
    });
    window.addEventListener("online", function () { if (getSyncConfig()) syncJetzt(); });
    setInterval(function () {
      if (document.visibilityState === "visible" && getSyncConfig()) syncJetzt();
    }, 60000);
  }
  if (getSyncConfig()) await syncJetzt();
}
