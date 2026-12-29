/* OpenAirLog-Karte - zeigt den naechsten bzw. laufenden Umlauf.
   Bewusst ohne Build-Schritt und ohne Abhaengigkeiten, damit die Karte
   direkt aus der Integration ausgeliefert werden kann. */

const WT = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];

// --- Sicheres HTML ---------------------------------------------------------
// Alle Werte in html`...` werden maskiert. Orte, Codes und Flugnummern kommen
// aus dem Dienstplan und von adsbdb.com - enthaltenes Markup darf im Dashboard
// nie ausgefuehrt werden. Unmaskiert bleibt nur, was selbst aus html`...` stammt.
class Html {
  constructor(text) { this.text = text; }
  toString() { return this.text; }
}
const ZEICHEN = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;", "`": "&#96;" };
function maskiert(v) {
  if (v instanceof Html) return v.text;
  if (Array.isArray(v)) return v.map(maskiert).join("");
  if (v === null || v === undefined || v === false) return "";
  return String(v).replace(/[&<>"'`]/g, (z) => ZEICHEN[z]);
}
function html(teile, ...werte) {
  return new Html(teile.reduce((s, teil, i) => s + maskiert(werte[i - 1]) + teil));
}

// "unknown"/"unavailable" oder Muell -> kein Datum (sonst stuerzt Intl ab)
function d(v) { if (!v) return null; const x = new Date(v); return isNaN(x) ? null : x; }
// Alle Zeiten in der Zeitzone von Home Assistant (hass.config.time_zone), nicht in der
// des anzeigenden Geräts - sonst zeigt das Handy im Ausland Ortszeit statt Heimatzeit.
let ZONE = "Europe/Berlin";
function teileZ(x) {
  const p = {};
  for (const t of new Intl.DateTimeFormat("en-US", {
    timeZone: ZONE, hourCycle: "h23", weekday: "short", year: "numeric", month: "numeric", day: "numeric",
  }).formatToParts(x)) p[t.type] = t.value;
  return { j: +p.year, m: +p.month, t: +p.day, wt: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(p.weekday) };
}
function hhmm(x) {
  return x ? x.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit", timeZone: ZONE }) : "--:--";
}
function tag(x) {
  if (!x) return "";
  const z = teileZ(x);
  return `${WT[z.wt]} ${String(z.t).padStart(2, "0")}.${String(z.m).padStart(2, "0")}.`;
}
function tagNr(x) { if (!x || isNaN(x)) return NaN; const z = teileZ(x); return Date.UTC(z.j, z.m - 1, z.t) / 86400000; }
function kalendertage(ziel) {
  // Kalendertage zaehlen, nicht 24-Stunden-Bloecke: Sonst ergaeben 59,5 h
  // "in 3 Tagen" und 57,5 h "in 2 Tagen", obwohl beides derselbe Tag ist.
  return Math.round(tagNr(new Date(ziel)) - tagNr(new Date()));
}

function restzeit(ziel) {
  if (!ziel) return "";
  const min = Math.round((ziel - new Date()) / 60000);
  if (min <= 0) return "jetzt";
  if (min < 60) return `in ${min} min`;
  const tage = kalendertage(ziel);
  if (tage <= 0) return `in ${Math.round(min / 60)} Std.`;
  if (tage === 1) return "morgen";
  if (tage === 2) return "übermorgen";
  return `in ${tage} Tagen`;
}

// Minuten seit Mitternacht UTC einer Zone - fuer den Zeitversatz zweier Zonen.
function zonenMinuten(zone, jetzt) {
  try {
    const p = new Intl.DateTimeFormat("en-US", {
      timeZone: zone, hourCycle: "h23", year: "numeric", month: "2-digit",
      day: "2-digit", hour: "2-digit", minute: "2-digit",
    }).formatToParts(jetzt);
    const g = (typ) => Number((p.find((x) => x.type === typ) || {}).value);
    return Date.UTC(g("year"), g("month") - 1, g("day"), g("hour"), g("minute")) / 60000;
  } catch (e) {
    return null;
  }
}

