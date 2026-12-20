/*
  editor.js = the IN-APP CAFE EDITOR.
  Lets you add, edit and delete cafes from inside Jarvis, without touching code.

  How it works, in plain terms:
    1. FIND     You type a cafe name (or paste a Google Maps link).
                FREE by default: OpenStreetMap finds it (opening hours when listed there).
                With a Google key in ⚙ Settings: Google Places finds it instead (more reliable hours).
    2. CONFIRM  The map flies there with a draggable pin. Nudge it if needed.
    3. DETAILS  Name and location are all you need. Rating, tags, notes and photo are optional.
    4. SAVE     Jarvis rewrites cafes.js on your GitHub (and uploads the photo, if any).
                GitHub Pages republishes the site about a minute later.

  The keys (GitHub required, Google optional) are stored ONLY on each device, in the browser's
  own storage. They are never written into your public files.
*/

// =====================================================================
// 1. CONFIG
// =====================================================================
const EDITOR_CONFIG = {
  githubOwner: "brynerlee-industries",   // your GitHub username / organisation
  githubRepo: "jarvis-cafes",            // the repository name
  branch: "main",
  cafesPath: "cafes.js",
  photoFolder: "photos",
  photoMaxSize: 1200,                    // longest side of an uploaded photo, in pixels
  photoQuality: 0.8,                     // JPEG quality (0 to 1). 0.8 = good quality, small file
};

// Singapore's bounding box: Google search results are limited to inside this rectangle
const SINGAPORE = { low: { latitude: 1.15, longitude: 103.59 }, high: { latitude: 1.48, longitude: 104.10 } };

// The fields a cafe can have, in the order they're written to cafes.js
const CAFE_FIELDS = ["id", "name", "lat", "lng", "region", "rating", "notes", "tags", "hours", "photo", "placeId", "address"];

// =====================================================================
// 2. KEYS, stored on THIS device only (localStorage = the browser's own small notebook)
// =====================================================================
const KEYS = {
  get github() { return readStore("jarvis.githubToken"); },
  get google() { return readStore("jarvis.googleKey"); },
};

function readStore(name) {
  try { return localStorage.getItem(name) || ""; } catch { return ""; }
}
function writeStore(name, value) {
  try {
    if (value) localStorage.setItem(name, value);
    else localStorage.removeItem(name);
  } catch { /* storage unavailable (e.g. private browsing): keys won't be remembered */ }
}

// =====================================================================
// 3. GITHUB: read and write files in your repository
// =====================================================================
// GitHub stores file contents as "base64" (text-safe encoding). These two helpers convert,
// and handle characters like "–" or "é" correctly.
function utf8ToBase64(text) {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  bytes.forEach((b) => (binary += String.fromCharCode(b)));
  return btoa(binary);
}
function base64ToUtf8(b64) {
  const binary = atob(b64.replace(/\s/g, ""));
  return new TextDecoder().decode(Uint8Array.from(binary, (c) => c.charCodeAt(0)));
}

