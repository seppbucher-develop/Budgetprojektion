# Budgetprojektion

Eine rein clientseitige Webapp (kein eigenes Backend, keine Datenübertragung
an Server der App-Betreiberin) für die persönliche Finanzplanung. Die
primären Funktionen erscheinen beim Öffnen als Kartenübersicht (analog dem
Schwesterprojekt „Flugbuch“); Sekundäres wie Backup/Restore steckt gesammelt
unter „Service“:

- **Einnahmen/Ausgaben** – alle Buchungen direkt in der App erfassen und
  pflegen (kein CSV-Import mehr), gefiltert nach Jahr (Default: laufendes
  Jahr) oder per Volltextsuche über Bezeichnung/Betrag (durchsucht alle
  Jahre). Jede Buchung trägt drei Daten: das Buchungsdatum (für den
  Budgetvergleich), das Valutadatum (für die Rendite-Analyse) und einen
  automatisch gesetzten Erfassungszeitpunkt. Beim Eintippen der Bezeichnung
  schlägt ein Typeahead passende frühere Buchungen vor (je Bezeichnung die
  jüngste); Auswahl übernimmt Unterkategorie, Betrag, Vorzeichen und
  Währung. Buchungen können in Fremdwährung erfasst werden (Default CHF);
  bei Fremdwährung schlägt die App automatisch den Kurs vor (siehe
  „Wechselkurse“ unten) – zum Valutadatum, oder den aktuellen Kurs, wenn das
  Valutadatum in der Zukunft liegt oder eine Vorlage gewählt wurde (nie den
  ggf. veralteten Kurs der Vorlage selbst) –, bleibt aber jederzeit manuell
  überschreibbar. Über „Wiederkehrend…“ lassen sich zudem Regeln für
  automatisch zu erzeugende Buchungen pflegen (z. B. Miete, Abos): beim
  Öffnen der App prüft sie, ob seit der letzten Erzeugung ein Termin fällig
  geworden ist (wöchentlich/monatlich/quartalsweise/halbjährlich/jährlich),
  und legt dafür je eine normale, unabhängige Buchung an — auch rückwirkend
  für mehrere verpasste Termine, falls die App länger nicht geöffnet war.
  Jeder Termin wird aus dem Startdatum berechnet (ab 31. Januar monatlich:
  28. Februar, dann wieder 31. März – kein Abdriften auf den 28.).
  Bearbeiten oder Löschen einer Regel wirkt sich nur auf künftige
  Erzeugungen aus, nie auf bereits erzeugte Buchungen; ein während der
  (asynchronen) Kursabfrage geänderter Stand führt nicht zu Doppelbuchungen. Fällt ein Termin auf
  ein Wochenende oder einen gesamtschweizerischen Feiertag (Neujahr,
  Karfreitag, Ostermontag, Auffahrt, Pfingstmontag, 1. August, Weihnachten,
  Stephanstag), wird er je Regel auf den nächsten Werktag (Standard), den
  vorhergehenden Werktag verschoben oder exakt gebucht (`js/feiertage.js`).
  Über „⚡ Strom Auto…“ werden pro Quartal die Stromrechnung (verrechnete
  kWh + Betrag, optional Zahlungsdatum als Valuta) und die an der
  Ladestation je Monat ans Elektroauto gelieferten kWh erfasst (ersetzt die
  frühere Excel-Tabelle `Strom_Auto.xlsx`). Mit „Weiter“ zeigt der Dialog
  die daraus entstehenden Buchungen (Datum, Text, Unterkategorie, Betrag,
  Total = Rechnung); erst „Buchen“ legt sie an. Die Buchungen: je Monat der Auto-Anteil (kWh × Preis/kWh der Rechnung) unter
  der gewählten Kraftstoff-Unterkategorie, Buchungsdatum letzter Tag des
  Monats; die Differenz zum Rechnungsbetrag als Betriebskosten,
  Buchungsdatum letzter Tag des abgerechneten Quartals (Rechnung trifft im
  Folgequartal ein). Beträge sind auf Rappen gerundet, die Summe entspricht
  immer exakt dem Rechnungsbetrag. Die Buchungen werden bei jedem Speichern
  des Quartals neu erzeugt; ein Klick auf eine solche Buchung (⚡) öffnet
  darum das Quartal statt des normalen Buchungsdialogs. Buchungstexte:
  „Strom Jun 123.9x0.26“ (Monat, kWh × Preis/kWh) bzw. „Strom 2026q2“
  (Betriebskosten).
