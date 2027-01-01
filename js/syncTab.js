// Oberfläche für den optionalen Sync (Tab "Service"), Logik in sync.js.
import {
  getSyncConfig, setSyncConfig, loescheSyncConfig, pruefeVerbindung, syncJetzt, getSyncStatus
} from "./sync.js?v=54";
import { formatTimestamp } from "./dateUtils.js?v=54";

const urlEl = document.getElementById("sync-url");
const tokenEl = document.getElementById("sync-token");
const getrenntEl = document.getElementById("sync-getrennt");
const verbundenEl = document.getElementById("sync-verbunden");
const zielEl = document.getElementById("sync-ziel");
const msgEl = document.getElementById("sync-msg");
const btnVerbinden = document.getElementById("sync-btn-verbinden");
const btnJetzt = document.getElementById("sync-btn-jetzt");
const btnTrennen = document.getElementById("sync-btn-trennen");

// Meldung für den Zustand "nicht verbunden" (z. B. Verbindungsfehler beim Einrichten).
let fehlerOhneVerbindung = "";

function zeige() {
  const cfg = getSyncConfig();
  getrenntEl.style.display = cfg ? "none" : "";
  verbundenEl.style.display = cfg ? "" : "none";
  if (cfg) zielEl.textContent = cfg.url;
  const st = getSyncStatus();
  msgEl.className = fehlerOhneVerbindung || st.art === "fehler" ? "error" : "hint";
  msgEl.textContent = !cfg ? fehlerOhneVerbindung : st.text ? st.text + (st.zeit && st.art !== "laeuft" ? " (" + formatTimestamp(st.zeit) + ")" : "") : "";
}

btnVerbinden.addEventListener("click", async function () {
  const url = urlEl.value.trim();
  const token = tokenEl.value.trim();
  fehlerOhneVerbindung = "";
  if (!/^https:\/\//i.test(url) || !token) {
    fehlerOhneVerbindung = "Bitte eine https-Adresse und das Token eingeben (die App läuft über https, http wird vom Browser blockiert).";
    zeige();
    return;
  }
  btnVerbinden.disabled = true;
  try {
    const { serverHatDaten } = await pruefeVerbindung(url, token);
    let modus = "zusammenfuehren";
    if (serverHatDaten) {
      modus = confirm(
        "Auf dem Server liegen bereits Daten.\n\nOK = meine lokalen Daten durch die Serverdaten ERSETZEN (richtig für das zweite Gerät).\nAbbrechen = lokale und Serverdaten ZUSAMMENFÜHREN (kann doppelte Kategorien ergeben)."
      ) ? "uebernehmen" : "zusammenfuehren";
    }
    setSyncConfig(url, token);
    const r = await syncJetzt({ modus: modus });
    if (r.ok) tokenEl.value = "";
    else { fehlerOhneVerbindung = r.text; loescheSyncConfig(); }
  } catch (e) {
    fehlerOhneVerbindung = e.message;
  } finally {
    btnVerbinden.disabled = false;
    zeige();
  }
});

btnJetzt.addEventListener("click", async function () {
  btnJetzt.disabled = true;
  await syncJetzt();
  btnJetzt.disabled = false;
  zeige();
});

btnTrennen.addEventListener("click", function () {
  if (!confirm("Verbindung trennen? Die lokalen Daten bleiben erhalten, werden aber nicht mehr abgeglichen.")) return;
  loescheSyncConfig();
  zeige();
});

document.addEventListener("sync-status", zeige);
zeige();
