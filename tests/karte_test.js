// Rendert die Lovelace-Karte mit allen Sonderfaellen der Sensoren.
// Hintergrund: v0.7.2 stuerzte mit "Konfigurationsfehler" ab, sobald es keine
// Losfahrzeit gab (Bereitschaft zuhause) - die Python-Tests sahen das nicht.
// Aufruf: node tests/karte_test.js   (laeuft auch in der GitHub-Pruefung)
"use strict";
const path = require("path");

class HTMLElement {
  attachShadow() {
    this.shadowRoot = { innerHTML: "", querySelector: () => null, querySelectorAll: () => [], addEventListener() {} };
    return this.shadowRoot;
  }
  addEventListener() {}
  dispatchEvent() {}
}
let Karte;
Object.assign(global, {
  HTMLElement, window: global, CustomEvent: class {},
  document: { createElement: () => ({}) },
  customElements: { define: (_n, k) => { Karte = k; }, get: () => undefined },
});
require(path.join(__dirname, "..", "custom_components", "openairlog", "www", "openairlog-card.js"));

const P = "sensor.openairlog_test_";
const iso = (h) => new Date(Date.now() + h * 3600e3).toISOString();
const dienst = (h, extra = {}) => ({
  state: iso(h), attributes: {
    dienstcode: null, kategorie: "dienst", von: "FRA", nach: "FRA", art: "flug",
    briefing: iso(h), vor_ort: iso(h - 0.5), abflug: iso(h + 1), ankunft: iso(h + 30),
    puffer_minuten: 30, briefing_minuten: 60, mehrtaegig: true, flugnummern: "LH400, LH401",
    ziel_ort: "New York", layover: [],
    legs: [{ flug: "LH400", von: "FRA", nach: "JFK", ab: iso(h + 1), an: iso(h + 9) },
           { flug: "LH401", von: "JFK", nach: "FRA", ab: iso(h + 22), an: iso(h + 30) }],
    ...extra,
  },
});
const zustand = (s) => ({ state: s, attributes: {} });

const faelle = {
  "normaler Flug": {
    [P + "nachster_dienst"]: dienst(20), [P + "dienstende"]: dienst(20),
    [P + "losfahren"]: { state: iso(18), attributes: { richtung: "anfahrt" } },
    [P + "voraussichtlich_zuhause"]: zustand(iso(52)), ["binary_sensor.openairlog_test_im_dienst"]: zustand("off"),
  },
  "Bereitschaft zuhause, kein Losfahren": {
    [P + "nachster_dienst"]: dienst(30, { dienstcode: "REP", kategorie: "standby", art: "boden", bereitschaft: "zuhause",
      vor_ort: null, flugnummern: "", ziel_ort: null, legs: [{ flug: "REP", von: "FRA", nach: "FRA", ab: iso(30), an: iso(48) }] }),
    [P + "losfahren"]: { state: "unknown", attributes: { richtung: "anfahrt", anreise_vor_ort: null } },
    [P + "voraussichtlich_zuhause"]: zustand("unknown"), ["binary_sensor.openairlog_test_im_dienst"]: zustand("off"),
  },
  "Standby am Flughafen": {
    [P + "nachster_dienst"]: dienst(5, { dienstcode: "SB_S_LR_FF", kategorie: "standby", art: "boden", bereitschaft: "flughafen",
      vor_ort: iso(6.5), flugnummern: "", legs: [{ flug: "SB_S_LR_FF", von: "FRA", nach: "FRA", ab: iso(5), an: iso(17) }] }),
    [P + "losfahren"]: { state: iso(4.5), attributes: { richtung: "anfahrt" } },
    [P + "voraussichtlich_zuhause"]: zustand(iso(19)), ["binary_sensor.openairlog_test_im_dienst"]: zustand("off"),
  },
  "Anreise als Passagier": {
    [P + "nachster_dienst"]: dienst(20, { dienstcode: "BT", passagier: true, briefing: iso(20), vor_ort: iso(20), puffer_minuten: 0,
      flugnummern: "OS222, OS215", legs: [
        { flug: "OS222", von: "FRA", nach: "VIE", ab: iso(21), an: iso(22.5), passagier: true },
        { flug: "SIM", von: "VIE", nach: "VIE", ab: iso(25), an: iso(29), passagier: false },
        { flug: "OS215", von: "VIE", nach: "FRA", ab: iso(50), an: iso(51.5), passagier: true }] }),
    [P + "losfahren"]: { state: iso(18), attributes: { richtung: "anfahrt" } },
    [P + "voraussichtlich_zuhause"]: zustand(iso(53)), ["binary_sensor.openairlog_test_im_dienst"]: zustand("off"),
  },
  "im Dienst": {
    [P + "nachster_dienst"]: dienst(200), [P + "dienstende"]: dienst(-3),
    [P + "losfahren"]: { state: iso(29), attributes: { richtung: "heimweg" } },
    [P + "voraussichtlich_zuhause"]: zustand(iso(29)), ["binary_sensor.openairlog_test_im_dienst"]: zustand("on"),
  },
  "kein Dienst geplant": {
    [P + "nachster_dienst"]: zustand("unknown"), [P + "losfahren"]: zustand("unknown"),
    [P + "voraussichtlich_zuhause"]: zustand("unknown"), ["binary_sensor.openairlog_test_im_dienst"]: zustand("off"),
  },
  "alles nicht verfuegbar": {
    [P + "nachster_dienst"]: zustand("unavailable"), [P + "losfahren"]: zustand("unavailable"),
    [P + "voraussichtlich_zuhause"]: zustand("unavailable"), ["binary_sensor.openairlog_test_im_dienst"]: zustand("unavailable"),
  },
  "Sensoren fehlen ganz": {},
  "offline mit altem Stand": {
    [P + "nachster_dienst"]: dienst(20, { offline_seit: iso(-1), stand: iso(-1.5) }),
    [P + "losfahren"]: { state: iso(18), attributes: { richtung: "anfahrt" } },
    [P + "voraussichtlich_zuhause"]: zustand("unavailable"),
  },
  "Datum ist Muell": {
    [P + "nachster_dienst"]: dienst(20, { briefing: "kaputt", vor_ort: "", abflug: null }),
    [P + "losfahren"]: { state: "keine Zeit", attributes: { richtung: "anfahrt" } },
    [P + "voraussichtlich_zuhause"]: zustand("none"),
  },
};