- **Budget** – Kosten und Erträge pro Jahr, pro Kategorie (z. B. Auto, Wohnen,
  AHV/PK, siehe „Kategorien verwalten“). Jeder Posten gilt entweder
  *wiederkehrend* ab einem Datum (bis zur nächsten Änderung derselben
  Kategorie) oder *einmalig* nur in seinem Jahr (z. B. eine Anschaffung).
- **Vermögen** – Kontostände zu einem oder mehreren Stichtagen.
- **Projektion** – 30-Jahres-Hochrechnung des Vermögens auf Basis von
  budgetierten Erträgen und Kosten sowie Rendite- und Inflationsannahmen.
  Die Rechnung startet am jüngsten Vermögens-Stichtag: im Stichtag-Jahr
  zählen Budget und Rendite nur anteilig für den Rest des Jahres (Stichtag
  15.11. → 46/365, 31.12. → ab Folgejahr); liegt der Stichtag vor dem
  laufenden Jahr, werden die Zwischenjahre mitprojiziert.
- **Realvergleich** – reale Buchungen mit dem Budget vergleichen (Tabelle +
  Diagramm) und automatisch erkannte Einsparungsmöglichkeiten bzw.
  Budgetreserven anzeigen.
- **Analyse** – tatsächliche Vermögensrendite zwischen zwei Vermögens-Stichtagen
  (Vermögensänderung abzüglich des effektiven Netto-Cashflows in der
  Zwischenzeit). Der Cashflow kommt aus dem Valutadatum jeder Buchung, nicht
  aus dem Buchungsdatum (das für den Budgetvergleich massgeblich ist, aber
  vom tatsächlichen Zahlungszeitpunkt abweichen kann).

Der Button „?“ oben rechts im Bereich „Service“ öffnet eine
Hilfe/Dokumentation (Dialog, `js/hilfeDialog.js`; Text statisch in `index.html`).

Unter „Service“ gibt es zudem einen Notizen-Editor (Textzeilen, wahlweise
als Todo mit Checkbox), der mit dem Backup gesichert wird.

## Nutzung

Keine Build-Schritte nötig. Lokal servieren, z. B.:

```bash
python3 -m http.server 8000
```

und dann `http://localhost:8000` öffnen (ein direktes Öffnen der
`index.html` per `file://` funktioniert wegen der ES-Module nicht in allen
Browsern zuverlässig).

Alle Daten (Budget, Vermögen, Einnahmen/Ausgaben, Einstellungen) werden
ausschliesslich im `localStorage` des Browsers gespeichert.

### Wechselkurse

Für Buchungen in Fremdwährung ruft die App den Tageskurs zum Valutadatum bei
der [Frankfurter API](https://frankfurter.dev) ab (Kursdaten der
Europäischen Zentralbank, kostenlos, ohne API-Key, mit CORS-Freigabe für
Browser-Aufrufe — siehe `js/fx.js`). Das ist der einzige externe
Netzwerkaufruf der App; schlägt er fehl (kein Netz, Datum in der Zukunft,
Kurs für diesen Tag nicht verfügbar) bleibt der Kurs manuell erfassbar/
korrigierbar. CHF-Buchungen lösen nie einen Aufruf aus (Kurs fest 1).

### Als App aufs Handy

Die App ist als PWA installierbar: auf Android/Chrome über „Zum
Startbildschirm hinzufügen“ (nutzt `manifest.json`), auf iOS/Safari über
„Zum Home-Bildschirm“ (nutzt `icons/apple-touch-icon.png` +
`apple-mobile-web-app-*`-Meta-Tags in `index.html`). Erscheint dort mit dem
Label „Budget“ und öffnet ohne Browser-Chrome (`display: standalone`). Das
Icon (Note + Münzen) liegt als Vektorquelle unter `icons/icon.svg` bzw.
`icons/icon-maskable.svg`; alle PNG-Grössen sind daraus gerendert.

### Buchungsvorschläge aus Bank-Benachrichtigungen (Android)

