// Tests für den optionalen Sync: node --test tests/sync.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const { merge } = await import("../js/syncMerge.js");

const B = (id, betrag) => ({ id, name: id, betrag });

test("beide fügen verschiedene Buchungen hinzu: beide bleiben", () => {
  const basis = { realTransaktionen: [B("a", 1)] };
  const lokal = { realTransaktionen: [B("a", 1), B("l", 2)] };
  const remote = { realTransaktionen: [B("a", 1), B("r", 3)] };
  const m = merge(basis, lokal, remote);
  assert.deepEqual(m.realTransaktionen.map(t => t.id).sort(), ["a", "l", "r"]);
});

test("Löschung gilt, wenn die andere Seite den Eintrag nicht geändert hat", () => {
  const basis = { realTransaktionen: [B("a", 1), B("b", 2)] };
  const lokal = { realTransaktionen: [B("b", 2)] };          // a gelöscht
  const remote = { realTransaktionen: [B("a", 1), B("b", 2)] };
  assert.deepEqual(merge(basis, lokal, remote).realTransaktionen.map(t => t.id), ["b"]);
  // und umgekehrt
  assert.deepEqual(merge(basis, remote, lokal).realTransaktionen.map(t => t.id), ["b"]);
});

test("Änderung schlägt Löschung", () => {
  const basis = { realTransaktionen: [B("a", 1)] };
  const lokal = { realTransaktionen: [] };
  const remote = { realTransaktionen: [B("a", 99)] };
  assert.deepEqual(merge(basis, lokal, remote).realTransaktionen, [B("a", 99)]);
});

test("verschiedene Felder desselben Eintrags werden kombiniert, gleiches Feld: lokal gewinnt", () => {
  const basis = { t: [{ id: "a", name: "x", betrag: 1, notiz: "" }] };
  const lokal = { t: [{ id: "a", name: "y", betrag: 1, notiz: "" }] };
  const remote = { t: [{ id: "a", name: "z", betrag: 5, notiz: "" }] };
  assert.deepEqual(merge(basis, lokal, remote).t, [{ id: "a", name: "y", betrag: 5, notiz: "" }]);
});

test("ohne Basis (Ersteinrichtung): Vereinigung nach id", () => {
  const m = merge(undefined, { t: [B("l", 1)], einstellungen: { renditePct: 3 } }, { t: [B("r", 2)], einstellungen: { renditePct: 2, inflationPct: 1 } });
  assert.deepEqual(m.t.map(t => t.id).sort(), ["l", "r"]);
  assert.deepEqual(m.einstellungen, { renditePct: 3, inflationPct: 1 });
});

test("unveränderte Seite übernimmt die andere unverändert", () => {
  const basis = { a: 1, notizen: [{ id: "n", text: "x" }] };
  const remote = { a: 2, notizen: [{ id: "n", text: "y" }] };
  assert.deepEqual(merge(basis, basis, remote), remote);
  assert.deepEqual(merge(basis, remote, basis), remote);
});

// --- Server ---------------------------------------------------------------
test("Server: Token, Revisionsprüfung, 409 bei veraltetem baseRev, Persistenz", async () => {
  const dir = mkdtempSync(join(tmpdir(), "bp-sync-"));
  const port = 18700 + Math.floor(Math.random() * 200);
  const env = { ...process.env, TOKEN: "x".repeat(20), PORT: String(port), DATA_DIR: dir };
  const start = () => new Promise((res, rej) => {
    const p = spawn("node", [new URL("../server/sync-server.js", import.meta.url).pathname], { env });
    p.stdout.on("data", d => { if (String(d).includes("läuft")) res(p); });
    p.on("error", rej);
  });
  const url = `http://127.0.0.1:${port}/state`;
  const H = { Authorization: "Bearer " + "x".repeat(20), "Content-Type": "application/json" };
  let p = await start();
  try {
    assert.equal((await fetch(url)).status, 401);
    assert.equal((await fetch(url, { headers: { Authorization: "Bearer falsch" } })).status, 401);
    assert.deepEqual(await (await fetch(url, { headers: H })).json(), { rev: 0, state: null });

    let r = await fetch(url, { method: "PUT", headers: H, body: JSON.stringify({ baseRev: 0, state: { a: 1 } }) });
    assert.deepEqual(await r.json(), { rev: 1 });
    r = await fetch(url, { method: "PUT", headers: H, body: JSON.stringify({ baseRev: 0, state: { a: 2 } }) });
    assert.equal(r.status, 409);
    assert.deepEqual(await r.json(), { rev: 1, state: { a: 1 } });
    r = await fetch(url, { method: "PUT", headers: H, body: JSON.stringify({ baseRev: 1, state: { a: 3 } }) });
    assert.deepEqual(await r.json(), { rev: 2 });
    assert.equal((await fetch(url, { method: "PUT", headers: H, body: "kaputt" })).status, 400);

    const o = await fetch(url, { method: "OPTIONS" });
    assert.equal(o.status, 204);
    assert.equal(o.headers.get("access-control-allow-origin"), "https://seppbucher-develop.github.io");

    p.kill(); await new Promise(r => p.on("exit", r));
    p = await start(); // Neustart: Stand bleibt erhalten
    assert.deepEqual(await (await fetch(url, { headers: H })).json(), { rev: 2, state: { a: 3 } });
  } finally { p.kill(); }
});
