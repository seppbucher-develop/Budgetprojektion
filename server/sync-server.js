// Minimaler Sync-Server für die Budgetprojektion (optional, z. B. auf der
// Synology-NAS). Keine Abhängigkeiten, nur Node >= 18.
//
//   GET  /state  -> { rev, state }        (state ist null, solange nichts hochgeladen wurde)
//   PUT  /state  <- { baseRev, state }    200 { rev } | 409 { rev, state } wenn baseRev veraltet
//   GET  /health -> ok
//
// Alle /state-Aufrufe brauchen "Authorization: Bearer <TOKEN>".
// Umgebungsvariablen: TOKEN (Pflicht), PORT (8787), DATA_DIR (/data),
// ALLOWED_ORIGIN (https://seppbucher-develop.github.io), HISTORY (30).
"use strict";
const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const TOKEN = process.env.TOKEN || "";
const PORT = Number(process.env.PORT) || 8787;
const DATA_DIR = process.env.DATA_DIR || "/data";
const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN || "https://seppbucher-develop.github.io";
const HISTORY = Number(process.env.HISTORY) || 30;
const MAX_BYTES = 20 * 1024 * 1024;

if (TOKEN.length < 16) {
  console.error("TOKEN fehlt oder ist zu kurz (mindestens 16 Zeichen).");
  process.exit(1);
}

const DATEI = path.join(DATA_DIR, "state.json");
const VERLAUF = path.join(DATA_DIR, "verlauf");
fs.mkdirSync(VERLAUF, { recursive: true });

let aktuell = { rev: 0, state: null };
try { aktuell = JSON.parse(fs.readFileSync(DATEI, "utf8")); } catch (e) { /* noch leer */ }

function speichern(neu) {
  // Vorherigen Stand in den Verlauf legen (Sicherheitsnetz gegen Fehlbedienung).
  if (aktuell.state != null) {
    fs.writeFileSync(path.join(VERLAUF, "state-" + String(aktuell.rev).padStart(8, "0") + ".json"), JSON.stringify(aktuell));
    fs.readdirSync(VERLAUF).sort().slice(0, -HISTORY).forEach(function (f) { fs.unlinkSync(path.join(VERLAUF, f)); });
  }
  const tmp = DATEI + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(neu));
  fs.renameSync(tmp, DATEI);
  aktuell = neu;
}

function tokenOk(header) {
  const m = /^Bearer (.+)$/.exec(header || "");
  if (!m) return false;
  const a = crypto.createHash("sha256").update(m[1]).digest();
  const b = crypto.createHash("sha256").update(TOKEN).digest();
  return crypto.timingSafeEqual(a, b);
}

function antwort(res, code, obj, cors) {
  const body = typeof obj === "string" ? obj : JSON.stringify(obj);
  res.writeHead(code, Object.assign({
    "Content-Type": typeof obj === "string" ? "text/plain" : "application/json",
    "Cache-Control": "no-store"
  }, cors));
  res.end(body);
}

http.createServer(function (req, res) {
  const cors = {
    "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
    "Access-Control-Allow-Headers": "Authorization, Content-Type",
    "Access-Control-Allow-Methods": "GET, PUT, OPTIONS",
    "Vary": "Origin"
  };
  const url = req.url.split("?")[0];
  if (req.method === "OPTIONS") return antwort(res, 204, "", cors);
  if (url === "/health") return antwort(res, 200, "ok", cors);
  if (url !== "/state") return antwort(res, 404, { fehler: "nicht gefunden" }, cors);
  if (!tokenOk(req.headers.authorization)) return antwort(res, 401, { fehler: "Token falsch" }, cors);

  if (req.method === "GET") return antwort(res, 200, aktuell, cors);

  if (req.method === "PUT") {
    const teile = [];
    let groesse = 0;
    req.on("data", function (c) {
      groesse += c.length;
      if (groesse > MAX_BYTES) { antwort(res, 413, { fehler: "zu gross" }, cors); req.destroy(); return; }
      teile.push(c);
    });
    req.on("end", function () {
      if (res.writableEnded) return;
      let body;
      try { body = JSON.parse(Buffer.concat(teile).toString("utf8")); } catch (e) { return antwort(res, 400, { fehler: "kein JSON" }, cors); }
      if (!body || typeof body.state !== "object" || body.state === null || Array.isArray(body.state) || typeof body.baseRev !== "number") {
        return antwort(res, 400, { fehler: "baseRev/state fehlen" }, cors);
      }
      if (body.baseRev !== aktuell.rev) return antwort(res, 409, aktuell, cors);
      speichern({ rev: aktuell.rev + 1, state: body.state });
      return antwort(res, 200, { rev: aktuell.rev }, cors);
    });
    return;
  }
  antwort(res, 405, { fehler: "Methode nicht erlaubt" }, cors);
}).listen(PORT, function () { console.log("Sync-Server läuft auf Port " + PORT); });