Eine Webapp kann Benachrichtigungen anderer Apps nicht lesen. Darum liest
eine Automatisierungs-App (Tasker, MacroDroid, Automate) die Push-Meldung der
Bank und öffnet damit diese App: `index.html?vorschlag=<Text>`. Die App
erkennt Betrag, Währung, Gegenpartei und Art (Ausgabe/Einnahme), übernimmt
die Unterkategorie aus der jüngsten früheren Buchung mit gleicher (sonst
ähnlicher) Bezeichnung und öffnet den Buchungsdialog **vorausgefüllt**
(✓ = buchen, ✕ = später, 🗑 = verwerfen). Was nicht sofort gebucht wird,
bleibt als Vorschlag in der Liste 📥 (Zähler am Symbol und an der
Startkarte); aus der Liste lassen sich mehrere nacheinander abarbeiten.
Ist keine Unterkategorie bekannt, steht „– bitte wählen –“ im Feld. Der
Text wird nur lokal ausgewertet und nie versendet; Vorschläge sind Teil
des Backups.

Erkannt
werden z. B. Yuh-Meldungen wie „36,50 CHF an Volg Laden Bellwald bezahlt“
(Ausgabe) und „… von … erhalten/gutgeschrieben“ (Einnahme); andere Formate
fallen auf „Betrag + Währung, Rest = Bezeichnung“ zurück. Findet sich gar
kein Betrag, meldet die App das.

**Auslöser „App öffnen“ (empfohlen, Sammelaufruf).** Eine Webapp kann beim
Öffnen nicht selbst nachsehen, welche Meldungen es gibt – das kann nur die
Automatisierungs-App. Sie arbeitet darum in zwei Schritten: Im Hintergrund
*sammelt* sie jede Yuh-Meldung, und sobald du die App öffnest, übergibt sie
alles Gesammelte auf einmal an `index.html?vorschlaege=<Zeilen>`. Die App
legt daraus die Vorschläge an und zeigt die Liste 📥 (bei genau einem
Vorschlag direkt die vorausgefüllte Buchung). Eine Zeile pro Meldung:
`zeit|text` oder `zeit|titel|text`, getrennt durch Zeilenumbruch oder `;;`;
`zeit` als `HH:MM` oder `HH.MM` (Tasker `%TIME`), optional mit Datum
`YYYY-MM-DD HH:MM`. Mit Zeit erkennt die App Doppelmeldungen.

Einrichtung mit Tasker (MacroDroid analog; Namen der Aktionen können je
nach Version leicht abweichen):

1. *Sammeln*: Profil → Ereignis → UI → *Benachrichtigung*, Besitzer-App: Yuh
   (Tasker braucht einmalig den Zugriff auf Benachrichtigungen). Task:
   *Variable Setzen* `%YuhQueue` auf `%YuhQueue;;%TIME|%antitle|%antext`
   (hängt jede Meldung an; das führende `;;` ignoriert die App). Wichtig: Der
   Variablenname braucht einen Grossbuchstaben – rein kleingeschriebene
   Variablen sind in Tasker lokal und gehen nach dem Task verloren.
2. *Beim Öffnen*: Profil → App → „Budget“ (die App muss installiert sein,
   nicht nur als Verknüpfung). Task, alle Aktionen nur wenn `%YuhQueue`
   gesetzt ist:
   - *Variable Umrechnen*: `%YuhQueue`, Funktion URL-Kodierung, Ergebnis `%enc`
   - *URL öffnen*: `https://seppbucher-develop.github.io/Budgetprojektion/index.html?vorschlaege=%enc`
   - *Variable Lösche*: `%YuhQueue`.

Einzelaufruf (ohne Sammeln, jede Meldung öffnet sofort die App):
`index.html?vorschlag=<Text>&titel=<Titel>&zeit=HH:MM&datum=YYYY-MM-DD`
(alle Werte URL-kodiert; nur `vorschlag` ist Pflicht).

Damit der Link in der installierten App statt im Browser aufgeht: Android →
Einstellungen → Apps → „Budget“ → *Standardmässig öffnen* → unterstützte
Links öffnen aktivieren. Beim Öffnen lädt die App einmal neu, weil Tasker sie
erst beim Start erkennt und dann mit den Daten aufruft.

**Zuordnung der Unterkategorie**: gleiche Bezeichnung (ohne Akzente/
Gross-Kleinschreibung) → sonst Wortvergleich ohne Rechtsformen (GmbH, AG …):
„Café Volken GmbH Sport“ findet eine frühere Buchung „Volken“, „Cafe Volken“
oder „Volken Sport“ → sonst Textteiltreffer. Mehr übereinstimmende Wörter
gewinnen, dann die jüngste Buchung.

