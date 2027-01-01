// Reine Zusammenführungs-Logik für den optionalen Sync (siehe sync.js), ohne
// DOM/Netz -- dadurch mit Node testbar (tests/sync.test.mjs).
//
// Drei-Wege-Merge: "basis" ist der Stand, den dieses Gerät beim letzten
// erfolgreichen Abgleich hatte; "lokal" der aktuelle Stand hier; "remote" der
// aktuelle Stand auf dem Server. Aus dem Vergleich mit der Basis ergibt sich,
// WER WAS geändert hat -- so braucht es weder Zeitstempel je Eintrag noch
// Lösch-Markierungen:
//   * nur eine Seite hat etwas geändert        -> diese Änderung gilt
//   * beide haben verschiedene Einträge/Felder geändert -> beides gilt
//   * beide haben dasselbe Feld verschieden geändert    -> lokal gewinnt
//   * eine Seite löscht, die andere ändert denselben Eintrag -> Änderung gewinnt
// Listen von Objekten mit `id` (Buchungen, Kategorien, ...) werden je id
// zusammengeführt, alles andere Feld für Feld.

function stabil(v) {
  if (Array.isArray(v)) return "[" + v.map(stabil).join(",") + "]";
  if (v && typeof v === "object") {
    return "{" + Object.keys(v).sort().filter(function (k) { return v[k] !== undefined; })
      .map(function (k) { return JSON.stringify(k) + ":" + stabil(v[k]); }).join(",") + "}";
  }
  return JSON.stringify(v === undefined ? null : v);
}

export function gleich(a, b) {
  if (a === undefined || b === undefined) return a === b;
  return stabil(a) === stabil(b);
}

function istObjekt(v) {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}

function istIdListe(v) {
  return Array.isArray(v) && v.every(function (e) { return istObjekt(e) && typeof e.id === "string"; });
}

function mergeObjekt(basis, lokal, remote) {
  const b = istObjekt(basis) ? basis : {};
  const keys = new Set(Object.keys(lokal).concat(Object.keys(remote)));
  const out = {};
  keys.forEach(function (k) {
    const v = merge(b[k], lokal[k], remote[k]);
    if (v !== undefined) out[k] = v;
  });
  return out;
}

function mergeIdListe(basis, lokal, remote) {
  const b = istIdListe(basis) ? basis : [];
  const mapB = new Map(b.map(function (e) { return [e.id, e]; }));
  const mapL = new Map(lokal.map(function (e) { return [e.id, e]; }));
  const mapR = new Map(remote.map(function (e) { return [e.id, e]; }));
  // Reihenfolge: Server-Reihenfolge, danach neue lokale Einträge.
  const ids = remote.map(function (e) { return e.id; })
    .concat(lokal.map(function (e) { return e.id; }).filter(function (id) { return !mapR.has(id); }));
  const out = [];
  ids.forEach(function (id) {
    const e = mapB.get(id), l = mapL.get(id), r = mapR.get(id);
    if (l === undefined && r === undefined) return;
    if (l === undefined) {
      // lokal fehlt: lokal gelöscht (war in der Basis) oder remote neu
      if (e !== undefined && gleich(e, r)) return;          // Löschung gilt
      out.push(r);                                           // remote neu oder geändert
    } else if (r === undefined) {
      if (e !== undefined && gleich(e, l)) return;          // remote hat gelöscht
      out.push(l);
    } else {
      out.push(merge(e, l, r));
    }
  });
  return out;
}

export function merge(basis, lokal, remote) {
  if (gleich(lokal, remote)) return lokal;
  if (gleich(basis, lokal)) return remote;   // nur remote hat geändert
  if (gleich(basis, remote)) return lokal;   // nur lokal hat geändert
  if (istObjekt(lokal) && istObjekt(remote)) return mergeObjekt(basis, lokal, remote);
  if (istIdListe(lokal) && istIdListe(remote)) return mergeIdListe(basis, lokal, remote);
  return lokal; // Konflikt auf demselben Wert: lokal gewinnt
}
