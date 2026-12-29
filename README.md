# OpenAirLog-Addon für Home Assistant

**ein privates Addon für [OpenAirLog](https://openairlog.de) .**

OpenAirLog ist ein richtig starkes Flugbuch: Dienstplan, Statistiken,
Auswertungen, sauber gemacht und kostenlos. Diese Integration verbindet das Flugbuch
mit dem, was zuhause passieren soll.

Genau dafür ist das hier gedacht: Dienste als Kalender und Sensoren in Home
Assistant, damit Automationen daran andocken können — Heizung hochfahren, bevor
du aus Tokio zurück bist, Kaffee nur an Tagen ohne Frühdienst, eine Nachricht
nach Hause, wenn sich der Umlauf verschiebt.

Ausgewertet, geblättert und gepflegt wird dein Flugbuch weiterhin dort, wo es
hingehört: bei OpenAirLog. Die Integration ist **rein lesend** und schreibt
nichts zurück.

## Danke

Diese Integration lebt vollständig von der Arbeit eines anderen. **Danke an den
Entwickler von OpenAirLog** — für ein Werkzeug, das fliegendem Personal den
Alltag leichter macht, für die Mühe, die darin steckt, und für eine offene API,
die so etwas hier überhaupt erst möglich macht.

> **Kein offizielles Projekt.** Ich bin schlicht Nutzer von OpenAirLog — nicht
> an der Entwicklung beteiligt, in keiner Weise damit verbunden, und profitiere
> einfach von seiner Arbeit. Diese Integration ist privat entstanden und wird
> hier von mir gepflegt. Fragen und Fehler dazu also bitte **ins Repo hier**.


## Entitäten

| Entität | Bedeutung |
|---|---|
| `calendar.openairlog_dienstplan` | Alle Umläufe und freien Tage als Kalender |
| `binary_sensor.openairlog_im_dienst` | Läuft gerade ein Dienst? |
| `sensor.openairlog_naechster_dienst` | **Briefing-Beginn** des nächsten Umlaufs |
| `sensor.openairlog_dienstende` | Zurück an der Basis |
| `sensor.openairlog_losfahren` | Wechselt mit: vor dem Dienst die Anfahrt, währenddessen die Heimkehr |
| `sensor.openairlog_voraussichtlich_zuhause` | Dienstende plus Heimweg |
| `sensor.openairlog_flugstunden_gesamt` | Blockstunden aus der Statistik |
| `sensor.openairlog_landungen_gesamt` | Landungen aus der Statistik |

## Dashboard-Karte

Die Integration bringt eine eigene Lovelace-Karte mit — **keine getrennte
HACS-Installation nötig**, sie meldet sich beim Start selbst am Frontend an.
Im Kartenmenü heißt sie **„OpenAirLog Dienst"**.

```yaml
type: custom:openairlog-card
entity: sensor.openairlog_naechster_dienst   # optional, wird sonst gesucht
```

```
✈ Nächster Umlauf                    in 3 Tagen
Tokyo                                    01:47
HND · Japan                      ORTSZEIT · +7 H
So 12.07. 12:20 – Mi 15.07. 19:19
[LH716, LH717]  [2 Abschnitte]
──────────────────────────────────────────────
 14:10  EDDF ── LH716 ── RJTT  02:31⁺¹  B748
 04:57  RJTT ── LH717 ── EDDF  19:19    B748
──────────────────────────────────────────────
🚆  Losfahren in 3 Tagen um 10:20
🏠  Du bist Mi 15.07. um 21:49 zurück
```

Die Restzeit färbt sich nach Dringlichkeit — gelb ab drei Stunden, rot ab einer
Stunde, „jetzt los!" wenn die Losfahrzeit überschritten ist. Maßgeblich ist dabei
die **Losfahrzeit**, nicht der Dienstbeginn: Bei langer Anfahrt ist das die Zahl,
die zählt.

Im laufenden Umlauf färbt sich die Karte blau, kurz vor dem Losfahren orange.

## Flughäfen im Klartext und Ortszeit

Die Karte zeigt das **Ziel des Umlaufs** — nicht den letzten Halt (das ist ja
wieder die Basis), sondern den Ort mit der längsten Standzeit, also das Layover.
Dazu die **Ortszeit dort** und den Versatz zu zuhause: praktisch für alle, die
wissen wollen, ob sie dich gerade wecken würden.

Zwei Quellen, beide ohne Konto und ohne Schlüssel:

* **airportsdata** (lokal, MIT-Lizenz) — Zeitzone, Land und Ort aus der Station
  im Dienstplan. Kein Netzabruf, funktioniert für jeden Flug.
* **[adsbdb.com](https://www.adsbdb.com)** — der gebräuchlichere Ortsname
  („Vancouver" statt „Richmond") und das ICAO-Rufzeichen (LH492 → DLH492).
  Jede Flugnummer wird nur **einmal pro Neustart** abgefragt und dann gemerkt;
  der Dienst ist frei und wird privat betrieben. Kennt adsbdb eine Nummer nicht
  oder meldet ein anderes Ziel als der Dienstplan, gilt der Dienstplan.

Auf der **Kurzstrecke** fliegt Lufthansa meist mit alphanumerischen Rufzeichen
(DLH7JF statt DLH1234) – die kennt adsbdb unter der Flugnummer aus dem
Dienstplan nicht. Das macht nichts: Ort, Land und Ortszeit kommen aus der
lokalen Tabelle, nur das Rufzeichen bleibt leer. Gängige Ziele erscheinen mit
deutschem Namen (Wien, Mailand, Florenz, Malta …).

Neue Attribute am Dienst-Sensor: `ziel_ort`, `ziel_flughafen`, `ziel_land`,
`ziel_land_iso`, `ziel_iata`, `ziel_zeitzone`, `rufzeichen`.

## Wetter am Layover

Für jeden **Layover** des nächsten (bzw. laufenden) Umlaufs zeigt die Karte das
Wetter **für die ganze Dauer des Aufenthalts**: je Tag Symbol, Höchst- und
Tiefstwert und Regenmenge. Bei einer Tour mit mehreren Stopps (z. B. Nightstop
in Wien, dann München) bekommt jeder Ort seine eigene Zeile.

* **Was zählt als Layover?** Jeder Halt außerhalb der Basis, an dem die Pause
  bis zum nächsten Flug länger ist als die *Umlauf-Grenze* aus den Optionen
  (Standard 3 Stunden). Eine kurze Wende in Hamburg ist also keiner.
* **Welche Tage?** Vom Ankunfts- bis zum Abflugtag, gezählt in **Ortszeit** am
  Layover.
* **Quelle:** [Open-Meteo](https://open-meteo.com) — frei, ohne Konto und
  Schlüssel, Vorhersage bis 16 Tage. Je Ort höchstens ein Abruf alle drei
  Stunden. Liegt der Aufenthalt weiter in der Zukunft, steht dort „Vorhersage
  ab …".
* Abschaltbar in den Optionen: *Wetter an den Layover-Orten anzeigen*.

Neues Attribut am Dienst-Sensor: `layover` — Liste mit `iata`, `ort`,
`land_iso`, `zeitzone`, `ankunft`, `abflug`, `stunden` und `wetter` (je Tag
`datum`, `text`, `symbol`, `max`, `min`, `regen_mm`, `regen_chance`).

Danke an den Kollegen für die Idee!

## Umläufe statt Einzelflüge

Zusammenhängende Flüge werden zu einem **Umlauf** gebündelt — dem Zeitraum, in dem
du nicht zuhause bist. Genau der zählt für Heizung und Benachrichtigungen.

* Bist du **nicht an der Basis**, läuft der Umlauf weiter (Layover, auch über Tage).
* Bist du **an der Basis**, gehört der nächste Flug nur dazu, wenn die Standzeit
  unter der Turnaround-Grenze liegt (Standard 180 Minuten). So bleibt ein
  Kurzstrecken-Tag mit mehreren Legs ein Umlauf, ein neuer Dienst am Folgetag aber
  ein eigener.
* Die Basis darf als ICAO- **oder** IATA-Code geschrieben sein: `EDDF` und `FRA`
  gelten als derselbe Flughafen. Das Profil führt meist den ICAO-Code, der Dienstplan
  oft den IATA-Code — ohne diesen Abgleich verschmolzen alle Dienste zu einem Block.
* Der Umlauf beginnt mit dem **Briefing** und endet mit der Ankunft plus
  Debriefing. Beides gilt **nur vor und nach echten Flügen** — ein Bodendienst
  oder Simulator beginnt zur angesetzten Zeit.
* Flüge **als Passagier** (Deadhead, Codes `BT` und `DH`) haben kein Briefing:
  Es zählt nur eine einstellbare Zeit vor Abflug (Standard 60 min). Nach einem
  Rückflug als Passagier entfällt das Debriefing.

Beispiel aus einem echten Dienstplan:

```
Briefing  Di 11:10
  SB_S_LR_FF  EDDF → EDDF   13:00 – 19:50   Bereitschaft
  LH510       EDDF → SAEZ   21:55 – 11:23   abgerufen
  LH511       SAEZ → EDDF   Fr 21:30 – Sa 10:32
zurück an der Basis  Sa 11:02
```

Die Bereitschaft ging in den Flug über — beides gehört zu einem Umlauf.

### Bereitschaft: zuhause oder am Flughafen

Nicht jede Bereitschaft heißt losfahren. Die Zuordnung folgt der
Lufthansa-Symbolliste:

| Art | Codes | Was passiert |
|---|---|---|
| **Reserve zuhause** | REP, RES, REII, RE12, RE13, RB_ … sowie gestrichene/ungenutzte Reserve und Standbys (RCU, RCX, RPU, RPX, SCU, SCX) | kein „Losfahren", keine Anreise, nicht „im Dienst" |
| **Standby** | SB_ …, SBA | vor Ort erst eine feste Zeit **nach** Beginn (Standard 90 min) |
| **Standby Airport** | SBAO, CD_AP | ab Beginn vor Ort, wie ein normaler Dienst |

- Wer **näher wohnt**, als die Meldezeit erlaubt (Weg zur Basis ≤ 90 min),
  wartet einen Standby zuhause ab — dann gilt er wie eine Reserve.
- Wird man gerufen, steht ein Flug im Plan und wird ganz normal geplant.
- Unbekannte Bereitschaftscodes werden **mit Anreise** geplant — lieber einmal
  umsonst als den Standby verpassen. Eigene Reserve-Codes lassen sich in den
  Optionen ergänzen.

„Losfahren" und „Voraussichtlich zuhause" beziehen sich immer auf die nächste
**Anreise**, also den nächsten Dienst, für den man wirklich hinfahren muss.
Der Sensor „Losfahren" trägt sie zusätzlich als Attribute
(`anreise_vor_ort`, `anreise_beginn`, `anreise_code`, `anreise_bereitschaft`)
— praktisch z. B. für eine Bahnabfrage.

## Installation über den Marketplace

[![In Home Assistant öffnen](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/marketplace_repository/?owner=johncgn&repository=openairlog-ha&category=integration)

1. In Home Assistant den **Marketplace** öffnen (ab 2026.11, früher HACS).
2. Nach **OpenAirLog** suchen und die Integration **herunterladen**.
3. Home Assistant **neu starten**.

Oder direkt über den Knopf oben: Er öffnet OpenAirLog gleich im Marketplace.

## Einrichtung

**Schritt 1 — Schlüssel erzeugen.** In deinem OpenAirLog-Konto unter
**Einstellungen → API** einen Schlüssel anlegen. Nötige Scopes:
`profile:read`, `flights:read`, `statistics:read`. Mehr braucht die Integration
nicht — Dokumente und Crewlisten bleiben außen vor.

**Schritt 2 — Integration hinzufügen.** Einstellungen → Geräte & Dienste →
**Integration hinzufügen** → *OpenAirLog* → Schlüssel einfügen. Er wird sofort
gegen die API geprüft.

**Schritt 3 — Konfigurieren.** Beim Eintrag auf **Konfigurieren**:

| Einstellung | Bedeutung |
|---|---|
| Briefing / Debriefing | Zählt zum Dienst, nur vor und nach echten Flügen |
| Weg zur Basis / nach Hause | Ergibt „Losfahren" und „Zurück zuhause" |
| Als Passagier (Deadhead) | So lange vor Abflug am Flughafen, wenn man nur mitfliegt (Standard 60 min). Ersetzt Briefing und Puffer; nach der Rückkehr als Passagier entfällt das Debriefing |
| Codes für Passagierflüge | Dienstcodes für Deadhead-Flüge (Standard `BT, DH`), gelten nur für Einträge mit Flugnummer |
| Persönlicher Puffer | So lange vor Briefing bzw. Dienstbeginn möchte man vor Ort sein |
| Standby-Meldezeit | So lange nach Beginn eines Standbys muss man am Flughafen sein (Standard 90 min) |
| Umlauf-Grenze | Ab welcher Standzeit an der Basis ein neuer Dienst beginnt |
| Basis-Flughafen | Leer = aus dem Profil. Mehrere Codes möglich, z. B. `FRA, EDDF` |
| Dienstcodes | Welche Kürzel *frei*, *Bereitschaft* oder *Schulung* bedeuten |
| Reserve zuhause | Zusätzliche Bereitschaftscodes ohne Anreise (ergänzt die Symbolliste) |

Nicht aufgeführte Dienstcodes gelten als **Dienst** — lieber einmal umsonst
vorheizen als den Dienst verpassen.

## Beispiel-Automation

```yaml
automation:
  - alias: "Heizung vor Heimkehr"
    triggers:
      - trigger: template
        value_template: >
          {{ 0 <= (as_timestamp(states('sensor.openairlog_voraussichtlich_zuhause'))
                   - as_timestamp(now())) / 60 <= 45 }}
    actions:
      - action: climate.set_temperature
        target: { entity_id: climate.wohnzimmer }
        data: { temperature: 21 }
```

## Mitentwickeln

Die Fachlogik — Umläufe, Dienstcodes, Zielort — hat automatische Tests, die ohne
installiertes Home Assistant laufen:

```bash
pip install pytest airportsdata
pytest tests
```

Sie laufen bei jedem Push auch auf GitHub, zusammen mit hassfest und der
HACS-Prüfung.

## Lizenz
MIT. Flughafendaten: [airportsdata](https://github.com/mborsetti/airportsdata) (MIT)
und [adsbdb.com](https://www.adsbdb.com). Wetterdaten: [Open-Meteo.com](https://open-meteo.com)
(CC BY 4.0).