// Ortszeit am Ziel und Versatz zur Heimat ("−9 h"), null bei gleicher Zeit.
function ortszeit(zone, heimZone) {
  if (!zone) return null;
  const jetzt = new Date();
  const z = zonenMinuten(zone, jetzt);
  const h = zonenMinuten(heimZone || Intl.DateTimeFormat().resolvedOptions().timeZone, jetzt);
  if (z === null || h === null) return null;
  const diff = Math.round(z - h);
  if (diff === 0) return null;
  const std = Math.trunc(Math.abs(diff) / 60), min = Math.abs(diff) % 60;
  return {
    zeit: jetzt.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit", timeZone: zone }),
    versatz: `${diff < 0 ? "−" : "+"}${std}${min ? ":" + String(min).padStart(2, "0") : ""} h`,
  };
}

function landName(iso, roh) {
  if (iso) {
    try { return new Intl.DisplayNames(["de"], { type: "region" }).of(iso); } catch (e) { /* alt */ }
  }
  return roh || "";
}

// Wetter an den Layover-Orten: je Ort eine Zeile Tage mit Symbol, max/min, Regen
function wetterBlock(layover) {
  const liste = (Array.isArray(layover) ? layover : []).filter(l => (l.wetter && l.wetter.length) || l.wetter_ab);
  if (!liste.length) return "";
  const wt = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];
  const farbe = (sym) => /sunny/.test(sym) ? "#fbbf24" : /partly/.test(sym) ? "#fcd34d"
    : /lightning|hail/.test(sym) ? "#a78bfa" : /snow/.test(sym) ? "#e2e8f0"
    : /rain|pouring/.test(sym) ? "#60a5fa" : "var(--secondary-text-color)";
  const naechte = (l) => { const h = Number(l.stunden || 0); return h >= 20 ? `${Math.round(h / 24)} ${Math.round(h / 24) === 1 ? "Tag" : "Tage"}` : `${Math.round(h)} h`; };
  return liste.map((l) => {
    const kopf = html`<div class="wkopf"><ha-icon icon="mdi:weather-partly-cloudy"></ha-icon>
      <span>${l.ort || l.iata}</span><span class="wdauer">${l.iata || ""} · ${naechte(l)}</span></div>`;
    if (!l.wetter || !l.wetter.length) {
      const ab = l.wetter_ab ? new Date(l.wetter_ab + "T12:00:00") : null;
      return html`${kopf}<div class="whinweis">Vorhersage ab ${ab ? ab.getDate() + "." + (ab.getMonth() + 1) + "." : "bald"}</div>`;
    }
    const tage = l.wetter.map((t) => {
      const d = new Date(t.datum + "T12:00:00");
      const regen = t.regen_mm != null && t.regen_mm >= 0.5 ? `${String(t.regen_mm).replace(".", ",")} mm` : "";
      return html`<div class="wtag" title="${t.text || ""}">
        <div class="wwt">${wt[d.getDay()]} ${d.getDate()}.</div>
        <ha-icon icon="mdi:${t.symbol || "weather-cloudy"}" style="color:${farbe(t.symbol || "")}"></ha-icon>
        <div class="wtemp">${t.max != null ? t.max + "°" : "–"}<span>${t.min != null ? t.min + "°" : ""}</span></div>
        <div class="wregen">${regen}</div></div>`;
    });
    return html`${kopf}<div class="wtage">${tage}</div>`;
  });
}

class OpenAirLogCard extends HTMLElement {
  setConfig(config) {
    this._config = { titel: "Dienst", ...config };
    if (!this.shadowRoot) {
      this.attachShadow({ mode: "open" });
    }
  }

  static getStubConfig(hass) {
    const e = Object.keys(hass.states).find((x) =>
      x.endsWith("_naechster_dienst") || x.endsWith("_nachster_dienst"));
    return { entity: e || "sensor.openairlog_naechster_dienst" };
  }

  getCardSize() { return 4; }

  set hass(hass) {
    this._hass = hass;
    if (hass && hass.config && hass.config.time_zone) ZONE = hass.config.time_zone;
    this._render();
  }