let fehler = 0;

// --- Fremde Werte duerfen nie als Markup in der Karte landen ---------------
// Jedes Textfeld der Sensoren bekommt Schadcode; danach darf die Karte genau
// dieselben Tags enthalten wie mit harmlosem Text an denselben Stellen.
const LEER = new Set(["wetter_ab", "datum", "ab", "an", "briefing", "vor_ort", "abflug", "ankunft", "stand", "offline_seit"]);
const verseucht = (v, gift, feld) => Array.isArray(v) ? v.map((x) => verseucht(x, gift, feld))
  : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, verseucht(x, gift, k)]))
  : typeof v === "string" && !LEER.has(feld) ? gift : v;
const zeichne = (attribute, extra = {}) => {
  const k = new Karte();
  k.setConfig({});
  k.hass = { config: { time_zone: "Europe/Berlin" }, language: "de", states: {
    [P + "nachster_dienst"]: { state: iso(20), attributes: { ...attribute, ...extra } },
    [P + "losfahren"]: { state: iso(18), attributes: { richtung: "anfahrt" } },
    [P + "voraussichtlich_zuhause"]: zustand(iso(52)) } };
  return k.shadowRoot.innerHTML;
};
const voll = {
  ...dienst(20).attributes, dienstcode: "X", ziel_iata: "JFK", ziel_land: "USA", stationen: "FRA - JFK",
  layover: [
    { ort: "New York", iata: "JFK", stunden: 30, wetter: [{ datum: "2027-01-06", symbol: "weather-sunny", text: "klar", max: "5", min: "1", regen_mm: 2 }] },
    { ort: "Boston", iata: "BOS", stunden: 20, wetter_ab: "2027-01-06" }],
};
const tags = (h) => (h.replace(/<style[\s\S]*?<\/style>/g, "").match(/<\/?[a-z][^\s>]*/gi) || []).join(" ");
for (const [name, extra] of [["mit Abschnitten", {}], ["ohne Abschnitte", { legs: [] }], ["Reserve", { bereitschaft: "zuhause" }]]) {
  for (const gift of ['<img src=x onerror=alert(1)>', '"><script>alert(1)</script>', "' onmouseover='alert(1)", '" onmouseover="alert(1)', "`${alert(1)}`"]) {
    const h = zeichne(verseucht(voll, gift), extra);
    const roh = h.includes(gift);
    if (roh || tags(h) !== tags(zeichne(verseucht(voll, "harmlos"), extra))) {
      fehler++;
      console.log(`FEHLER Schadcode ${name}: ${gift} landet unmaskiert in der Karte`);
    } else console.log(`ok    Schadcode ${name}: ${gift}`);
  }
}
if (!zeichne(voll, { ziel_ort: "A & B" }).includes("A &amp; B")) { fehler++; console.log("FEHLER & nicht maskiert"); }

for (const [name, states] of Object.entries(faelle)) {
  for (const zone of ["Europe/Berlin", "America/New_York"]) {
    try {
      const k = new Karte();
      k.setConfig({});
      k.hass = { states, config: { time_zone: zone }, language: "de" };
      const html = k.shadowRoot ? k.shadowRoot.innerHTML : "";
      if (!html) throw new Error("nichts gerendert");
      for (const kaputt of ["Invalid Date", "NaN", "undefined", "null"]) {
        const text = html.replace(/<style[\s\S]*?<\/style>/g, "").replace(/<[^>]+>/g, " ");
        if (text.includes(kaputt)) throw new Error(`"${kaputt}" im Text`);
      }
      if (name === "Anreise als Passagier") {
        if (html.includes("Briefing <b>")) throw new Error("Briefing trotz Passagierflug");
        if (!html.includes("Am Flughafen <b>")) throw new Error("Zeit am Flughafen fehlt");
        if (html.split(" · Passagier").length !== 3) throw new Error("Passagier-Kennung an falschen Abschnitten");
      }
      console.log(`ok    ${name} (${zone})`);
    } catch (e) {
      fehler++;
      console.log(`FEHLER ${name} (${zone}): ${e.message}`);
    }
  }
}
if (fehler) { console.log(`${fehler} Fall/Faelle kaputt`); process.exit(1); }
console.log("Karte ok in allen Faellen");
