// Buchungsvorschläge aus Bank-Benachrichtigungen (Oberfläche): Liste der
// offenen Vorschläge (Einnahmen/Ausgaben-Tab, Symbol 📥) und der Start-
// Handler, der beim Aufruf mit ?vorschlag=… einen neuen Vorschlag anlegt und
// direkt vorausgefüllt zur Buchung anbietet. Logik: vorschlaege.js.
import { getState, updateState, onStateChanged, uid } from "./store.js?v=52";
import { formatIsoDate } from "./dateUtils.js?v=52";
import { betragFormatter } from "./charts.js?v=52";
import { unterkategorieName } from "./kategorien.js?v=52";
import { openBuchungVorschlag } from "./einnahmenAusgabenTab.js?v=52";
import {
  parseBenachrichtigung, erstelleVorschlag, fuegeVorschlagHinzu, entferneVorschlag, leseUrlParameter
} from "./vorschlaege.js?v=52";

const dialog = document.getElementById("dialog-vorschlaege");
const liste = document.getElementById("vorschlaege-liste");
const leerHint = document.getElementById("vorschlaege-empty-hint");
const badges = [document.getElementById("vorschlaege-badge"), document.getElementById("vorschlaege-badge-home")];
const buchungDialog = document.getElementById("dialog-buchung");

function escapeHtml(s) {
  const div = document.createElement("div");
  div.textContent = s || "";
  return div.innerHTML;
}

function vorschlaege() {
  return getState().buchungsvorschlaege.slice().sort(function (a, b) {
    return (b.datum + " " + (b.zeit || "")).localeCompare(a.datum + " " + (a.zeit || ""));
  });
}

function betragChf(v) {
  // Fremdwährung wird erst im Buchungsdialog umgerechnet -- hier der Originalbetrag.
  return (v.vorzeichen === "ausgabe" ? -1 : 1) * v.betrag;
}

function render() {
  const alle = vorschlaege();
  badges.forEach(function (b) {
    b.hidden = alle.length === 0;
    b.textContent = String(alle.length);
  });
  leerHint.style.display = alle.length === 0 ? "block" : "none";
  const state = getState();
  liste.innerHTML = alle.map(function (v) {
    const betrag = betragChf(v);
    const sub = formatIsoDate(v.datum) + (v.zeit ? ", " + v.zeit : "") + " · " +
      (v.unterkategorieId ? escapeHtml(unterkategorieName(state, v.unterkategorieId)) : "Unterkategorie offen");
    return '<div class="wiederkehrend-row vorschlag-row" data-id="' + v.id + '" role="button" tabindex="0">' +
      '<div class="wiederkehrend-row-info">' +
        '<div class="wiederkehrend-name">' + escapeHtml(v.name) + "</div>" +
        '<div class="wiederkehrend-sub">' + sub + "</div>" +
      "</div>" +
      '<div class="wiederkehrend-betrag ' + (betrag >= 0 ? "positive" : "negative") + '">' +
        (v.waehrung === "CHF" ? betragFormatter.format(betrag) : betragFormatter.format(betrag) + " " + v.waehrung) + "</div>" +
      '<div class="row-actions row-actions-icons">' +
        '<button type="button" data-action="verwerfen" data-id="' + v.id + '" class="btn-danger-text" title="Verwerfen" aria-label="Verwerfen">🗑</button>' +
      "</div>" +
      "</div>";
  }).join("");
}

function oeffneListe() {
  render();
  if (!dialog.open) dialog.showModal();
}

// Vorschlag zum Buchen öffnen. Kommt man aus der Liste, springt sie nach dem
// Schliessen des Buchungsdialogs wieder auf (solange noch Vorschläge offen
// sind), damit sich mehrere Vorschläge hintereinander abarbeiten lassen.
function buchen(id, ausListe) {
  if (dialog.open) dialog.close();
  if (!openBuchungVorschlag(id)) return;
  if (ausListe) {
    buchungDialog.addEventListener("close", function () {
      if (getState().buchungsvorschlaege.length > 0) oeffneListe();
    }, { once: true });
  }
}

liste.addEventListener("click", function (e) {
  const verwerfen = e.target.closest('[data-action="verwerfen"]');
  if (verwerfen) {
    e.stopPropagation();
    if (!confirm("Diesen Vorschlag verwerfen?")) return;
    updateState(function (s) { entferneVorschlag(s, verwerfen.dataset.id); });
    return;
  }
  const zeile = e.target.closest(".vorschlag-row");
  if (zeile) buchen(zeile.dataset.id, true);
});
liste.addEventListener("keydown", function (e) {
  if (e.key !== "Enter" && e.key !== " ") return;
  const zeile = e.target.closest(".vorschlag-row");
  if (zeile && e.target === zeile) { e.preventDefault(); buchen(zeile.dataset.id, true); }
});

document.getElementById("btn-open-vorschlaege").addEventListener("click", oeffneListe);
document.getElementById("dialog-vorschlaege-close").addEventListener("click", function () { dialog.close(); });
onStateChanged(function () { render(); });
render();

/**
 * Beim App-Start: Wurde die App von der Automatisierung mit ?vorschlag=…
 * geöffnet, den Text auswerten, den Vorschlag ablegen und den
 * vorausgefüllten Buchungsdialog zeigen. Die Parameter werden danach aus
 * der Adresszeile entfernt, damit ein Neuladen nichts doppelt anlegt.
 */
export function verarbeiteVorschlagAusUrl() {
  const p = leseUrlParameter(location.search);
  if (!p) return;
  try { history.replaceState(null, "", location.pathname + location.hash); } catch (e) { /* nicht kritisch */ }

  const geparst = parseBenachrichtigung(p.text, p.titel);
  if (!geparst) {
    alert("Aus der Benachrichtigung konnte kein Betrag gelesen werden:\n\n" + p.text);
    return;
  }
  let id = null;
  updateState(function (s) {
    const vorschlag = erstelleVorschlag(s, geparst, { uid: uid, datum: p.datum, zeit: p.zeit, originalText: p.text });
    id = fuegeVorschlagHinzu(s, vorschlag).id;
  });
  // Hinter dem Dialog gleich die Buchungsübersicht zeigen (statt der Startseite).
  const karte = document.querySelector('.home-card[data-tab="buchungen"]');
  if (karte) karte.click();
  openBuchungVorschlag(id);
}
