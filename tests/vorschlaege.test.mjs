// Tests für Buchungsvorschläge aus Bank-Benachrichtigungen: node --test tests/vorschlaege.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";

const V = await import("../js/vorschlaege.js");

test("Yuh: Kartenzahlung mit Dezimalkomma", () => {
  const r = V.parseBenachrichtigung("36,50 CHF an Volg Laden Bellwald bezahlt", "Kartenzahlung");
  assert.deepEqual(r, { betrag: 36.5, waehrung: "CHF", name: "Volg Laden Bellwald", vorzeichen: "ausgabe" });
});

test("Yuh: ganzer Betrag, Name mit GmbH", () => {
  const r = V.parseBenachrichtigung("20 CHF an Café Volken GmbH Sport bezahlt", "Kartenzahlung");
  assert.deepEqual(r, { betrag: 20, waehrung: "CHF", name: "Café Volken GmbH Sport", vorzeichen: "ausgabe" });
});

test("geschützte Leerzeichen und Fremdwährung", () => {
  const r = V.parseBenachrichtigung("12.40\u00a0EUR an  Bäckerei   Müller bezahlt");
  assert.equal(r.betrag, 12.4);
  assert.equal(r.waehrung, "EUR");
  assert.equal(r.name, "Bäckerei Müller");
});

test("Einnahme: 'von X erhalten'", () => {
  const r = V.parseBenachrichtigung("1'250.00 CHF von Arbeitgeber AG erhalten", "Zahlungseingang");
  assert.deepEqual(r, { betrag: 1250, waehrung: "CHF", name: "Arbeitgeber AG", vorzeichen: "einnahme" });
});

test("'von' im Namen einer Ausgabe bleibt Ausgabe", () => {
  const r = V.parseBenachrichtigung("45 CHF an Bäckerei von Allmen bezahlt");
  assert.equal(r.vorzeichen, "ausgabe");
  assert.equal(r.name, "Bäckerei von Allmen");
});

test("unbekanntes Format: Währung vor Betrag, Name aus Resttext", () => {
  const r = V.parseBenachrichtigung("Zahlung Migros CHF 8.90.", "Kartenzahlung");
  assert.equal(r.betrag, 8.9);
  assert.equal(r.name, "Zahlung Migros");
  assert.equal(r.vorzeichen, "ausgabe");
});

test("kein Betrag / leerer Text -> null", () => {
  assert.equal(V.parseBenachrichtigung("Neue Nachricht von deiner Bank"), null);
  assert.equal(V.parseBenachrichtigung(""), null);
  assert.equal(V.parseBenachrichtigung("0 CHF an X bezahlt"), null);
});

test("parseBetrag: Tausender- und Dezimaltrenner", () => {
  assert.equal(V.parseBetrag("1.250,50"), 1250.5);
  assert.equal(V.parseBetrag("1,250.50"), 1250.5);
  assert.equal(V.parseBetrag("1.000"), 1000);
  assert.equal(V.parseBetrag("36,5"), 36.5);
  assert.equal(V.parseBetrag("1’250"), 1250);
  assert.ok(isNaN(V.parseBetrag("abc")));
});

const state = () => ({
  unterkategorien: [{ id: "u-lebensmittel" }, { id: "u-gastro" }],
  realTransaktionen: [
    { name: "Volg Laden Bellwald", unterkategorieId: "u-lebensmittel", datum: "2026-01-02", erfasstAm: "a" },
    { name: "Volg", unterkategorieId: "u-gastro", datum: "2026-03-01", erfasstAm: "b" },
    { name: "Café Volken", unterkategorieId: "u-gastro", datum: "2026-02-01", erfasstAm: "c" },
    { name: "Alt", unterkategorieId: "gibt-es-nicht", datum: "2026-04-01", erfasstAm: "d" }
  ]
});

test("Unterkategorie: exakter Name vor Teiltreffer, Gross-/Kleinschreibung egal", () => {
  assert.equal(V.findeUnterkategorieId(state(), "volg laden BELLWALD"), "u-lebensmittel");
});

test("Unterkategorie: Teiltreffer in beide Richtungen, längster Name gewinnt", () => {
  assert.equal(V.findeUnterkategorieId(state(), "Café Volken GmbH Sport"), "u-gastro");
  assert.equal(V.findeUnterkategorieId(state(), "Volg Laden Seewis"), "u-gastro"); // nur "Volg" passt
});

test("Unterkategorie: unbekannt oder gelöschte Unterkategorie -> null", () => {
  assert.equal(V.findeUnterkategorieId(state(), "Coop"), null);
  assert.equal(V.findeUnterkategorieId(state(), "Alt"), null);
  assert.equal(V.findeUnterkategorieId(state(), ""), null);
});