  _finde(...teile) {
    const ids = Object.keys(this._hass.states);
    for (const teil of teile) {
      if (!teil) continue;
      const hit = ids.find((x) => x.endsWith(`_${teil}`) || x.endsWith(`.${teil}`));
      if (hit) return hit;
    }
    return undefined;
  }

  _render() {
    if (!this._hass || !this.shadowRoot) return;
    const s = this._hass.states;
    const imDienst = (s[this._finde("im_dienst")] || {}).state === "on";
    const naechster = s[this._config.entity]
      || s[this._finde("naechster_dienst")]
      || s[this._finde("nachster_dienst")];
    const ende = s[this._finde("dienstende")];
    // Waehrend des Dienstes gehoeren Beine und Zeiten zum laufenden Umlauf
    // (Dienstende-Sensor), nicht zum naechsten.
    const haupt = (imDienst && ende) ? ende : naechster;
    // Keine Daten: klare Meldung statt "Invalid Date" / NaN
    const meldung = (icon, titel, text) => {
      this.shadowRoot.innerHTML = html`<ha-card><div class="kopf"><ha-icon icon="${icon}"></ha-icon>
        <span class="titel">${titel}</span></div><div class="leer">${text}</div></ha-card>${this._css()}`.text;
    };
    if (!haupt || haupt.state === "unavailable") {
      meldung("mdi:cloud-off-outline", "OpenAirLog nicht erreichbar",
        "Der Dienstplan konnte gerade nicht geladen werden – meist ist kurz das Internet weg. "
        + "Home Assistant versucht es automatisch erneut.");
      return;
    }
    if (haupt.state === "unknown" || !haupt.state) {
      meldung("mdi:calendar-blank-outline", "Kein Dienst geplant",
        "Im Dienstplan steht im Vorschauzeitraum nichts – frei. 🌴");
      return;
    }

    const a = haupt.attributes || {};
    const offline = a.offline_seit ? d(a.offline_seit) : null;
    const offlineZeile = offline ? html`<div class="offline"><ha-icon icon="mdi:cloud-off-outline"></ha-icon>
      Offline seit ${hhmm(offline)} – angezeigt wird der letzte Stand${a.stand ? " von " + hhmm(d(a.stand)) : ""}.</div>` : "";
    const los = s[this._finde(
      "losfahren", "naechster_schritt", "zuruck_zuhause", "zurueck_zuhause")];
    const heim = s[this._finde("voraussichtlich_zuhause", "zuhause")];

    const beginn = d(a.briefing) || (!imDienst ? d(haupt.state) : null);
    const endeD = d(ende && ende.state);
    const legs = Array.isArray(a.legs) ? a.legs : [];
    const mehrtaegig = a.mehrtaegig;

    const kopf = imDienst ? "Im Dienst" : (legs.length > 1 ? "Nächster Umlauf" : "Nächster Dienst");
    // Ziel im Klartext mit Ortszeit: "Vancouver · YVR · Kanada | 16:47 −9 h"
    const heimZone = this._hass.config && this._hass.config.time_zone;
    const oz = ortszeit(a.ziel_zeitzone, heimZone);
    const land = landName(a.ziel_land_iso, a.ziel_land);
    const ziel = a.ziel_ort ? html`
        <div class="ziel">
          <div class="zl">
            <div class="stadt">${a.ziel_ort}</div>
            <div class="zinfo">${[a.ziel_iata, land].filter(Boolean).join(" · ")}</div>
          </div>
          ${oz ? html`<div class="zr"><div class="uhr">${oz.zeit}</div>
                  <div class="zinfo">Ortszeit · ${oz.versatz}</div></div>` : ""}
        </div>` : "";

    // Zeitmarken vor dem Dienst. Was zaehlt, haengt von der Art ab:
    //   Flug      -> Briefing und Abflug
    //   Simulator -> Briefing (Vor- und Nachbereitung sind laenger)
    //   Boden     -> nur, wann man da sein muss (kein Briefing)
    const art = a.art || (legs.length && legs[0].flug ? "flug" : "boden");
    const puffer = Number(a.puffer_minuten || 0);
    const vorOrt = d(a.vor_ort);
    const briefing = d(a.briefing) || beginn;
    const abflug = d(a.abflug);
    const marken = [];
    if (puffer > 0 && vorOrt) marken.push(html`Vor Ort <b>${hhmm(vorOrt)}</b>`);
    if (a.passagier) {
      marken.push(html`Am Flughafen <b>${hhmm(vorOrt || briefing)}</b>`);
      if (abflug) marken.push(html`Abflug <b>${hhmm(abflug)}</b>`);
    } else if (art === "boden") {
      marken.push(html`Beginn <b>${hhmm(briefing)}</b>`);
    } else {
      marken.push(html`Briefing <b>${hhmm(briefing)}</b>`);
      if (art === "flug" && abflug) marken.push(html`Abflug <b>${hhmm(abflug)}</b>`);
    }

    // Der Losfahren-Sensor wechselt seine Bedeutung: vor dem Dienst enthaelt er
    // die Anfahrt, waehrenddessen die Heimkehr. Das Attribut "richtung" sagt,
    // was gerade drinsteht - sonst stuende im Fuss "losfahren 19:00".
    const richtung = los && los.attributes ? los.attributes.richtung : null;
    const losD = richtung === "anfahrt" ? d(los.state) : null;
    const bezug = losD || beginn;
    const minBis = bezug ? (bezug - new Date()) / 60000 : null;
    let stufe = "";
    if (imDienst) stufe = "gruen";
    else if (minBis !== null && minBis <= 0) stufe = "rot";
    else if (minBis !== null && minBis <= 60) stufe = "rot";
    else if (minBis !== null && minBis <= 180) stufe = "gelb";
    const badge = imDienst ? "läuft"
      : (minBis !== null && minBis <= 0 ? "jetzt los!" : restzeit(beginn));

    // --- Abschnitte als Zeitstrahl ---
    let strecke = "";
    if (legs.length) {
      strecke = legs.map((l) => {
        const ab = d(l.ab), an = d(l.an);
        const nacht = ab && an && tagNr(ab) !== tagNr(an);
        return html`
          <div class="leg">
            <div class="lz">${hhmm(ab)}</div>
            <div class="lp ort">${l.von || "?"}</div>
            <div class="ll"><span class="lf">${l.flug || ""}${l.passagier ? " · Passagier" : ""}</span></div>
            <div class="lp ort">${l.nach || "?"}</div>
            <div class="lz">${hhmm(an)}${nacht ? html`<sup>+1</sup>` : ""}</div>
          </div>`;
      });
    }

    const fuss = [];
    if (losD && los.state !== haupt.state) {
      const kl = stufe === "rot" ? "rot" : (stufe === "gelb" ? "gelb" : "");
      fuss.push(html`<div class="fz"><ha-icon icon="mdi:train-car"></ha-icon>
        <span>Losfahren <b class="${kl}">${restzeit(losD)}</b> um ${hhmm(losD)}</span></div>`);
    }
    if (a.bereitschaft === "zuhause" && !imDienst) {
      fuss.push(html`<div class="fz"><ha-icon icon="mdi:home-account"></ha-icon>
        <span>${a.dienstcode || "Reserve"}: <b>Bereitschaft zuhause</b> – kein Losfahren</span></div>`);
    }
    if (heim && d(heim.state)) {
      const h = d(heim.state);
      fuss.push(html`<div class="fz"><ha-icon icon="mdi:home-clock-outline"></ha-icon>
        <span>Du bist <b>${tag(h)} um ${hhmm(h)}</b> zurück</span></div>`);
    }

    const wetter = wetterBlock(a.layover);
    const lage = imDienst ? "dienst" : (stufe === "rot" || stufe === "gelb" ? "bald" : "");
    this.shadowRoot.innerHTML = html`
      <ha-card class="${lage}">
        <div class="kopf">
          <ha-icon icon="${imDienst ? "mdi:airplane-takeoff"
            : (art === "simulator" ? "mdi:monitor-dashboard"
            : (art === "boden" ? "mdi:school-outline" : "mdi:airplane-clock"))}"></ha-icon>
          <span class="titel">${kopf}</span>
          <span class="badge ${stufe}">${badge}</span>
        </div>

        ${offlineZeile}
        ${ziel}
        <div class="zeit">
          <span class="gross">${tag(beginn)} ${hhmm(beginn)}</span>
          <span class="bis">– ${mehrtaegig ? tag(endeD) + " " : ""}${hhmm(endeD)}</span>
        </div>

        <div class="marken">
          ${marken.map((m, i) => (i ? html` · ${m}` : m))}
          ${puffer > 0 ? html`<span class="puffer">inkl. ${puffer} min Puffer</span>` : ""}
        </div>

        <div class="unter">
          ${a.dienstcode ? html`<span class="chip k-${a.kategorie || "dienst"}">${a.dienstcode}</span>` : ""}
          ${a.flugnummern ? html`<span class="chip akzent">${a.flugnummern}</span>` : ""}
          ${a.passagier ? html`<span class="chip">Anreise als Passagier</span>` : ""}
          ${legs.length > 1 ? html`<span class="chip">${legs.length} Abschnitte</span>` : ""}
          ${!legs.length && a.stationen ? html`<span class="chip">${a.stationen}</span>` : ""}
        </div>

        ${strecke ? html`<div class="strecke">${strecke}</div>` : ""}
        ${wetter ? html`<div class="wetter">${wetter}</div>` : ""}
        ${fuss.length ? html`<div class="fuss">${fuss}</div>` : ""}
      </ha-card>
      ${this._css()}`.text;
  }

