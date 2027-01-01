# Sync-Server (optional) – Budgetprojektion auf der Synology-NAS

Mit diesem kleinen Dienst teilen sich mehrere Personen/Geräte (z. B. Handy und
PC) dieselben Daten. Er speichert den App-Zustand als eine JSON-Datei und
hält die letzten 30 Stände im Ordner `data/verlauf/` als Sicherheitsnetz. Ohne
diesen Server bleibt die App rein lokal.

## 1. Auf der NAS installieren (Container Manager)

1. Ordner `server/` auf die NAS kopieren, z. B. nach `/docker/budget-sync/`
   (File Station).
2. In `docker-compose.yml` das `TOKEN` durch ein langes Zufallspasswort ersetzen
   (mind. 16 Zeichen). Beide Personen tragen dasselbe Token in der App ein.
3. DSM → **Container Manager → Projekt → Erstellen**, Ordner wählen, starten.
4. Test: `http://NAS-IP:8787/health` im Browser muss `ok` anzeigen.

## 2. Von aussen per HTTPS erreichbar machen

Die App läuft über https (GitHub Pages); der Browser blockiert deshalb
Anfragen an einen `http://`-Server. Nötig ist also eine https-Adresse:

1. DSM → Systemsteuerung → **Externer Zugriff → DDNS**: Adresse anlegen
   (z. B. `meinnas.synology.me`).
2. Systemsteuerung → **Sicherheit → Zertifikat**: Let's-Encrypt-Zertifikat für
   diese Adresse.
3. Systemsteuerung → **Anmeldeportal → Erweitert → Reverse Proxy → Erstellen**:
   Quelle `HTTPS`, Host `meinnas.synology.me`, Port `8788` →
   Ziel `HTTP`, `localhost`, Port `8787`.
4. Am Router Port 8788 auf die NAS weiterleiten (oder Zugriff nur über VPN,
   z. B. Tailscale/Synology-VPN, falls du nichts freigeben willst).

Adresse für die App: `https://meinnas.synology.me:8788`

## 3. In der App verbinden

App → Service → **Gemeinsame Daten**: Adresse und Token eintragen →
*Verbinden*.

* **Erstes Gerät:** Server ist leer, die lokalen Daten werden hochgeladen.
* **Zweites Gerät:** Die App fragt, ob die lokalen Daten durch die Serverdaten
  ersetzt werden sollen – hier **OK** wählen (sonst werden zwei getrennt
  angelegte Datensätze zusammengeführt, was doppelte Kategorien ergeben kann).

## Hinweise

* Die Daten liegen unverschlüsselt im Ordner `data/` der NAS – wie jede andere
  Datei dort. Das Token schützt den Zugriff über das Netz; HTTPS schützt die
  Übertragung.
* Token ändern: in `docker-compose.yml` ersetzen, Projekt neu starten und auf
  beiden Geräten neu verbinden.
* Ein Fehlstand lässt sich zurückholen: gewünschte Datei aus `data/verlauf/`
  nach `data/state.json` kopieren (Container vorher stoppen).
* Konfiguration: `PORT`, `DATA_DIR`, `ALLOWED_ORIGIN` (Adresse der App),
  `HISTORY` (Anzahl Verlaufsstände).
* Tests: `node --test tests/sync.test.mjs`.