test("erstelleVorschlag + Duplikaterkennung nur mit Zeit", () => {
  const s = state();
  s.buchungsvorschlaege = [];
  let n = 0;
  const uid = () => "id" + ++n;
  const parsed = V.parseBenachrichtigung("20 CHF an Café Volken GmbH Sport bezahlt");
  const mk = (zeit) => V.erstelleVorschlag(s, parsed, { uid, datum: "2026-12-31", zeit });

  const a = V.fuegeVorschlagHinzu(s, mk("10:40"));
  const b = V.fuegeVorschlagHinzu(s, mk("10:40"));
  assert.equal(a.neu, true);
  assert.equal(b.neu, false);
  assert.equal(b.id, a.id);
  assert.equal(s.buchungsvorschlaege.length, 1);
  assert.equal(s.buchungsvorschlaege[0].unterkategorieId, "u-gastro");

  assert.equal(V.fuegeVorschlagHinzu(s, mk("")).neu, true);
  assert.equal(V.fuegeVorschlagHinzu(s, mk("")).neu, true); // ohne Zeit nie Duplikat
  assert.equal(s.buchungsvorschlaege.length, 3);

  V.entferneVorschlag(s, a.id);
  assert.equal(s.buchungsvorschlaege.length, 2);
});

test("ungültiges Datum/Zeit fallen auf Standard zurück", () => {
  const v = V.erstelleVorschlag(state(), { name: "X", betrag: 1, waehrung: "CHF", vorzeichen: "ausgabe" },
    { uid: () => "i", datum: "morgen", zeit: "spät" });
  assert.match(v.datum, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(v.zeit, null);
});

test("Unterkategorie: 'Café Volken GmbH Sport' findet 'Volken' (Wort, ohne Akzent, ohne GmbH)", () => {
  const s = { unterkategorien: [{ id: "u-sport" }, { id: "u-x" }], realTransaktionen: [
    { name: "Volken", unterkategorieId: "u-sport", datum: "2026-01-01", erfasstAm: "a" },
    { name: "Volkenstein Bau", unterkategorieId: "u-x", datum: "2026-02-01", erfasstAm: "b" }
  ] };
  assert.equal(V.findeUnterkategorieId(s, "Café Volken GmbH Sport"), "u-sport");
  assert.equal(V.findeUnterkategorieId(s, "cafe volken"), "u-sport");
  assert.equal(V.findeUnterkategorieId(s, "VOLKEN AG"), "u-sport");
});

test("Unterkategorie: Wortgleichheit schlägt Text-Teiltreffer, Rechtsform allein matcht nicht", () => {
  const s = { unterkategorien: [{ id: "a" }, { id: "b" }], realTransaktionen: [
    { name: "Volkenstein Bau", unterkategorieId: "a", datum: "2026-05-01", erfasstAm: "x" },
    { name: "Café Volken", unterkategorieId: "b", datum: "2026-01-01", erfasstAm: "y" },
    { name: "Muster GmbH", unterkategorieId: "a", datum: "2026-06-01", erfasstAm: "z" }
  ] };
  assert.equal(V.findeUnterkategorieId(s, "Volken GmbH"), "b");
  assert.equal(V.findeUnterkategorieId(s, "Andere GmbH"), null);
});

test("leseUrlParameter: Einzelaufruf", () => {
  assert.deepEqual(V.leseUrlParameter(""), []);
  assert.deepEqual(V.leseUrlParameter("?vorschlag=%20"), []);
  assert.deepEqual(
    V.leseUrlParameter("?vorschlag=36%2C50%20CHF%20an%20Volg%20bezahlt&titel=Kartenzahlung&zeit=11:19"),
    [{ text: "36,50 CHF an Volg bezahlt", titel: "Kartenzahlung", zeit: "11:19", datum: "" }]
  );
});

test("Sammelaufruf: mehrere Zeilen, Tasker-Zeit mit Punkt, Titel, Datum, ';;' als Trenner", () => {
  const roh = "11.19|Kartenzahlung|36,50 CHF an Volg Laden Bellwald bezahlt\n" +
    "2026-12-30 10.40.12|20 CHF an Café Volken GmbH Sport bezahlt;;nur Text 5 CHF an X bezahlt\n\n";
  assert.deepEqual(V.parseSammelaufruf(roh), [
    { text: "36,50 CHF an Volg Laden Bellwald bezahlt", titel: "Kartenzahlung", zeit: "11:19", datum: "" },
    { text: "20 CHF an Café Volken GmbH Sport bezahlt", titel: "", zeit: "10:40", datum: "2026-12-30" },
    { text: "nur Text 5 CHF an X bezahlt", titel: "", zeit: "", datum: "" }
  ]);
  const url = "?vorschlaege=" + encodeURIComponent("11.19|Kartenzahlung|36,50 CHF an Volg bezahlt\n10.40|20 CHF an Café bezahlt");
  assert.equal(V.leseUrlParameter(url).length, 2);
});