  _css() {
    return html`<style>
      ha-card { padding: 16px 18px 14px; overflow: hidden;
                transition: background .6s ease; }
      ha-card.dienst { background: linear-gradient(145deg,
                color-mix(in srgb, var(--primary-color) 24%, transparent) 0%,
                color-mix(in srgb, var(--primary-color) 5%, transparent) 70%),
                var(--ha-card-background, var(--card-background-color)); }
      ha-card.bald { background: linear-gradient(145deg,
                rgba(251,146,60,.22) 0%, rgba(251,146,60,.05) 70%),
                var(--ha-card-background, var(--card-background-color)); }
      .ziel { display:flex; align-items:flex-end; justify-content:space-between;
              gap:12px; margin: 2px 0 10px; }
      .stadt { font-size:30px; font-weight:300; line-height:1.1; letter-spacing:-.3px; }
      .uhr { font-size:22px; font-weight:300; line-height:1.1; text-align:right;
             font-variant-numeric: tabular-nums; }
      .zr .zinfo { text-align:right; }
      .zinfo { font-size:11px; text-transform:uppercase; letter-spacing:.6px;
               color: var(--secondary-text-color); margin-top:3px; }
      .kopf { display:flex; align-items:center; gap:8px; margin-bottom:10px; }
      .kopf ha-icon { color: var(--primary-color); --mdc-icon-size: 20px; }
      .titel { font-weight:600; font-size:14px; opacity:.85; letter-spacing:.2px; }
      .badge { margin-left:auto; font-size:12px; padding:3px 10px; border-radius:12px;
               background: var(--secondary-background-color); color: var(--secondary-text-color); }
      .badge.gruen { background: var(--success-color, #22c55e); color:#fff; }
      .badge.gelb  { background: var(--warning-color, #ffc107); color:#000; }
      .badge.rot   { background: var(--error-color, #f44336); color:#fff; }
      .chip.akzent { background: color-mix(in srgb, var(--primary-color) 18%, transparent);
                     color: var(--primary-color); }
      .chip.k-standby  { background: color-mix(in srgb, var(--warning-color, #ffc107) 20%, transparent);
                         color: var(--warning-color, #ffc107); }
      .chip.k-schulung { background: var(--secondary-background-color); }
      .chip.k-dienst   { background: color-mix(in srgb, var(--primary-color) 14%, transparent);
                         color: var(--primary-color); }
      .ort { color: var(--primary-color); }
      .fuss .rot  { color: var(--error-color, #f44336) !important; font-weight:700; }
      .fuss .gelb { color: var(--warning-color, #ffc107) !important; font-weight:700; }
      .zeit { display:flex; align-items:baseline; gap:8px; }
      .gross { font-size:20px; font-weight:500; }
      .bis { color: var(--secondary-text-color); }
      .marken { margin-top:6px; font-size:13px; color: var(--secondary-text-color); }
      .marken b { color: var(--primary-text-color); font-weight:600; }
      .puffer { margin-left:8px; font-size:11px; opacity:.65; white-space:nowrap; }
      .unter { display:flex; flex-wrap:wrap; gap:6px; margin-top:8px; }
      .chip { font-size:12px; padding:3px 9px; border-radius:10px;
              background: var(--secondary-background-color); color: var(--secondary-text-color); }
      .strecke { margin-top:12px; border-top:1px solid var(--divider-color); padding-top:10px; }
      .leg { display:grid; grid-template-columns:48px 52px 1fr 52px 56px;
             align-items:center; gap:4px; padding:3px 0; font-size:13px; }
      .lz { color: var(--secondary-text-color); font-variant-numeric: tabular-nums; }
      .lp { font-weight:600; }
      .ll { position:relative; text-align:center; color: var(--secondary-text-color); font-size:11px; }
      .ll::before { content:""; position:absolute; left:0; right:0; top:50%;
                    border-top:1px dashed var(--divider-color); z-index:0; }
      .lf { position:relative; z-index:1; background: var(--ha-card-background, var(--card-background-color));
            padding:0 6px; }
      .leer { font-size:13px; color: var(--secondary-text-color); line-height:1.45; }
      .offline { display:flex; align-items:center; gap:6px; font-size:12px; margin:-4px 0 10px;
                 color: var(--warning-color, #ffc107); }
      .offline ha-icon { --mdc-icon-size:16px; }
      .wetter { margin-top:12px; border-top:1px solid var(--divider-color); padding-top:10px; }
      .wkopf { display:flex; align-items:center; gap:6px; font-size:13px; font-weight:600; margin:2px 0 6px; }
      .wkopf ha-icon { --mdc-icon-size:16px; color: var(--secondary-text-color); }
      .wdauer { margin-left:auto; font-size:11px; font-weight:400; color: var(--secondary-text-color);
                text-transform:uppercase; letter-spacing:.5px; }
      .wtage { display:grid; grid-template-columns:repeat(auto-fill, minmax(52px, 1fr)); gap:6px; margin-bottom:8px; }
      .wtag { text-align:center; padding:6px 2px; border-radius:10px; background: var(--secondary-background-color); }
      .wtag ha-icon { --mdc-icon-size:22px; display:block; margin:3px auto; }
      .wwt { font-size:11px; color: var(--secondary-text-color); }
      .wtemp { font-size:13px; font-weight:500; }
      .wtemp span { margin-left:3px; font-weight:400; color: var(--secondary-text-color); }
      .wregen { font-size:10px; color:#60a5fa; min-height:12px; }
      .whinweis { font-size:12px; color: var(--secondary-text-color); margin-bottom:8px; }
      .fuss { margin-top:12px; padding-top:10px; font-size:13px;
              border-top:1px solid var(--divider-color); color: var(--secondary-text-color); }
      .fz { display:flex; align-items:center; gap:8px; padding:2px 0; }
      .fz ha-icon { --mdc-icon-size: 18px; color: var(--secondary-text-color); }
      .fz b { color: var(--primary-text-color); font-weight:600; }
      .leer { color: var(--secondary-text-color); }
      sup { font-size:9px; }
    </style>`;
  }
}

// Doppeltes Registrieren abfangen: Wird die Datei zweimal geladen (Ressource
// und Rueckfallweg), wuerde customElements.define sonst werfen - und die Karte
// bliebe als "Konfigurationsfehler" stehen.
if (!customElements.get("openairlog-card")) {
  customElements.define("openairlog-card", OpenAirLogCard);
}

window.customCards = window.customCards || [];
if (!window.customCards.some((k) => k.type === "openairlog-card")) {
  window.customCards.push({
    type: "openairlog-card",
    name: "OpenAirLog Dienst",
    description: "Zeigt den nächsten oder laufenden Umlauf mit allen Abschnitten.",
    preview: true,
  });
}