### Offline-Nutzung

Ein Service Worker (`sw.js`, analog zum Schwesterprojekt „Flugbuch“) macht
die App ab dem zweiten Online-Aufruf offline nutzbar: alle eigenen Dateien
(HTML/CSS/JS, Icons, Manifest) werden beim ersten Besuch im Cache abgelegt
und danach nach der Strategie „stale-while-revalidate“ ausgeliefert — sofort
aus dem Cache, während im Hintergrund ein Netzwerk-Update für den nächsten
Aufruf läuft (kein Warten auf einen Netzwerk-Timeout bei schwachem/keinem
Netz). Ist der Browser offline, erscheint unten ein Hinweisbanner „Offline —
zuletzt gespeicherter Stand“. Einzige Ausnahme vom Caching ist die
Wechselkursabfrage (siehe oben) — die App selbst bleibt davon unabhängig
voll nutzbar.

Im Tab „Service“ lässt sich unter „Updates & Offline-Cache“ per Checkbox auf
„network-first“ umschalten: dann lädt die App bei jedem Öffnen zuerst die
neueste Version übers Netz (Updates sofort sichtbar, aber bei schwachem
Empfang potenziell spürbar langsamer) — praktisch zum Testen neuer
Versionen, ohne dafür lokal den Cache manuell zu löschen.

**Bei jeder Änderung an `js/*.js`** erhöht `scripts/bump-js-version.sh`
automatisch auch `CACHE_VERSION` in `sw.js` mit — sonst würde ein bereits
installierter Service Worker seinen alten Cache unverändert weiterverwenden
und Fixes kämen nicht an.

### Kategorien verwalten

Im Tab „Budget“ über „Kategorien verwalten…“: Kategorien (z. B. "Wohnen")
und ihre Unterkategorien (z. B. "Miete") werden mit einer stabilen ID als
Primärschlüssel angelegt/umbenannt/gelöscht (Löschen ist blockiert, solange
sie noch von einem Budget-Posten oder einer realen Buchung referenziert
werden).

### Budget, Vermögen & Buchungen pflegen

Budget-Posten, Vermögens-Stichtage und Einnahmen/Ausgaben-Buchungen werden
direkt in der App gepflegt (hinzufügen, bearbeiten, löschen) — es gibt
keinen Datei-Import dafür.

### Backup & Restore

Im Tab „Service“ lässt sich der gesamte App-Zustand (Budget, Vermögen,
Einnahmen/Ausgaben, Einstellungen) als Datei sichern und wieder
einspielen — z. B. vor grösseren Änderungen oder zum Übertragen auf ein
anderes Gerät. Das Backup sichert generisch jeden `localStorage`-Schlüssel
der App (Präfix `budgetprojektion.`), neue Daten werden also automatisch
mitgesichert. Der Dateiname enthält App-Version, den optional im Feld „Gerätename“ gewählten Namen und das Datum
(`budgetprojektion-backup-v0.1.0-Sepp-Handy-2026-09-22.json.gz`; bei fehlender
gzip-Unterstützung unkomprimiert als `.json`). Ein roter Punkt am Tab zeigt
ungesicherte Änderungen seit dem letzten Backup an.

Ein Restore ersetzt alle aktuellen Daten vollständig durch den Inhalt der
Backup-Datei (nach Bestätigung). Die Datei wird vorher geprüft (lesbares
JSON, Textwerte, lesbarer App-Zustand) und alles-oder-nichts eingespielt:
schlägt ein Schreibvorgang fehl, werden die alten Werte wiederhergestellt.

**Speicherwarnung:** Scheitert das Schreiben in den `localStorage` (voll/
blockiert), zeigt ein rotes Banner oben eine Warnung. Ist der gespeicherte
Zustand beim Laden nicht lesbar, wird eine Rohkopie unter dem Schlüssel
`budgetprojektion-defekt-sicherung` abgelegt (statt sie beim nächsten
Speichern zu überschreiben) und ebenfalls gewarnt.