async function github(path, { method = "GET", body } = {}) {
  const { githubOwner, githubRepo, branch } = EDITOR_CONFIG;
  let url = `https://api.github.com/repos/${githubOwner}/${githubRepo}/contents/${path}`;
  if (method === "GET") url += `?ref=${branch}&t=${Date.now()}`;   // &t= stops the browser re-using an old copy

  const res = await fetch(url, {
    method,
    cache: "no-store",
    headers: {
      Authorization: `Bearer ${KEYS.github}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) {
    const info = await res.json().catch(() => ({}));
    if (res.status === 401) throw new Error("GitHub rejected the key. Check it in ⚙ Settings.");
    if (res.status === 403 || res.status === 404)
      throw new Error(`GitHub said "${info.message || res.status}". Check the key has Contents: Read and write on ${githubRepo}.`);
    throw new Error(`GitHub error ${res.status}: ${info.message || res.statusText}`);
  }
  return res.status === 204 ? null : res.json();
}

async function githubReadText(path) {
  const file = await github(path);
  return { text: base64ToUtf8(file.content), sha: file.sha };
}

async function githubWrite(path, base64Content, message, sha) {
  const body = { message, content: base64Content, branch: EDITOR_CONFIG.branch };
  if (sha) body.sha = sha;   // "sha" = the version we're replacing. New files don't have one.
  return github(path, { method: "PUT", body });
}

async function githubDelete(path, message) {
  const file = await github(path);
  return github(path, { method: "DELETE", body: { message, sha: file.sha, branch: EDITOR_CONFIG.branch } });
}

// Read cafes.js from GitHub and turn it back into a list of cafes.
// "new Function(...)" runs the file's code (your own file) and hands back its CAFES list.
async function loadCafesFromGitHub() {
  const { text, sha } = await githubReadText(EDITOR_CONFIG.cafesPath);
  const list = new Function(text + "\n;return CAFES;")();
  return { list, sha };
}

// =====================================================================
// 4. WRITING cafes.js
// =====================================================================
// Turn the list of cafes back into a tidy, hand-editable cafes.js file.
function serializeCafes(list) {
  const header = `/*
  cafes.js = YOUR DATA.
  Jarvis's in-app editor (the + button) now writes this file for you.
  You can still edit it by hand. Comments you add INSIDE the list will be lost
  the next time the app saves, so keep notes in the "notes" field instead.

  Each { ... } block is one cafe. Fields:
    id       unique code the app uses to tell cafes apart (don't change)
    name     cafe name
    lat/lng  position (latitude, longitude)
    rating   1 to 5
    notes    your notes
    tags     e.g. ["wifi", "quiet"]
    region   only if you overrode the automatic region: "north-east", "north", "west",
             "east", "central", "south" or "cbd"
    hours    e.g. { daily: "08:00-18:00", sun: "closed" }
    photo    e.g. "photos/rogue-cafe.jpg"
    placeId  Google's code for the cafe (used to refresh hours)
    address  street address from Google
*/

const CAFES = [
`;
  const rows = list.map((cafe) => {
    const lines = [];
    const keys = [...CAFE_FIELDS, ...Object.keys(cafe).filter((k) => !CAFE_FIELDS.includes(k))];
    keys.forEach((key) => {
      if (key.startsWith("_") || ["distance", "markerEl", "marker"].includes(key)) return;   // runtime-only
      if (cafe[key] === undefined) return;
      lines.push(`    ${key}: ${formatValue(cafe[key])},`);
    });
    return "  {\n" + lines.join("\n") + "\n  },";
  });
  return header + rows.join("\n") + "\n];\n";
}

function formatValue(value) {
  if (Array.isArray(value)) return "[" + value.map((v) => JSON.stringify(v)).join(", ") + "]";
  if (value && typeof value === "object") {
    const parts = Object.entries(value).map(([k, v]) => `${k}: ${JSON.stringify(v)}`);
    return parts.length ? "{ " + parts.join(", ") + " }" : "{}";
  }
  return JSON.stringify(value);
}

// =====================================================================
// 5. GOOGLE PLACES: search + opening hours
// =====================================================================
async function googleSearch(query, nearPoint) {
  const body = { textQuery: query, pageSize: 6, languageCode: "en", regionCode: "SG" };
  if (nearPoint) {
    // From a Google Maps link: search near the link's exact spot
    body.locationBias = { circle: { center: { latitude: nearPoint.lat, longitude: nearPoint.lng }, radius: 300 } };
  } else {
    body.locationRestriction = { rectangle: SINGAPORE };   // only results inside Singapore
  }

  const res = await fetch("https://places.googleapis.com/v1/places:searchText", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": KEYS.google,
      // Only ask for the fields we need (Google charges by which fields you request)
      "X-Goog-FieldMask": "places.id,places.displayName,places.formattedAddress,places.location,places.regularOpeningHours",
    },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = data.error?.message || res.statusText;
    throw new Error(`Google said: ${msg}`);
  }
  return (data.places || []).map((p) => ({
    placeId: p.id,
    name: p.displayName?.text || "Unnamed",
    address: p.formattedAddress || "",
    lat: p.location.latitude,
    lng: p.location.longitude,
    hours: googleHoursToJarvis(p.regularOpeningHours),
  }));
}

// Google gives hours as "periods": [{ open: {day, hour, minute}, close: {day, hour, minute} }, ...]
// with day 0 = Sunday. Convert to Jarvis's format: { daily: "08:00-18:00", sun: "closed" }.
function googleHoursToJarvis(opening) {
  if (!opening || !opening.periods || opening.periods.length === 0) return {};
  const pad = (n) => String(n).padStart(2, "0");
  const time = (t) => `${pad(t.hour ?? 0)}:${pad(t.minute ?? 0)}`;
  const perDay = { sun: [], mon: [], tue: [], wed: [], thu: [], fri: [], sat: [] };

  opening.periods.forEach((p) => {
    const day = DAY_KEYS[p.open.day];
    // No "close" = open 24 hours
    const range = p.close ? `${time(p.open)}-${time(p.close)}` : "00:00-24:00";
    perDay[day].push(range);
  });

  const values = {};
  Object.keys(perDay).forEach((day) => {
    values[day] = perDay[day].length ? perDay[day].join(", ") : "closed";
  });
  return compressHours(values);
}

// { mon: "08:00-18:00", tue: "08:00-18:00", ..., sun: "closed" }
//   → { daily: "08:00-18:00", sun: "closed" }
// The most common value becomes "daily"; only the days that differ are listed.
function compressHours(values) {
  const counts = {};
  Object.values(values).forEach((v) => (counts[v] = (counts[v] || 0) + 1));
  const daily = Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0];
  const result = { daily };
  ["mon", "tue", "wed", "thu", "fri", "sat", "sun"].forEach((day) => {
    if (values[day] !== daily) result[day] = values[day];
  });
  return result;
}

// The reverse: { daily, sun } → a value for every day (or "" if unknown)
function expandHours(hours) {
  const out = {};
  ["mon", "tue", "wed", "thu", "fri", "sat", "sun"].forEach((day) => {
    out[day] = day in (hours || {}) ? hours[day] : (hours || {}).daily ?? "";
  });
  return out;
}

// Read a Google Maps link. Returns { name, lat, lng }, or { shortLink: true }, or null.
function parseGoogleMapsLink(text) {
  const t = text.trim();
  if (/^https?:\/\/(maps\.app\.goo\.gl|goo\.gl\/maps)/i.test(t)) return { shortLink: true };
  if (!/^https?:\/\/(www\.)?google\.[a-z.]+\/maps/i.test(t)) return null;

  let name = null, lat = null, lng = null;
  const place = t.match(/\/maps\/place\/([^/@?]+)/);
  if (place) name = decodeURIComponent(place[1].replace(/\+/g, " "));

  // "!3d1.2864!4d103.8483" is the cafe's exact pin; "@1.28,103.84" is just where the map was looking
  const pin = t.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/);
  const view = t.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
  const q = t.match(/[?&]q=(-?\d+\.\d+),\s*(-?\d+\.\d+)/);
  const coords = pin || q || view;
  if (coords) { lat = parseFloat(coords[1]); lng = parseFloat(coords[2]); }

  if (!name) {
    const query = t.match(/[?&](?:q|query)=([^&]+)/);
    if (query && !q) name = decodeURIComponent(query[1].replace(/\+/g, " "));
  }
  return { name, lat, lng };
}

// =====================================================================
// 5b. OPENSTREETMAP: free search + opening hours (used when there's no Google key)
// =====================================================================
// Nominatim is OpenStreetMap's free search service. No key, no account.
// Its rules: keep it light (no more than about one search per second). Searching one cafe
// at a time, when you press SEARCH, is well within that.
const OSM_SEARCH = "https://nominatim.openstreetmap.org";

async function osmSearch(query, nearPoint) {
  const params = new URLSearchParams({
    q: query, format: "jsonv2", extratags: "1", limit: "6", countrycodes: "sg", "accept-language": "en",
  });
  if (nearPoint) {
    // Only look in a small box (about 450 m each way) around the given point
    const d = 0.004;
    params.set("viewbox", `${nearPoint.lng - d},${nearPoint.lat + d},${nearPoint.lng + d},${nearPoint.lat - d}`);
    params.set("bounded", "1");
  }
  const res = await fetch(`${OSM_SEARCH}/search?${params}`);
  if (res.status === 429) throw new Error("OpenStreetMap says too many searches. Wait a few seconds and try again.");
  if (!res.ok) throw new Error(`OpenStreetMap search failed (error ${res.status}). Try again in a moment.`);
  return (await res.json()).map(osmToPlace);
}

// Look up ONE place again by its OpenStreetMap code (used by "Refresh hours")
async function osmLookup(placeId) {
  const [type, id] = placeId.replace("osm:", "").split("/");
  const letter = { node: "N", way: "W", relation: "R" }[type];
  const res = await fetch(`${OSM_SEARCH}/lookup?osm_ids=${letter}${id}&format=jsonv2&extratags=1&accept-language=en`);
  if (!res.ok) throw new Error(`OpenStreetMap lookup failed (error ${res.status}).`);
  const data = await res.json();
  return data.length ? osmToPlace(data[0]) : null;
}

// Reshape an OpenStreetMap result into the same shape as a Google one
function osmToPlace(r) {
  const tags = r.extratags || {};
  return {
    placeId: `osm:${r.osm_type}/${r.osm_id}`,
    name: r.name || r.display_name.split(",")[0],
    address: shortAddress(r.display_name),
    lat: Number(r.lat),
    lng: Number(r.lon),
    hours: osmHoursToJarvis(tags.opening_hours) || {},
    rawHours: tags.opening_hours || "",   // the original text, shown if we couldn't convert it
  };
}

// "Nylon Coffee Roasters, 4, Everton Park, Bukit Merah, Singapore, 080004, Singapore"
//   → "4, Everton Park, Bukit Merah, 080004"
function shortAddress(displayName) {
  const parts = displayName.split(",").map((s) => s.trim());
  return parts.slice(1).filter((p) => p !== "Singapore").slice(0, 4).join(", ");
}

// OpenStreetMap writes hours like "Mo-Fr 08:00-18:00; Sa,Su 09:00-17:00; PH off".
// Convert the common patterns into Jarvis's format. Anything unusual (months, "sunrise",
// school holidays...) → return null, and you type the hours yourself.
const OSM_DAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];
const OSM_DAY_KEY = { Mo: "mon", Tu: "tue", We: "wed", Th: "thu", Fr: "fri", Sa: "sat", Su: "sun" };

function osmHoursToJarvis(text) {
  if (!text) return null;
  const t = text.trim();
  if (t === "24/7") return { daily: "00:00-24:00" };

  const values = {};
  let understoodAnything = false;

  // Split into rules: on ";" and on a comma that comes right AFTER a time or "off" and BEFORE a day
  // ("Mo-Fr 08:00-18:00, Sa 09:00-14:00"). A comma between days ("Sa,Su") is NOT a split.
  const rules = t.split(/\s*;\s*|(?<=\d|off|closed)\s*,\s*(?=(?:Mo|Tu|We|Th|Fr|Sa|Su|PH)\b)/).filter(Boolean);

  for (const rule of rules) {
    const day = "(?:Mo|Tu|We|Th|Fr|Sa|Su|PH)(?:\\s*-\\s*(?:Mo|Tu|We|Th|Fr|Sa|Su))?";
    const match = rule.match(new RegExp(`^((?:${day}\\s*,\\s*)*${day})?\\s*(.*)$`));
    const dayPart = match[1];
    const timePart = match[2].trim();

    // Which days does this rule cover? No days written = every day.
    let days = [];
    if (!dayPart) days = [...OSM_DAYS];
    else {
      for (const piece of dayPart.split(",").map((x) => x.trim())) {
        if (piece === "PH") continue;   // public holidays: Jarvis doesn't track those
        const [from, to] = piece.split("-").map((x) => x.trim());
        const start = OSM_DAYS.indexOf(from), end = to ? OSM_DAYS.indexOf(to) : start;
        for (let i = start; ; i = (i + 1) % 7) {   // "% 7" wraps Su back round to Mo, for ranges like "Fr-Mo"
          days.push(OSM_DAYS[i]);
          if (i === end) break;
        }
      }
      if (days.length === 0) continue;   // the rule was only about public holidays
    }

    // What times?
    let value;
    if (/^(off|closed)$/i.test(timePart)) value = "closed";
    else {
      const ranges = timePart.split(/\s*,\s*/);
      if (!ranges.every((r) => /^\d{1,2}:\d{2}\s*-\s*\d{1,2}:\d{2}$/.test(r))) return null;   // something unusual
      value = ranges
        .map((r) => r.replace(/\s/g, "").split("-").map((x) => x.padStart(5, "0")).join("-"))   // "7:30" → "07:30"
        .join(", ");
    }
    days.forEach((d) => (values[OSM_DAY_KEY[d]] = value));   // later rules override earlier ones
    understoodAnything = true;
  }

  if (!understoodAnything) return null;
  // In OpenStreetMap, days that aren't mentioned are closed
  Object.values(OSM_DAY_KEY).forEach((k) => { if (!(k in values)) values[k] = "closed"; });
  return compressHours(values);
}

// ONE function the rest of the editor calls: Google if you've added a key, OpenStreetMap if not
function searchPlaces(query, nearPoint) {
  return KEYS.google ? googleSearch(query, nearPoint) : osmSearch(query, nearPoint);
}

function searchSourceName() {
  return KEYS.google ? "Google Maps" : "OpenStreetMap";
}

// =====================================================================
// 6. PHOTOS: shrink before upload
// =====================================================================
// A phone photo can be 4-5 MB. This redraws it at max 1200 px on its longest side as a JPEG
// (usually 150-300 KB), so the app stays fast on mobile data.
function shrinkPhoto(file) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const scale = Math.min(1, EDITOR_CONFIG.photoMaxSize / Math.max(img.width, img.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL("image/jpeg", EDITOR_CONFIG.photoQuality));   // "data:image/jpeg;base64,...."
    };
    img.onerror = () => reject(new Error("Couldn't read that photo. Try a JPEG or PNG."));
    img.src = url;
  });
}

// =====================================================================
// 7. SMALL HELPERS
// =====================================================================
// Make text safe to put inside HTML (so a name like "Tom & Jerry's" can't break the page)
function esc(text) {
  return String(text ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

// "Nylon Coffee Roasters" → "nylon-coffee-roasters"
function slugify(text) {
  return (
    String(text).toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "cafe"
  );
}

// Tags: lowercase, spaces → hyphens, so "Laptop Friendly" and "laptop-friendly" become one tag
function cleanTag(text) {
  return String(text).trim().toLowerCase().replace(/\s+/g, "-").replace(/[^a-z0-9-]/g, "");
}

function sameCafe(a, b) {
  if (!a || !b) return false;
  if (a.id && b.id) return a.id === b.id;
  return a.name === b.name;
}

const DAY_LABELS = { mon: "Mon", tue: "Tue", wed: "Wed", thu: "Thu", fri: "Fri", sat: "Sat", sun: "Sun" };
const HOURS_PATTERN = /^(closed|\d{2}:\d{2}-\d{2}:\d{2}(\s*,\s*\d{2}:\d{2}-\d{2}:\d{2})*)$/i;

// =====================================================================
// 8. EDITOR STATE
// =====================================================================
// "state" holds everything about the cafe being added/edited, until you press SAVE.
let editor = null;   // null = editor closed

function openEditor(existingCafe) {
  if (!KEYS.github) {
    openSettings("To add or edit cafes, first connect Jarvis to your GitHub.");
    return;
  }
  editor = {
    mode: existingCafe ? "edit" : "add",
    original: existingCafe || null,
    draft: existingCafe
      ? { ...pick(existingCafe), tags: [...(existingCafe.tags || [])], hours: { ...(existingCafe.hours || {}) } }
      : { name: "", lat: null, lng: null, rating: null, notes: "", tags: [], hours: {}, photo: "" },
    newPhoto: null,         // a freshly chosen photo, as "data:image/jpeg;base64,..."
    removePhoto: false,
    editingHours: false,
    pin: null,              // the draggable map pin
  };
  document.body.classList.add("editing");
  if (editor.mode === "add") showFindStep();
  else showDetailsStep();
}

// Copy only the saved fields (not runtime things like distance or the marker)
function pick(cafe) {
  const out = {};
  Object.keys(cafe).forEach((k) => {
    if (!k.startsWith("_") && !["distance", "markerEl", "marker"].includes(k)) out[k] = cafe[k];
  });
  return out;
}

function closeEditor() {
  if (editor && editor.pin) editor.pin.remove();
  editor = null;
  sheetStep = null;
  document.body.classList.remove("editing", "editor-pin");
  sheet().innerHTML = "";
  sheet().hidden = true;
}

// The editor's container. Created once, on first use.
function sheet() {
  let el = document.getElementById("editor");
  if (!el) {
    el = document.createElement("div");
    el.id = "editor";
    el.hidden = true;
    document.body.appendChild(el);
    attachSwipeBack(el, editorBack);   // swipe right = back (see section 15)
  }
  return el;
}

// ◀ Which screen the editor is showing: "find" | "pin" | "details" | "settings" | null (closed)
let sheetStep = null;
let lastShownStep = null;
let goingBack = false;   // true while a "back" is happening, so the screen slides in from the left

function showSheet(html) {
  const el = sheet();
  el.hidden = false;
  el.innerHTML = html;
  el.scrollTop = 0;
  el.querySelectorAll("[data-close]").forEach((b) => b.addEventListener("click", closeEditor));

  // ◀ A "‹" back button in the header, on screens where "back" isn't the same as "close"
  const head = el.querySelector(".ed-head");
  if (head && hasSeparateBack()) {
    head.insertAdjacentHTML("afterbegin", `<button class="ed-back" aria-label="Back">‹</button>`);
    head.querySelector(".ed-back").addEventListener("click", editorBack);
  }

  // ◀ Slide animation when moving to a different screen: from the right going forward,
  //   from the left going back. (Re-drawing the same screen, e.g. after adding a photo, doesn't slide.)
  if (sheetStep !== lastShownStep) {
    el.classList.remove("slide-fwd", "slide-back");
    void el.offsetWidth;   // restart the animation (a well-known browser trick)
    el.classList.add(goingBack ? "slide-back" : "slide-fwd");
  }
  lastShownStep = sheetStep;
  goingBack = false;
  return el;
}

// Only the ADD flow's details screen has a "back" that differs from "close" (it goes back to the pin)
function hasSeparateBack() {
  return sheetStep === "details" && editor && editor.mode === "add";
}

// ◀ What "back" means on each screen (used by the ‹ button and by swiping right)
function editorBack() {
  if (!sheetStep) return;
  goingBack = true;
  if (sheetStep === "pin") return leavePinStep();
  if (hasSeparateBack()) {
    if (!collectForm()) { goingBack = false; return; }   // keep what you typed
    return showPinStep();
  }
  closeEditor();   // find, edit-details, settings: back = close
}

// Leave the pin screen: remove the draggable pin, go back to the previous screen
function leavePinStep() {
  if (editor.pin) editor.pin.remove();
  editor.pin = null;
  if (editor.mode === "add") showFindStep();
  else showDetailsStep();
}

// =====================================================================
// 9. STEP 1: FIND
// =====================================================================
function showFindStep(message) {
  sheetStep = "find";
  document.body.classList.remove("editor-pin");
  const el = showSheet(`
    <div class="ed-head"><span>+ ADD CAFE</span><button class="ed-x" data-close>✕</button></div>
    <label class="ed-label" for="ed-query">CAFE NAME OR GOOGLE MAPS LINK</label>
    <form class="ed-row" id="ed-find">
      <input id="ed-query" type="search" placeholder="e.g. Nylon Coffee" autocomplete="off" enterkeyhint="search">
      <button class="ed-btn primary" type="submit">SEARCH</button>
    </form>
    <div id="ed-results">${message ? `<div class="ed-msg">${message}</div>` : ""}</div>
    <button class="ed-link" id="ed-manual">Can't find it? Place a pin manually</button>
  `);

  const input = el.querySelector("#ed-query");
  setTimeout(() => input.focus(), 50);

  el.querySelector("#ed-find").addEventListener("submit", async (e) => {
    e.preventDefault();   // stop the form reloading the page
    await runSearch(input.value);
  });

  el.querySelector("#ed-manual").addEventListener("click", () => {
    const c = map.getCenter();
    Object.assign(editor.draft, { lat: c.lat, lng: c.lng });
    showPinStep("Drag the pin onto the cafe, then type its name on the next screen.");
  });
}

async function runSearch(rawText) {
  const results = document.getElementById("ed-results");
  const text = rawText.trim();
  if (!text) return;

  // Is it a link?
  let query = text, near = null;
  const link = parseGoogleMapsLink(text);
  if (link && link.shortLink) {
    results.innerHTML = `<div class="ed-msg warn">That's a short share link, which web apps can't open.
      Search by the cafe's name instead, or on your Mac open the link and copy the full address from the browser bar.</div>`;
    return;
  }
  if (link) {
    if (!link.name && link.lat == null) {
      results.innerHTML = `<div class="ed-msg warn">Couldn't read a cafe from that link. Try searching by name.</div>`;
      return;
    }
    query = link.name || "cafe";
    if (link.lat != null) near = { lat: link.lat, lng: link.lng };

    // FREE MODE: the link already holds the cafe's name and exact pin, so use it directly.
    // Then quietly ask OpenStreetMap whether it knows the same cafe (for address + hours).
    if (!KEYS.google && near) {
      results.innerHTML = `<div class="ed-msg">READING LINK…</div>`;
      const found = { name: link.name || "", lat: near.lat, lng: near.lng, address: "", hours: {}, placeId: undefined, _rawHours: "" };
      if (link.name) {
        try {
          const nearby = await osmSearch(link.name, near);
          const same = nearby.find((p) => distanceMetres(p, near) < 150);   // within 150 m = same cafe
          if (same) Object.assign(found, { address: same.address, hours: same.hours, placeId: same.placeId, _rawHours: same.rawHours });
        } catch { /* no extra details; that's fine */ }
      }
      Object.assign(editor.draft, found);
      showPinStep("Pin placed from your Google Maps link. Drag it if it's not quite right.");
      return;
    }
  }

  results.innerHTML = `<div class="ed-msg">SCANNING…</div>`;
  try {
    const places = await searchPlaces(query, near);
    if (places.length === 0) {
      results.innerHTML = `<div class="ed-msg">No matches in Singapore. Try a different spelling, or place the pin manually.</div>`;
      return;
    }
    results.innerHTML =
      places
        .map((p, i) => {
          const known = Object.keys(p.hours).length > 0;
          const already = CAFES.some((c) => c.placeId && c.placeId === p.placeId);
          return `<button class="ed-result" data-i="${i}">
                    <span class="r-name">${esc(p.name)}${already ? ' <em>· already saved</em>' : ""}</span>
                    <span class="r-addr">${esc(p.address)}</span>
                    <span class="r-hours">${
                      known ? "◉ Opening hours found"
                      : p.rawHours ? "◐ Hours listed in an unusual format (you'll type them)"
                      : "○ No opening hours listed"
                    }</span>
                  </button>`;
        })
        .join("") +
      `<div class="ed-attrib">Results from ${searchSourceName()}${KEYS.google ? "" : " (© OpenStreetMap contributors)"}</div>`;

    results.querySelectorAll(".ed-result").forEach((btn) => {
      btn.addEventListener("click", () => {
        const p = places[btn.dataset.i];
        Object.assign(editor.draft, {
          name: p.name, lat: p.lat, lng: p.lng, placeId: p.placeId, address: p.address, hours: p.hours,
          _rawHours: p.rawHours || "",
        });
        showPinStep();
      });
    });
  } catch (err) {
    results.innerHTML = `<div class="ed-msg warn">${esc(err.message)}</div>`;
  }
}

// =====================================================================
// 10. STEP 2: CONFIRM THE PIN
// =====================================================================
function showPinStep(hint) {
  sheetStep = "pin";
  document.body.classList.add("editor-pin");
  const el = showSheet(`
    <div class="ed-pinbar">
      <div class="ed-pin-text">
        <b>${esc(editor.draft.name || "NEW CAFE")}</b>
        <span>${esc(hint || "Drag the pin if it isn't on the cafe's entrance.")}</span>
      </div>
      <div class="ed-row">
        <button class="ed-btn" id="ed-back">BACK</button>
        <button class="ed-btn primary" id="ed-confirm">CONFIRM LOCATION</button>
      </div>
    </div>
  `);

  // The draggable pin
  if (editor.pin) editor.pin.remove();
  const pinEl = document.createElement("div");
  pinEl.className = "edit-pin";
  pinEl.innerHTML = "<div></div>";
  editor.pin = new maplibregl.Marker({ element: pinEl, draggable: true })
    .setLngLat([editor.draft.lng, editor.draft.lat])
    .addTo(map);
  map.flyTo({ center: [editor.draft.lng, editor.draft.lat], zoom: 18, pitch: 40, duration: 1800,
              padding: { top: 60, bottom: 160, left: 20, right: 20 } });

  el.querySelector("#ed-back").addEventListener("click", () => {
    goingBack = true;
    leavePinStep();
  });
  el.querySelector("#ed-confirm").addEventListener("click", () => {
    const pos = editor.pin.getLngLat();
    editor.draft.lat = Number(pos.lat.toFixed(6));   // 6 decimal places ≈ 10 cm. Plenty.
    editor.draft.lng = Number(pos.lng.toFixed(6));
    editor.pin.remove();
    editor.pin = null;
    showDetailsStep();
  });
}

// =====================================================================
// 11. STEP 3: DETAILS + SAVE
// =====================================================================
function showDetailsStep(message) {
  sheetStep = "details";
  document.body.classList.remove("editor-pin");
  const d = editor.draft;
  const isEdit = editor.mode === "edit";
  const allTags = [...new Set([...CAFES.flatMap((c) => c.tags || []), ...d.tags])].sort();
  const photoSrc = editor.newPhoto || (!editor.removePhoto && (editor.original?._localPhoto || d.photo)) || "";
  const halfRating = d.rating != null && !Number.isInteger(d.rating);

  const el = showSheet(`
    <div class="ed-head"><span>${isEdit ? "✎ EDIT CAFE" : "+ ADD CAFE"}</span><button class="ed-x" data-close>✕</button></div>
    ${message ? `<div class="ed-msg warn">${message}</div>` : ""}

    <label class="ed-label" for="ed-name">NAME</label>
    <input id="ed-name" type="text" value="${esc(d.name)}" placeholder="Cafe name">

    <div class="ed-label">LOCATION</div>
    <div class="ed-row ed-loc">
      <span>${d.address ? esc(d.address) : `${d.lat.toFixed(5)}, ${d.lng.toFixed(5)}`}</span>
      <button class="ed-btn small" id="ed-move">MOVE PIN</button>
    </div>

    <label class="ed-label" for="ed-region">REGION</label>
    ${regionPickerHtml(d)}

    <div class="ed-label">OPENING HOURS</div>
    <div id="ed-hours">${hoursHtml()}</div>

    <details class="ed-more" ${isEdit ? "open" : ""}>
      <summary>${isEdit ? "DETAILS" : "＋ ADD DETAILS (OPTIONAL): RATING, TAGS, NOTES, PHOTO"}</summary>

      <div class="ed-label">RATING${halfRating ? ` <em>(currently ${d.rating}; tap to change)</em>` : ""}</div>
      <div class="ed-rating">
        ${[1, 2, 3, 4, 5].map((n) => `<button class="ed-num ${d.rating === n ? "on" : ""}" data-n="${n}">${n}</button>`).join("")}
      </div>

      <div class="ed-label">TAGS <em>(tap to toggle)</em></div>
      <div class="ed-tags" id="ed-tags">
        ${allTags.map((tag) => `<button class="chip ${d.tags.includes(tag) ? "on" : ""}" data-tag="${esc(tag)}">${esc(tag)}</button>`).join("")}
      </div>
      <form class="ed-row" id="ed-newtag">
        <input id="ed-tag-input" type="text" placeholder="New tag, e.g. outdoor seating" autocomplete="off" enterkeyhint="done">
        <button class="ed-btn small" type="submit">ADD TAG</button>
      </form>

      <label class="ed-label" for="ed-notes">NOTES</label>
      <textarea id="ed-notes" rows="3" placeholder="e.g. Get the iced latte">${esc(d.notes)}</textarea>

      <div class="ed-label">PHOTO</div>
      <div class="ed-photo">
        ${photoSrc ? `<img src="${esc(photoSrc)}" alt="">` : ""}
        <div class="ed-row">
          <label class="ed-btn small">${photoSrc ? "CHANGE PHOTO" : "ADD PHOTO"}
            <input id="ed-photo-input" type="file" accept="image/*" hidden>
          </label>
          ${photoSrc ? `<button class="ed-btn small" id="ed-photo-remove">REMOVE</button>` : ""}
        </div>
      </div>
    </details>

    <div class="ed-save">
      <button class="ed-btn primary big" id="ed-save">${isEdit ? "SAVE CHANGES" : "SAVE CAFE"}</button>
      ${isEdit ? `<button class="ed-link danger" id="ed-delete">Delete this cafe</button>` : ""}
    </div>
    <div id="ed-progress"></div>
  `);

  // --- wire up the buttons ---
  el.querySelector("#ed-move").addEventListener("click", () => {
    collectForm();
    showPinStep();
  });

  wireHours();

  el.querySelectorAll(".ed-num").forEach((btn) =>
    btn.addEventListener("click", () => {
      const n = Number(btn.dataset.n);
      d.rating = d.rating === n ? null : n;   // tap the same number again to clear it
      el.querySelectorAll(".ed-num").forEach((b) => b.classList.toggle("on", Number(b.dataset.n) === d.rating));
    })
  );

  el.querySelector("#ed-tags").addEventListener("click", (e) => {
    const chip = e.target.closest(".chip");
    if (!chip) return;
    const tag = chip.dataset.tag;
    d.tags = d.tags.includes(tag) ? d.tags.filter((t) => t !== tag) : [...d.tags, tag];
    chip.classList.toggle("on", d.tags.includes(tag));
  });

  el.querySelector("#ed-newtag").addEventListener("submit", (e) => {
    e.preventDefault();
    const input = el.querySelector("#ed-tag-input");
    const tag = cleanTag(input.value);
    if (!tag) return;
    if (!d.tags.includes(tag)) d.tags.push(tag);
    const box = el.querySelector("#ed-tags");
    if (!box.querySelector(`[data-tag="${tag}"]`)) {
      box.insertAdjacentHTML("beforeend", `<button class="chip on" data-tag="${esc(tag)}">${esc(tag)}</button>`);
    } else {
      box.querySelector(`[data-tag="${tag}"]`).classList.add("on");
    }
    input.value = "";
  });

  el.querySelector("#ed-photo-input").addEventListener("change", async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    collectForm();
    try {
      editor.newPhoto = await shrinkPhoto(file);
      editor.removePhoto = false;
      showDetailsStep();
      sheet().querySelector(".ed-more").open = true;
    } catch (err) {
      showDetailsStep(esc(err.message));
    }
  });

  const removeBtn = el.querySelector("#ed-photo-remove");
  if (removeBtn) removeBtn.addEventListener("click", () => {
    collectForm();
    editor.newPhoto = null;
    editor.removePhoto = true;
    showDetailsStep();
    sheet().querySelector(".ed-more").open = true;
  });

  el.querySelector("#ed-save").addEventListener("click", saveCafe);
  const del = el.querySelector("#ed-delete");
  if (del) del.addEventListener("click", deleteCafe);
}

// ----- Opening hours section -----
function hoursHtml() {
  const d = editor.draft;
  const days = expandHours(d.hours);
  const known = Object.values(days).some((v) => v);

  if (editor.editingHours) {
    return `
      <div class="ed-hours-edit">
        ${Object.keys(days).map((day) => `
          <label class="ed-hour-row">
            <span>${DAY_LABELS[day]}</span>
            <input data-day="${day}" type="text" value="${esc(days[day])}" placeholder="08:00-18:00 or closed" autocomplete="off">
          </label>`).join("")}
        <div class="ed-hint">24-hour time. Lunch break: 08:00-12:00, 14:00-18:00. Leave all blank if unknown.</div>
      </div>
      <div class="ed-row"><button class="ed-btn small" id="ed-hours-done">DONE</button></div>`;
  }

  const table = known
    ? `<div class="ed-hours-table">${Object.keys(days).map((day) =>
        `<span>${DAY_LABELS[day]}</span><span>${days[day] ? esc(days[day]) : "?"}</span>`).join("")}</div>`
    : d._rawHours
      ? `<div class="ed-hint">OpenStreetMap lists the hours as “${esc(d._rawHours)}”, which Jarvis couldn't read automatically. Tap EDIT MANUALLY to type them in.</div>`
      : `<div class="ed-hint">No opening hours found. Tap EDIT MANUALLY to add them.</div>`;

  return `${table}
    <div class="ed-row">
      ${canRefreshHours(d) ? `<button class="ed-btn small" id="ed-hours-refresh">↻ REFRESH HOURS</button>` : ""}
      <button class="ed-btn small" id="ed-hours-edit">EDIT MANUALLY</button>
    </div>`;
}

function wireHours() {
  const box = document.getElementById("ed-hours");
  const editBtn = box.querySelector("#ed-hours-edit");
  if (editBtn) editBtn.addEventListener("click", () => {
    editor.editingHours = true;
    box.innerHTML = hoursHtml();
    wireHours();
  });

  const doneBtn = box.querySelector("#ed-hours-done");
  if (doneBtn) doneBtn.addEventListener("click", () => {
    if (!readHoursInputs()) return;
    editor.editingHours = false;
    box.innerHTML = hoursHtml();
    wireHours();
  });

  const refresh = box.querySelector("#ed-hours-refresh");
  if (refresh) refresh.addEventListener("click", async () => {
    refresh.textContent = "SCANNING…";
    try {
      const d = editor.draft;
      let match;
      if (d.placeId.startsWith("osm:")) {
        match = await osmLookup(d.placeId);
        if (!match) throw new Error("OpenStreetMap couldn't find this cafe any more.");
        if (!Object.keys(match.hours).length) {
          d._rawHours = match.rawHours;
          throw new Error(match.rawHours
            ? `OpenStreetMap lists “${match.rawHours}”, which Jarvis couldn't read. Tap EDIT MANUALLY.`
            : "OpenStreetMap has no opening hours for this cafe. Tap EDIT MANUALLY.");
        }
      } else {
        const places = await googleSearch(d.name, { lat: d.lat, lng: d.lng });
        match = places.find((p) => p.placeId === d.placeId) || places[0];
        if (!match) throw new Error("Google couldn't find this cafe any more.");
      }
      d.hours = match.hours;
      box.innerHTML = hoursHtml();
      wireHours();
    } catch (err) {
      refresh.textContent = "↻ REFRESH HOURS";
      box.insertAdjacentHTML("beforeend", `<div class="ed-msg warn">${esc(err.message)}</div>`);
    }
  });
}

// Refresh works for OpenStreetMap cafes always, and for Google cafes only if there's a Google key
function canRefreshHours(d) {
  if (!d.placeId) return false;
  return d.placeId.startsWith("osm:") || !!KEYS.google;
}

// Read the 7 manual hour boxes. Returns false (and highlights the box) if one is invalid.
function readHoursInputs() {
  const inputs = [...document.querySelectorAll(".ed-hour-row input")];
  if (inputs.length === 0) return true;
  const values = {};
  for (const input of inputs) {
    const v = input.value.trim();
    if (v && !HOURS_PATTERN.test(v)) {
      input.classList.add("bad");
      input.focus();
      return false;
    }
    input.classList.remove("bad");
    values[input.dataset.day] = v.toLowerCase() === "closed" ? "closed" : v;
  }
  if (Object.values(values).every((v) => !v)) {
    editor.draft.hours = {};
  } else {
    // Unknown days count as "closed" so the file stays consistent
    Object.keys(values).forEach((day) => (values[day] = values[day] || "closed"));
    editor.draft.hours = compressHours(values);
  }
  return true;
}

// The region picker: "Automatic (CBD)" first, then every region to choose from by hand.
// regionFor() and REGIONS come from regions.js.
function regionPickerHtml(d) {
  const auto = regionFor(d.lat, d.lng);
  const options = REGIONS.map((r) =>
    `<option value="${r.key}" ${d.region === r.key ? "selected" : ""}>${r.name}</option>`).join("");
  return `<select id="ed-region">
      <option value="" ${!d.region ? "selected" : ""}>Automatic (${auto ? auto.name : "unknown"})</option>
      ${options}
    </select>`;
}

// Copy what's typed in the form into the draft (before leaving the screen or saving)
function collectForm() {
  const el = sheet();
  const name = el.querySelector("#ed-name");
  if (name) editor.draft.name = name.value.trim();
  const notes = el.querySelector("#ed-notes");
  if (notes) editor.draft.notes = notes.value.trim();
  const region = el.querySelector("#ed-region");
  if (region) {
    if (region.value) editor.draft.region = region.value;   // you picked a region yourself
    else delete editor.draft.region;                       // "Automatic": don't save a region
  }
  if (editor.editingHours) {
    if (!readHoursInputs()) return false;
    editor.editingHours = false;
  }
  return true;
}

function progress(text, isError) {
  const p = document.getElementById("ed-progress");
  if (p) p.innerHTML = `<div class="ed-msg ${isError ? "warn" : ""}">${text}</div>`;
}

function setSaving(on) {
  sheet().querySelectorAll("button, input, textarea").forEach((b) => (b.disabled = on));
}

// ----- SAVE -----
async function saveCafe() {
  if (!collectForm()) return;
  const d = editor.draft;
  if (!d.name) {
    sheet().querySelector("#ed-name").classList.add("bad");
    sheet().querySelector("#ed-name").focus();
    return;
  }
  if (d.rating == null) delete d.rating;
  if (!d.id) d.id = `${slugify(d.name)}-${Date.now().toString(36).slice(-4)}`;

  setSaving(true);
  try {
    // 1. Upload the new photo (if any)
    let localPhoto = null;
    if (editor.newPhoto) {
      progress("UPLOADING PHOTO…");
      const path = `${EDITOR_CONFIG.photoFolder}/${slugify(d.name)}-${Date.now().toString(36)}.jpg`;
      await githubWrite(path, editor.newPhoto.split(",")[1], `Add photo for ${d.name}`);
      await deleteOldPhoto(d.photo);
      d.photo = path;
      localPhoto = editor.newPhoto;   // show it right away, before GitHub Pages publishes it
    } else if (editor.removePhoto && d.photo) {
      await deleteOldPhoto(d.photo);
      d.photo = "";
    }

    // 2. Read the LATEST cafes.js from GitHub, update it, write it back
    progress("SAVING TO GITHUB…");
    const { list, sha } = await loadCafesFromGitHub();
    const index = editor.original ? list.findIndex((c) => sameCafe(c, editor.original)) : -1;
    const saved = pick(d);
    if (index >= 0) list[index] = saved;
    else list.push(saved);
    const verb = index >= 0 ? "Update" : "Add";
    await githubWrite(EDITOR_CONFIG.cafesPath, utf8ToBase64(serializeCafes(list)), `${verb} ${d.name}`, sha);

    // 3. Update the app straight away
    if (localPhoto) saved._localPhoto = localPhoto;
    else if (editor.original?._localPhoto && !editor.removePhoto) saved._localPhoto = editor.original._localPhoto;
    replaceCafes(list, saved.id);
    closeEditor();
    setStatus(`${verb === "Add" ? "Added" : "Updated"} ${d.name}. Live for everyone in about a minute.`);
    SOUNDS.lock();
  } catch (err) {
    setSaving(false);
    progress(esc(err.message), true);
  }
}

async function deleteOldPhoto(path) {
  if (!path) return;
  try { await githubDelete(path, `Remove old photo ${path}`); }
  catch { /* the old photo may already be gone; that's fine */ }
}

// ----- DELETE -----
async function deleteCafe() {
  const d = editor.draft;
  // confirm() shows the phone's built-in "OK / Cancel" box
  if (!confirm(`Delete ${d.name}? (You could still recover it from GitHub's history.)`)) return;
  setSaving(true);
  try {
    progress("DELETING…");
    const { list, sha } = await loadCafesFromGitHub();
    const remaining = list.filter((c) => !sameCafe(c, editor.original));
    await githubWrite(EDITOR_CONFIG.cafesPath, utf8ToBase64(serializeCafes(remaining)), `Delete ${d.name}`, sha);
    await deleteOldPhoto(d.photo);
    targetCafe = null;
    replaceCafes(remaining);
    closeEditor();
    setStatus(`Deleted ${d.name}.`);
  } catch (err) {
    setSaving(false);
    progress(esc(err.message), true);
  }
}

// =====================================================================
// 12. REFRESH THE APP AFTER A CHANGE
// =====================================================================
// Swap in a new list of cafes, then redraw markers, filter chips and the HUD.
function replaceCafes(newList, focusId) {
  // Keep instant-preview photos from the old list
  const localPhotos = {};
  CAFES.forEach((c) => { if (c._localPhoto && c.id) localPhotos[c.id] = c._localPhoto; });
  newList.forEach((c) => { if (!c._localPhoto && localPhotos[c.id]) c._localPhoto = localPhotos[c.id]; });

  // CAFES is a "const", so we can't point it at a new list, but we CAN empty it and refill it
  const previousTarget = targetCafe;
  CAFES.splice(0, CAFES.length, ...newList);

  if (!mapLoaded) return;   // the map isn't ready yet; it will draw the markers itself when it is

  cafeMarkers.forEach((m) => m.remove());
  cafeMarkers = [];
  addCafeMarkers();

  // Drop any active filter whose tag no longer exists
  const existing = new Set(CAFES.flatMap((c) => c.tags || []));
  [...activeTags].forEach((t) => { if (!existing.has(t)) activeTags.delete(t); });
  buildFilterBar();
  refreshMarkers();

  const focus = focusId && CAFES.find((c) => c.id === focusId);
  if (focus) {
    if (!passesFilters(focus)) { activeTags.clear(); openNowOnly = false; refreshMarkers(); updateFilterBar(); }
    hudReady = true;
    setPanelExpanded(false);   // fold the panel away so you can see the cafe on the map
    lockOnto(focus);
    return;
  }
  targetCafe = previousTarget ? CAFES.find((c) => sameCafe(c, previousTarget)) || null : null;
  applyFilters();
  if (targetCafe) setStatus(`${CAFES.length} cafes synced`);
}

// When Jarvis opens on a device that has a GitHub key, load the newest cafes.js straight from
// GitHub. That skips the 1-minute publishing delay and any old copy the browser kept.
async function syncFromGitHub() {
  if (!KEYS.github) return;
  try {
    const { list } = await loadCafesFromGitHub();
    replaceCafes(list);
  } catch (err) {
    setStatus("Couldn't sync with GitHub: " + err.message);
  }
}

// =====================================================================
// 13. SETTINGS (the ⚙ button)
// =====================================================================
function openSettings(message) {
  sheetStep = "settings";
  document.body.classList.add("editing");
  const el = showSheet(`
    <div class="ed-head"><span>⚙ SETTINGS</span><button class="ed-x" data-close>✕</button></div>
    ${message ? `<div class="ed-msg">${esc(message)}</div>` : ""}
    <div class="ed-hint">These keys are saved on <b>this device only</b>, never in your public files.
      Your iPhone's home-screen app has its own storage, separate from Safari's, so enter them inside the app itself.</div>

    <label class="ed-label" for="ed-gh">GITHUB ACCESS KEY <em>(needed to save)</em></label>
    <input id="ed-gh" type="password" autocomplete="off" placeholder="github_pat_…" value="${esc(KEYS.github)}">
    <div class="ed-status" id="ed-gh-status"></div>

    <label class="ed-label" for="ed-gg">GOOGLE PLACES KEY <em>(optional)</em></label>
    <div class="ed-hint">Leave empty to search OpenStreetMap for free. Add a key for Google's more reliable search and opening hours.</div>
    <input id="ed-gg" type="password" autocomplete="off" placeholder="AIza…" value="${esc(KEYS.google)}">
    <div class="ed-status" id="ed-gg-status"></div>

    <div class="ed-save">
      <button class="ed-btn primary big" id="ed-test">TEST &amp; SAVE</button>
      <button class="ed-link danger" id="ed-forget">Remove both keys from this device</button>
    </div>
  `);

  el.querySelector("#ed-test").addEventListener("click", async () => {
    writeStore("jarvis.githubToken", el.querySelector("#ed-gh").value.trim());
    writeStore("jarvis.googleKey", el.querySelector("#ed-gg").value.trim());
    const ghStatus = el.querySelector("#ed-gh-status");
    const ggStatus = el.querySelector("#ed-gg-status");

    if (KEYS.github) {
      ghStatus.textContent = "Testing…";
      try {
        const { list } = await loadCafesFromGitHub();
        ghStatus.innerHTML = `<span class="ok">✓ Connected. ${list.length} cafes in cafes.js</span>`;
        replaceCafes(list);
      } catch (err) {
        ghStatus.innerHTML = `<span class="bad">✗ ${esc(err.message)}</span>`;
      }
    } else ghStatus.textContent = "Not set";

    if (KEYS.google) {
      ggStatus.textContent = "Testing…";
      try {
        const r = await googleSearch("coffee Tanjong Pagar");
        ggStatus.innerHTML = `<span class="ok">✓ Working. Test search found ${r.length} places</span>`;
      } catch (err) {
        ggStatus.innerHTML = `<span class="bad">✗ ${esc(err.message)}</span>`;
      }
    } else ggStatus.textContent = "Not set: using free OpenStreetMap search";
  });

  el.querySelector("#ed-forget").addEventListener("click", () => {
    writeStore("jarvis.githubToken", "");
    writeStore("jarvis.googleKey", "");
    el.querySelector("#ed-gh").value = "";
    el.querySelector("#ed-gg").value = "";
    el.querySelector("#ed-gh-status").textContent = "Removed";
    el.querySelector("#ed-gg-status").textContent = "Removed";
  });
}

// =====================================================================
// 14. TOOLBAR: the + and ⚙ buttons (top right)
// =====================================================================
function buildToolbar() {
  const bar = document.createElement("div");
  bar.id = "tools";
  bar.innerHTML = `
    <button class="tool" id="tool-add" title="Add a cafe">+</button>
    <button class="tool" id="tool-settings" title="Settings">⚙</button>`;
  document.body.appendChild(bar);
  bar.querySelector("#tool-add").addEventListener("click", () => openEditor(null));
  bar.querySelector("#tool-settings").addEventListener("click", () => openSettings());
}

// =====================================================================
// 15. iPHONE COMFORT: swipe right to go back + keyboard fix
// =====================================================================
// Swipe right on a sheet → run onBack(). The sheet follows your finger a little while you
// swipe, then either finishes (far enough) or springs back (not far enough).
// Also used by list.js for the cafe list.
function attachSwipeBack(el, onBack) {
  let start = null;      // where the finger went down
  let sideways = false;  // has this touch turned out to be a sideways swipe?

  el.addEventListener("touchstart", (e) => {
    // Don't hijack text boxes: dragging sideways in one moves the cursor
    if (e.target.closest("input, textarea, select")) { start = null; return; }
    start = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    sideways = false;
  }, { passive: true });

  el.addEventListener("touchmove", (e) => {
    if (!start) return;
    const dx = e.touches[0].clientX - start.x;
    const dy = e.touches[0].clientY - start.y;
    // Decide once: mostly sideways and to the right → it's a back swipe
    if (!sideways && dx > 12 && Math.abs(dy) < dx) sideways = true;
    if (sideways) {
      el.style.transition = "none";
      el.style.transform = `translateX(${Math.max(0, dx) * 0.5}px)`;   // follow the finger (at half speed)
    }
  }, { passive: true });

  el.addEventListener("touchend", (e) => {
    if (!start) return;
    const dx = e.changedTouches[0].clientX - start.x;
    const dy = e.changedTouches[0].clientY - start.y;
    start = null;
    // Spring back into place
    el.style.transition = "transform 0.2s ease";
    el.style.transform = "";
    // Far enough to the right, and more sideways than up/down → go back
    if (sideways && dx > 80 && Math.abs(dy) < dx * 0.6) onBack();
  });
}

// iPhone keyboard fix: when the keyboard opens, iOS pushes the page up to make room, and it
// doesn't always put it back afterwards, which can leave the ✕ button stranded off the top
// of the screen. When you leave a text box (and aren't moving straight into another one),
// put the page back where it belongs.
document.addEventListener("focusout", () => {
  setTimeout(() => {
    const active = document.activeElement;
    if (!active || !active.matches("input, textarea, select")) window.scrollTo(0, 0);
  }, 100);
});

buildToolbar();
syncFromGitHub();
