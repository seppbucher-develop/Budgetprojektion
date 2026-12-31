// Buchungsvorschläge aus Bank-Benachrichtigungen (reine Logik, ohne DOM --
// Dialog/Start-Handler siehe vorschlaegeDialog.js).
//
// Ablauf: Eine Automatisierungs-App auf dem Handy (Tasker, MacroDroid, ...)
// liest die Push-Benachrichtigung der Bank und ruft die App mit deren Text
// auf, z. B. index.html?vorschlag=36%2C50%20CHF%20an%20Volg%20bezahlt.
// Die PWA selbst kann keine fremden Benachrichtigungen lesen. Hier wird der
// Text in einen Vorschlag umgewandelt (Betrag, Währung, Gegenpartei, Art),
// die Unterkategorie aus früheren Buchungen mit gleicher/ähnlicher
// Bezeichnung abgeleitet und der Vorschlag in state.buchungsvorschlaege
// abgelegt, bis er gebucht oder verworfen wird. Der Text verlässt das Gerät nie.

const WAEHRUNGEN = "CHF|EUR|USD|GBP";
// Zahl mit optionalen Tausendertrennzeichen (' ’ Leerzeichen) und
// Dezimalkomma/-punkt; ein abschliessender Satzpunkt wird in parseBetrag entfernt.
const ZAHL = "\\d{1,3}(?:[ '’]\\d{3})+(?:[.,]\\d{1,2})?|\\d[\\d.,]*";
const BETRAG_VOR_WAEHRUNG = new RegExp("(" + ZAHL + ")\\s*(" + WAEHRUNGEN + ")\\b", "i");
const WAEHRUNG_VOR_BETRAG = new RegExp("\\b(" + WAEHRUNGEN + ")\\s*(" + ZAHL + ")", "i");