**Backup-Ordner (automatisch, nur Chrome/Edge Desktop):** Über die File
System Access API lässt sich einmalig ein lokaler Ordner festlegen (z. B.
ein Cloud-Sync-Ordner) — künftige Backups landen danach automatisch dort,
ganz ohne Dialog. Der Ordner wird (getrennt von den App-Daten) in einer
eigenen IndexedDB-Datenbank gemerkt, gilt nur für diesen Browser auf diesem
Gerät und zeigt vorhandene Backups im Ordner direkt zum Wiederherstellen an.
Auf Browsern ohne diese API (Safari, Firefox, alle mobilen Browser) bleibt
es beim Teilen-/Download-Weg oben.

### Gemeinsame Daten mehrerer Personen (optional)

Unter „Service → Gemeinsame Daten“ lässt sich die App mit einem eigenen
kleinen Sync-Server verbinden (z. B. auf einer Synology-NAS, Anleitung in
[`server/README.md`](server/README.md)), damit z. B. zwei Personen auf Handy und
PC dieselben Daten nutzen. **Ohne Verbindung ändert sich nichts** – die App
bleibt rein lokal, und es werden keine Daten übertragen. Geteilt wird der
gesamte App-Zustand. Abgeglichen wird beim Start, beim Zurückkehren in die
App, alle 60 s und kurz nach jeder Änderung: der Stand des Servers, der eigene
Stand und der beim letzten Abgleich gemerkte Stand werden je Eintrag (`id`)
und Feld zusammengeführt (`js/syncMerge.js`). Ändern beide verschiedene
Buchungen/Felder, bleibt alles erhalten; wird dasselbe Feld gleichzeitig
geändert, gewinnt das Gerät, das zuletzt abgleicht; eine Änderung schlägt eine
gleichzeitige Löschung. Wiederkehrende Buchungen werden erst nach dem
Abgleich geprüft, damit zwei Geräte nicht dieselbe Miete doppelt erzeugen.
Adresse und Token liegen nur im Browser dieses Geräts (nicht im Backup). Das
Backup bleibt unabhängig davon als zusätzliche Sicherung bestehen.

## Versionierung

Die Version der App wird aus Git-Tags abgeleitet und in `version.json`
festgehalten (es gibt keinen Build-Server, der das für die App selbst
automatisch könnte). Sie erscheint im Footer sowie im Dateinamen jedes
Backups (Tab „Service“).

**Patch-Version (v0.1.0 → v0.1.1 → v0.1.2 → …): automatisch.** Der
GitHub-Actions-Workflow `.github/workflows/bump-version.yml` läuft nach
jedem Push auf `master` (z. B. jedem PR-Merge), zählt die Patch-Stelle des
letzten Tags eins hoch, committet die neue `version.json` und setzt den
passenden Tag — ganz ohne manuellen Schritt.

**JS-Cache-Buster (`?v=N`, `CACHE_VERSION` in `sw.js`): ebenfalls automatisch.**
Wurden `js/*.js`, `css/`, `index.html` oder `sw.js` geändert, führt derselbe
Workflow `scripts/bump-js-version.sh` aus und committet das zusammen mit
`version.json`. Manuelles Hochzählen ist nicht mehr nötig.

**Minor/Major-Version (z. B. v0.2.0 oder v1.0.0): manuell**, wenn ein
größerer Sprung gewünscht ist. Der nächste automatische Patch-Bump zählt
danach ab diesem neuen Tag weiter:

```sh
git tag v1.0.0
./scripts/update-version.sh
git add version.json
git commit -m "Version v1.0.0"
git push && git push --tags
```