/** "36,50" / "1'250.00" / "1.250,50" / "20" -> Zahl, sonst NaN. */
export function parseBetrag(text) {
  const s = String(text).replace(/[\s'’]/g, "").replace(/[.,]+$/, "");
  if (!/^\d[\d.,]*$/.test(s)) return NaN;
  const trenner = s.match(/[.,]/g) || [];
  if (trenner.length === 0) return Number(s);
  const pos = Math.max(s.lastIndexOf("."), s.lastIndexOf(","));
  const ganz = s.slice(0, pos).replace(/[.,]/g, "");
  const nachkomma = s.slice(pos + 1);
  // "1.000" / "1,250": ein einzelnes Trennzeichen vor genau drei Ziffern ist
  // ein Tausendertrenner (Dezimalstellen gibt es bei Währungen nur 1-2).
  if (trenner.length === 1 && nachkomma.length === 3) return Number(ganz + nachkomma);
  return Number(ganz + "." + nachkomma);
}

function normalisiereLeerraum(text) {
  return String(text || "").replace(/[\u00a0\u202f\u2009]/g, " ").replace(/\s+/g, " ").trim();
}

const RE_AUSGABE = /\ban\s+(.+?)\s+bezahlt\b/i;
const RE_EINNAHME = /\bvon\s+(.+?)\s+(?:erhalten|gutgeschrieben|überwiesen|eingegangen|empfangen)\b/i;
const RE_EINNAHME_WORT = /\b(erhalten|gutschrift|gutgeschrieben|eingegangen|eingang|rückerstattung|erstattung)\b/i;

/**
 * Zerlegt den Text einer Bank-Benachrichtigung (z. B. Yuh: Titel
 * "Kartenzahlung", Text "36,50 CHF an Volg Laden Bellwald bezahlt").
 * Liefert { betrag, waehrung, name, vorzeichen: "ausgabe"|"einnahme" } oder
 * null, wenn kein Betrag erkannt wird.
 */
export function parseBenachrichtigung(text, titel) {
  const t = normalisiereLeerraum(text);
  const ti = normalisiereLeerraum(titel);
  if (!t) return null;

  let betragText, waehrung, treffer;
  let m = t.match(BETRAG_VOR_WAEHRUNG);
  if (m) { betragText = m[1]; waehrung = m[2]; treffer = m[0]; }
  else {
    m = t.match(WAEHRUNG_VOR_BETRAG);
    if (!m) return null;
    betragText = m[2]; waehrung = m[1]; treffer = m[0];
  }
  const betrag = parseBetrag(betragText);
  if (!isFinite(betrag) || betrag <= 0) return null;

  let name = "";
  let vorzeichen = "ausgabe";
  const ausgabe = t.match(RE_AUSGABE);
  const einnahme = t.match(RE_EINNAHME);
  if (ausgabe) {
    name = ausgabe[1];
  } else if (einnahme) {
    name = einnahme[1];
    vorzeichen = "einnahme";
  } else {
    if (RE_EINNAHME_WORT.test(ti + " " + t)) vorzeichen = "einnahme";
    // Unbekanntes Format: Text ohne Betrag und Füllwörter als Bezeichnung.
    name = t.replace(treffer, " ")
      .replace(/\b(bezahlt|erhalten|gutgeschrieben)\b/gi, " ")
      .replace(/^\s*(?:an|von|bei)\s+/i, " ")
      .replace(/\s+/g, " ").trim();
  }
  name = normalisiereLeerraum(name).replace(/[.:;,\s]+$/, "");
  if (!name) name = ti || "Bankbuchung";

  return { betrag: betrag, waehrung: waehrung.toUpperCase(), name: name, vorzeichen: vorzeichen };
}

function norm(s) {
  // Ohne Akzente/Gross-Kleinschreibung: "Café" = "cafe".
  return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
}

// Rechtsform- und Füllwörter, die keine Gegenpartei unterscheiden.
const FUELLWOERTER = new Set(["gmbh", "ag", "sa", "sarl", "kg", "ltd", "inc", "co", "und", "the", "bei", "der", "die", "das"]);

function woerter(s) {
  return norm(s).split(/[^a-z0-9]+/).filter(function (w) { return w.length >= 3 && !FUELLWOERTER.has(w); });
}

function juenger(a, b) {
  if (a.datum !== b.datum) return a.datum > b.datum;
  return (a.erfasstAm || "") > (b.erfasstAm || "");
}

/**
 * Unterkategorie für eine Gegenpartei aus früheren Buchungen. Reihenfolge:
 *  1. gleiche Bezeichnung (ohne Akzente/Gross-Kleinschreibung), jüngste Buchung;
 *  2. alle Wörter der einen Bezeichnung kommen in der anderen vor (Rechtsformen
 *     wie GmbH/AG zählen nicht): "Volken" findet "Café Volken GmbH Sport"
 *     und umgekehrt. Mehr übereinstimmende Wörter gewinnen, dann die jüngste;
 *  3. eine Bezeichnung steckt als Text in der anderen (mind. 3 Zeichen).
 * null, wenn nichts passt.
 */
export function findeUnterkategorieId(state, name) {
  const n = norm(name);
  if (!n) return null;
  const nw = woerter(name);
  const vorhanden = new Set(state.unterkategorien.map(function (u) { return u.id; }));
  let exakt = null;
  let wort = null, wortScore = 0;
  let teil = null, teilLaenge = 0;
  state.realTransaktionen.forEach(function (t) {
    if (!t.name || !t.unterkategorieId || !vorhanden.has(t.unterkategorieId)) return;
    const tn = norm(t.name);
    if (tn === n) {
      if (!exakt || juenger(t, exakt)) exakt = t;
      return;
    }
    const tw = woerter(t.name);
    if (nw.length > 0 && tw.length > 0) {
      const gemeinsam = nw.filter(function (w) { return tw.indexOf(w) !== -1; }).length;
      // Alle Wörter der kürzeren Bezeichnung müssen in der anderen vorkommen.
      if (gemeinsam === Math.min(nw.length, tw.length)) {
        if (!wort || gemeinsam > wortScore || (gemeinsam === wortScore && juenger(t, wort))) {
          wort = t;
          wortScore = gemeinsam;
        }
        return;
      }
    }
    if (tn.length >= 3 && n.length >= 3 && (n.indexOf(tn) !== -1 || tn.indexOf(n) !== -1)) {
      if (!teil || tn.length > teilLaenge || (tn.length === teilLaenge && juenger(t, teil))) {
        teil = t;
        teilLaenge = tn.length;
      }
    }
  });
  const gewinner = exakt || wort || teil;
  return gewinner ? gewinner.unterkategorieId : null;
}

/** Heutiges Datum in lokaler Zeit als "YYYY-MM-DD" (nicht UTC: kurz nach Mitternacht wäre es sonst der Vortag). */
export function lokalesDatumIso(jetzt) {
  const d = jetzt || new Date();
  const p = function (n) { return String(n).padStart(2, "0"); };
  return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate());
}

const RE_DATUM = /^\d{4}-\d{2}-\d{2}$/;
const RE_ZEIT = /^\d{1,2}:\d{2}$/;

/**
 * Baut aus einem geparsten Text einen Vorschlag. opts: { uid (Pflicht),
 * datum (ISO, Standard heute), zeit ("HH:MM", optional; nur damit lassen
 * sich doppelt gemeldete Benachrichtigungen erkennen), originalText }.
 */
export function erstelleVorschlag(state, parsed, opts) {
  const datum = opts.datum && RE_DATUM.test(opts.datum) ? opts.datum : lokalesDatumIso();
  return {
    id: opts.uid(),
    name: parsed.name,
    betrag: parsed.betrag,
    waehrung: parsed.waehrung,
    vorzeichen: parsed.vorzeichen,
    datum: datum,
    zeit: opts.zeit && RE_ZEIT.test(opts.zeit) ? opts.zeit : null,
    unterkategorieId: findeUnterkategorieId(state, parsed.name),
    originalText: opts.originalText || "",
    erfasstAm: new Date().toISOString()
  };
}

function duplikatSchluessel(v) {
  return [v.datum, v.zeit, v.vorzeichen, v.waehrung, v.betrag, norm(v.name)].join("|");
}

/**
 * Legt den Vorschlag in die Warteschlange. Meldet die Automatisierung
 * dieselbe Benachrichtigung zweimal (gleiche Zeit, Betrag, Gegenpartei),
 * wird kein zweiter Eintrag angelegt. Ohne Zeitangabe wird nie als Duplikat
 * erkannt (zwei gleiche Zahlungen am selben Tag sind legitim).
 * Liefert { neu, id } -- id des angelegten bzw. bereits vorhandenen Vorschlags.
 */
export function fuegeVorschlagHinzu(state, vorschlag) {
  if (!Array.isArray(state.buchungsvorschlaege)) state.buchungsvorschlaege = [];
  if (vorschlag.zeit) {
    const schluessel = duplikatSchluessel(vorschlag);
    const vorhanden = state.buchungsvorschlaege.find(function (v) {
      return v.zeit && duplikatSchluessel(v) === schluessel;
    });
    if (vorhanden) return { neu: false, id: vorhanden.id };
  }
  state.buchungsvorschlaege.push(vorschlag);
  return { neu: true, id: vorschlag.id };
}

export function entferneVorschlag(state, id) {
  if (!Array.isArray(state.buchungsvorschlaege)) return;
  state.buchungsvorschlaege = state.buchungsvorschlaege.filter(function (v) { return v.id !== id; });
}

const RE_ZEILE_ZEIT = /^(?:(\d{4}-\d{2}-\d{2})\s+)?(\d{1,2})[:.](\d{2})(?:[:.]\d{2})?$/;

/**
 * Sammelaufruf: mehrere Benachrichtigungen in einem Text, getrennt durch
 * Zeilenumbruch oder ";;". Jeder Eintrag: "zeit|text" oder "zeit|titel|text"
 * (oder nur "text"). zeit = "HH:MM" bzw. "HH.MM" (Tasker %TIME), optional mit
 * vorangestelltem Datum "YYYY-MM-DD HH:MM".
 */
export function parseSammelaufruf(text) {
  return String(text || "").split(/\r?\n|;;/).map(function (zeile) { return zeile.trim(); })
    .filter(Boolean).map(function (zeile) {
      const teile = zeile.split("|");
      const eintrag = { text: "", titel: "", zeit: "", datum: "" };
      let rest = teile;
      const m = teile.length > 1 ? teile[0].trim().match(RE_ZEILE_ZEIT) : null;
      if (m) {
        eintrag.datum = m[1] || "";
        eintrag.zeit = String(m[2]).padStart(2, "0") + ":" + m[3];
        rest = teile.slice(1);
      }
      if (rest.length >= 2) { eintrag.titel = rest[0].trim(); eintrag.text = rest.slice(1).join("|").trim(); }
      else eintrag.text = rest[0].trim();
      return eintrag;
    }).filter(function (e) { return e.text; });
}

/**
 * Liest die Aufruf-Parameter der Automatisierung aus location.search und
 * liefert eine Liste von Einträgen { text, titel, zeit, datum } (leer, wenn
 * die App normal geöffnet wurde):
 *  - vorschlaege: Sammelaufruf (siehe parseSammelaufruf), z. B. alle seit
 *    dem letzten Öffnen gesammelten Benachrichtigungen;
 *  - vorschlag (+ titel, zeit, datum): eine einzelne Benachrichtigung.
 */
export function leseUrlParameter(search) {
  const p = new URLSearchParams(search || "");
  const eintraege = parseSammelaufruf(p.get("vorschlaege"));
  const text = p.get("vorschlag");
  if (text !== null && text.trim()) {
    eintraege.push({ text: text, titel: p.get("titel") || "", zeit: p.get("zeit") || "", datum: p.get("datum") || "" });
  }
  return eintraege;
}