Der Workflow braucht Schreibrechte für den `GITHUB_TOKEN` (Repo-Einstellung
**Settings → Actions → General → Workflow permissions → "Read and write
permissions"**) sowie einen `master`, der direkte Pushes von GitHub Actions
zulässt (keine Branch-Protection-Regel, die das verhindert).

## Tests

Die reine Rechenlogik (wiederkehrende Termine, Projektion, Backup-Prüfung,
Verzichtsanalyse) ist mit Node-Bordmitteln getestet, ohne Build/Abhängigkeiten:

```bash
node --test tests/rechnen.test.mjs
node --test tests/vorschlaege.test.mjs
```

(`tests/vorschlaege.test.mjs`: Auswertung von Bank-Benachrichtigungen,
Kategorie-Zuordnung, Duplikaterkennung.)

## Struktur

- `index.html` – Tabs, Formulare, Dialoge
- `tests/rechnen.test.mjs`, `tests/vorschlaege.test.mjs` – Node-Tests der Rechenlogik (siehe „Tests“)
- `js/vorschlaege.js`, `js/vorschlaegeDialog.js` – Buchungsvorschläge aus Bank-Benachrichtigungen (Logik bzw. Oberfläche)
- `sw.js` – Service Worker für Offline-Nutzung (siehe „Offline-Nutzung“ oben)
- `css/style.css` – Styling (hell/dunkel via `prefers-color-scheme`)
- `js/store.js` – zentraler Zustand inkl. `localStorage`-Persistenz
- `js/dateUtils.js` – Datumshilfsfunktionen
- `js/kategorien.js` – Kategorie-/Unterkategorie-Stammdaten (find-or-create,
  Namens-Lookup, Verwendungsprüfung) und die einmalige Migration alter
  Freitext-Felder auf IDs
- `js/kategorienDialog.js` – CRUD-Dialog "Kategorien verwalten" (Budget-Tab)
- `js/transaktionen.js` – Migration alter CSV-Import-Felder auf Buchungs-/
  Valuta-/Erfassungsdatum sowie Fremdwährung/Kurs, sowie die Vorlagen-Suche
  für den Typeahead
- `js/fx.js` – Wechselkurs-Abfrage (Frankfurter API) für Fremdwährungs-Buchungen
- `js/einnahmenAusgabenTab.js` – CRUD-UI "Einnahmen/Ausgaben" inkl.
  Erfassungsdialog mit Bezeichnungs-Typeahead und Währungs-/Kurserfassung
- `js/wiederkehrendeBuchungen.js` – Erzeugungslogik für wiederkehrende
  Buchungen (fällige Termine berechnen, Buchungen inkl. Fremdwährungskurs
  erzeugen), aufgerufen beim App-Start (siehe `js/app.js`)
- `js/wiederkehrendDialog.js` – CRUD-UI "Wiederkehrende Buchungen verwalten"
- `js/stromAuto.js` – Berechnung Strom Auto (Preis/kWh, Kraftstoff-Anteil je
  Monat, Betriebskosten) und Erzeugung der zugehörigen Buchungen
- `js/stromAutoDialog.js` – Erfassungsdialog "Strom Auto" (Quartale, Ladung je Monat)
- `js/budgetTab.js`, `js/vermoegenTab.js` – CRUD-UI für Budget/Vermögen
- `js/projection.js`, `js/projectionTab.js` – 30-Jahres-Projektion
- `js/compare.js`, `js/compareTab.js` – Abweichungsanalyse & Sparpotenzial
- `js/istkostenTab.js` – Istkostenvergleich (reale Buchungen über drei Jahre)
- `js/renditeAnalyse.js`, `js/renditeTab.js` – Vermögensrendite zwischen zwei
  Stichtagen (Cashflow aus dem Valutadatum jeder Buchung)
- `js/charts.js` – Canvas-Diagramme (Linien-/Balkendiagramm)
- `js/backup.js`, `js/backupTab.js` – Backup & Restore
- `js/sync.js`, `js/syncMerge.js`, `js/syncTab.js` – optionaler Sync (Client, Merge-Logik, Oberfläche); `server/` – Sync-Server für die NAS
- `js/fsapiHandle.js` – IndexedDB-Ablage für den gewählten Backup-Ordner (File System Access API)
- `js/version.js` – lädt `version.json` und zeigt sie im Footer an
- `js/hilfeDialog.js` – Hilfe-Dialog („?“-Button im Service-Bereich)
- `js/collapsibleHints.js` – macht Erklärungstexte (`.hint.collapsible`)
  standardmässig eingeklappt und über ein Symbol aufklappbar
- `js/app.js` – Kartenübersicht/Tab-Navigation und Bootstrap
- `version.json` – aktuelle Versionsnummer (siehe Abschnitt Versionierung)
- `scripts/update-version.sh` – schreibt den aktuellen Git-Tag nach `version.json`
- `scripts/bump-js-version.sh` – erhöht den JS-Modul-Cache-Buster (`?v=`) in
  `index.html` und allen `js/*.js`-Imports
- `.github/workflows/bump-version.yml` – zählt die Patch-Version bei jedem Push auf `master` automatisch hoch
- `manifest.json`, `icons/` – App-Icon & PWA-Installierbarkeit (siehe Abschnitt „Als App aufs Handy“)
