/*
  app.js = the BRAIN. It runs top to bottom when the page opens.

  Lesson 1: dark tilted map, 3D buildings, cafe markers, find your location.
  Lesson 2 (NEW, marked ★):
    ★ Work out how far each cafe is from you
    ★ Sort cafes nearest-first and lock onto the closest
    ★ Draw a dashed targeting line from you to the locked cafe
    ★ HUD panel with the target's details, a NAVIGATE button, and the next 4 nearest
    ★ Tap any cafe (on the map or in the list) to lock onto it instead
  Lesson 3 (NEW, marked ◆):
    ◆ An ASSUMPTIONS block you can tune, like the inputs tab of a finance model
    ◆ Walking and driving time estimates
    ◆ Compass bearing to the target (e.g. "NE 42°")
    ◆ Separate WALK and DRIVE navigation buttons
  Lesson 4 (NEW, marked ▲):
    ▲ Work out if each cafe is open right now, from its "hours"
    ▲ Filter chips along the top: OPEN NOW + one chip per tag
    ▲ Hidden cafes are removed from the map AND from the nearest-cafe ranking
    ▲ Closed cafes are dimmed; everything refreshes every minute
  Lesson 5 (NEW, marked ●):
    ● A SETTINGS block to switch the boot screen and sound on/off
    ● Boot-up screen: spinning rings, a typed system log, "SYSTEM ONLINE"
    ● Sounds made in code (no sound files): boot sweep, lock-on beeps, chip ticks
    ● Cafe photo at the top of the HUD panel
  iPhone panel (NEW, marked ✦):
    ✦ On narrow screens the panel starts COLLAPSED: name, hours, tags, WALK/DRIVE only
    ✦ Swipe up (or tap the handle) to expand: photo, stats, notes, next nearest
    ✦ Swipe down to collapse again
  In-app editor (NEW, marked ✚): the editor itself lives in editor.js.
    ✚ app.js keeps a list of markers so the editor can redraw them after a change
    ✚ EDIT CAFE button in the expanded HUD panel
    ✚ A newly added photo shows instantly (before GitHub has finished publishing it)
*/

// ---------- 1. Create the map ----------
const map = new maplibregl.Map({
  container: "map",
  style: "https://tiles.openfreemap.org/styles/dark",
  center: [103.8198, 1.3521],   // Singapore. NOTE: [longitude, latitude]
  zoom: 11.5,
  pitch: 55,
  bearing: -17,
});

// ◆ ASSUMPTIONS: the only numbers the estimates depend on.
//   Change them here and every calculation updates, like input cells in a model.
//   "Detour factor" = roads and paths are never a straight line, so the real route
//   is usually 20–50% longer than the straight-line distance.
const ASSUMPTIONS = {
  walkDetourFactor: 1.3,    // walking route ≈ straight line × 1.3
  walkSpeedKmh: 4.8,        // normal walking pace (4.2 = stroll, 5.4 = brisk)
  driveDetourFactor: 1.4,   // driving route ≈ straight line × 1.4 (one-way streets, expressways)
  driveSpeedKmh: 25,        // average city speed including traffic lights
  driveOverheadMin: 3,      // getting to the car + parking
};

// ● SETTINGS: switches for the look and feel. true = on, false = off.
const SETTINGS = {
  bootScreen: true,   // show the "TAP TO INITIALISE" boot screen when the app opens
  sound: true,        // beeps and sweeps
  volume: 0.15,       // 0 = silent, 1 = full blast. Keep it low; these tones are sharp.
};

// ★ "let" (instead of "const") = a name whose value will CHANGE later.
//   Like an input cell in Excel that gets updated.
let myLocation = null;   // becomes { lat, lng } once the device tells us where you are
let meMarker = null;     // the pulsing "you are here" dot
let targetCafe = null;   // the cafe currently locked on
let cafeMarkers = [];    // ✚ every cafe marker on the map, so the editor can clear and redraw them

// ▲ Filter state
let activeTags = new Set();   // tags currently switched on. A "Set" is a list with no duplicates
let openNowOnly = false;      // is the OPEN NOW chip on?
let hudReady = false;         // becomes true once we've tried to find you (so filters don't move the camera too early)

// ● Two things must BOTH be finished before Jarvis looks for you:
//   the map has loaded AND the boot screen has finished. Like =AND(A1, B1) in Excel.
let mapLoaded = false;
let bootDone = false;
let started = false;

function setStatus(message) {
  document.getElementById("status").textContent = message;
}

// ---------- 2. When the map has loaded, run the rest ----------
map.on("load", () => {
  add3DBuildings();
  addTargetLine();
  addCafeMarkers();
  buildFilterBar();   // ▲
  refreshMarkers();   // ▲ dim closed cafes straight away

  // ● Don't call findMe() straight away any more; the boot screen might still be up,
  //   and you'd miss the camera swoop behind it. maybeStart() waits for both.
  mapLoaded = true;
  maybeStart();

  // ▲ Every 60,000 milliseconds (= 1 minute), re-check opening hours and update everything
  setInterval(applyFilters, 60000);
});

function add3DBuildings() {
  map.addSource("openfreemap", {
    type: "vector",
    url: "https://tiles.openfreemap.org/planet",
  });
  map.addLayer({
    id: "3d-buildings",
    source: "openfreemap",
    "source-layer": "building",
    type: "fill-extrusion",
    minzoom: 14,
    paint: {
      "fill-extrusion-color": "#00e5ff",
      "fill-extrusion-height": ["coalesce", ["get", "render_height"], 0],
      "fill-extrusion-base": ["coalesce", ["get", "render_min_height"], 0],
      "fill-extrusion-opacity": 0.22,
    },
  });
}

// ★ The dashed targeting line. We create it empty now and fill it in when we lock on.
function addTargetLine() {
  map.addSource("target-line", {
    type: "geojson",                                    // GeoJSON = a standard format for map shapes
    data: { type: "FeatureCollection", features: [] },  // empty to start
  });
  map.addLayer({
    id: "target-line",
    type: "line",
    source: "target-line",
    paint: {
      "line-color": "#00e5ff",
      "line-width": 2,
      "line-dasharray": [2, 2],   // 2 units dash, 2 units gap
    },
  });
}

// ---------- 3. Put a marker on each cafe ----------
function addCafeMarkers() {
  CAFES.forEach((cafe) => {
    // FIX from Lesson 1: the map moves markers around using a CSS "transform",
    // which overwrote our rotate(45deg). So the outer box is for the map to move,
    // and an INNER box (.diamond) does the rotating.
    const box = document.createElement("div");
    box.className = "cafe-marker";
    box.innerHTML = '<div class="diamond"></div>';

    // ★ Tapping a marker locks onto that cafe (replaces Lesson 1's popup)
    box.addEventListener("click", () => lockOnto(cafe));

    const marker = new maplibregl.Marker({ element: box })
      .setLngLat([cafe.lng, cafe.lat])
      .addTo(map);
    cafeMarkers.push(marker);   // ✚ keep a list so the editor can remove them all later

    cafe.markerEl = box;   // ★ remember this cafe's marker so we can highlight it later
  });

  setStatus(`${CAFES.length} cafes loaded. Locating you…`);
}

// ---------- 4. Find where you are ----------
function findMe() {
  if (!navigator.geolocation) {
    setStatus("This browser can't share your location.");
    return;
  }

  setStatus("Scanning for your position…");

  navigator.geolocation.getCurrentPosition(
    (position) => {
      myLocation = { lat: position.coords.latitude, lng: position.coords.longitude };
      const me = [myLocation.lng, myLocation.lat];

      // Create the "you are here" dot the first time; just move it on later scans
      if (!meMarker) {
        const meDot = document.createElement("div");
        meDot.className = "me-marker";
        meMarker = new maplibregl.Marker({ element: meDot }).setLngLat(me).addTo(map);
      } else {
        meMarker.setLngLat(me);
      }

      // ★ Lock onto the nearest cafe (first item after sorting)
      hudReady = true;
      const ranked = rankCafes();
      if (ranked.length > 0) lockOnto(ranked[0]);
      else renderNoMatches();   // ▲ every cafe is filtered out
    },
    (error) => {
      // Still show the HUD, just without distances
      hudReady = true;
      const ranked = rankCafes();
      if (ranked.length > 0) lockOnto(ranked[0]);
      else renderNoMatches();
      setStatus("Location unavailable: " + error.message);
    },
    { enableHighAccuracy: true, timeout: 15000 }
  );
}

// ---------- ★ 5. Distance maths ----------
// Straight-line distance between two points on Earth, in metres.
// This is the "haversine formula". You don't need to memorise it. Think of it as
// Pythagoras adjusted for the Earth being a ball, not a flat sheet.
function distanceMetres(a, b) {
  const R = 6371000;                          // Earth's radius in metres
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

// 850 → "850 m", 2340 → "2.3 km"
function formatDistance(metres) {
  if (metres == null) return "—";
  return metres < 1000 ? Math.round(metres) + " m" : (metres / 1000).toFixed(1) + " km";
}

// ◆ Travel time in minutes = distance (km) ÷ speed (km/h) × 60
function minutesAt(metres, speedKmh) {
  return (metres / 1000 / speedKmh) * 60;
}

// ◆ Walking estimate → { metres, minutes }
function walkEstimate(straightMetres) {
  const metres = straightMetres * ASSUMPTIONS.walkDetourFactor;
  const minutes = minutesAt(metres, ASSUMPTIONS.walkSpeedKmh);
  return { metres, minutes: Math.max(1, Math.round(minutes)) };   // never show "0 min"
}

// ◆ Driving estimate → { metres, minutes }
function driveEstimate(straightMetres) {
  const metres = straightMetres * ASSUMPTIONS.driveDetourFactor;
  const minutes = minutesAt(metres, ASSUMPTIONS.driveSpeedKmh) + ASSUMPTIONS.driveOverheadMin;
  return { metres, minutes: Math.round(minutes) };
}

// ◆ Compass bearing from you to the cafe, in degrees (0 = north, 90 = east, ...)
function bearingDegrees(from, to) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const φ1 = toRad(from.lat), φ2 = toRad(to.lat);
  const Δλ = toRad(to.lng - from.lng);
  const y = Math.sin(Δλ) * Math.cos(φ2);
  const x = Math.cos(φ1) * Math.sin(φ2) - Math.sin(φ1) * Math.cos(φ2) * Math.cos(Δλ);
  const degrees = (Math.atan2(y, x) * 180) / Math.PI;
  return (degrees + 360) % 360;   // turn -90 into 270, etc.
}

// ◆ 42 → "NE 42°". Splits the circle into 8 slices of 45° each.
function compassLabel(degrees) {
  const points = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  return points[Math.round(degrees / 45) % 8] + " " + Math.round(degrees) + "°";
}

// Give every cafe a .distance, then return a SORTED COPY, nearest first.
// Like adding a "Distance" column in Excel, then Sort Smallest → Largest.
// ▲ Now only ranks cafes that pass the filters (like ranking a FILTERED Excel table).
function rankCafes() {
  const list = visibleCafes();
  list.forEach((cafe) => {
    cafe.distance = myLocation ? distanceMetres(myLocation, cafe) : null;
  });
  if (!myLocation) return list;
  return list.sort((a, b) => a.distance - b.distance);
}

// ---------- ★ 6. Lock onto a cafe ----------
function lockOnto(cafe) {
  targetCafe = cafe;

  // Highlight this cafe's marker, un-highlight all others
  CAFES.forEach((c) => c.markerEl.classList.toggle("locked", c === cafe));

  // ● FIX: draw the panel FIRST, so hudPadding() measures the panel at its real size.
  //   (Before, the camera was positioned using the OLD panel's height.)
  renderHUD();
  SOUNDS.lock();   // ● beep-beep

  if (myLocation) {
    // Draw the targeting line from you → cafe
    map.getSource("target-line").setData({
      type: "Feature",
      geometry: { type: "LineString", coordinates: [[myLocation.lng, myLocation.lat], [cafe.lng, cafe.lat]] },
    });

    // Move the camera so BOTH you and the cafe are on screen, clear of the HUD panel
    map.fitBounds(
      [
        [Math.min(myLocation.lng, cafe.lng), Math.min(myLocation.lat, cafe.lat)],  // south-west corner
        [Math.max(myLocation.lng, cafe.lng), Math.max(myLocation.lat, cafe.lat)],  // north-east corner
      ],
      { padding: hudPadding(), maxZoom: 17, duration: 2500 }
    );
  } else {
    map.flyTo({ center: [cafe.lng, cafe.lat], zoom: 16, padding: hudPadding(), duration: 2500 });
  }

  setStatus("Target locked: " + cafe.name);
}

// How much empty space to leave around the edges so the HUD doesn't cover the map view.
function hudPadding() {
  const hud = document.getElementById("hud-bottom");
  if (window.innerWidth >= 800) {
    return { top: 130, bottom: 60, left: hud.offsetWidth + 50, right: 60 };   // Mac: panel on the left
  }
  return { top: 130, bottom: hud.offsetHeight + 30, left: 40, right: 40 };    // iPhone: panel at bottom
  // (top is 130 now, not 90, to leave room for the ▲ filter chips)
}

// ---------- ★ 7. Draw the HUD panel ----------
function renderHUD() {
  const t = targetCafe;
  const others = rankCafes().filter((c) => c !== t).slice(0, 4);   // next 4 nearest, excluding target

  // ◆ Work out the estimates (only possible if we know where you are)
  let bearing = "—", walkText = "—", driveText = "—";
  if (myLocation) {
    const walk = walkEstimate(t.distance);
    const drive = driveEstimate(t.distance);
    bearing = compassLabel(bearingDegrees(myLocation, t));
    walkText = `~${walk.minutes} min<small>${formatDistance(walk.metres)}</small>`;
    driveText = `~${drive.minutes} min<small>${formatDistance(drive.metres)}</small>`;
  }

  // Build the panel's HTML as one big piece of text.
  // `backticks` let us drop values in with ${...}, like ="Text "&A1 in Excel.
  // ✦ On iPhone the panel has two states: COLLAPSED (just the essentials) and EXPANDED.
  //   Anything with class="more" is hidden while collapsed (see style.css).
  //   The order is: essentials first, then the extra details underneath.
  document.getElementById("panel").innerHTML = `
    <div class="grab" id="grab"></div>

    <div class="hud-label blink more">TARGET LOCKED</div>
    <div class="target-name">${t.name} <span class="target-rating more">★ ${t.rating}</span></div>
    <div class="open-status ${openStatus(t).state}">${openStatus(t).label}</div>
    <div class="target-tags">${t.tags.map((tag) => `<span class="tag">${tag}</span>`).join("")}</div>

    <div class="hud-buttons">
      <a class="nav-btn" href="${googleMapsLink(t, "walking")}" target="_blank" rel="noopener">▶ WALK</a>
      <a class="nav-btn" href="${googleMapsLink(t, "driving")}" target="_blank" rel="noopener">▶ DRIVE</a>
      <button class="scan-btn" id="rescan" title="Rescan">⟲</button>
    </div>

    <div class="more">
      ${
        // ● Photo, only if the cafe has one. If the file can't be found, "onerror" removes the box.
        (t._localPhoto || t.photo)
          ? `<div class="target-photo"><img src="${t._localPhoto || t.photo}" alt="" onerror="this.parentElement.remove()"></div>`
          : ""
      }
      <div class="target-stats">
        <div><span>DISTANCE</span>${formatDistance(t.distance)}</div>
        <div><span>BEARING</span>${bearing}</div>
        <div><span>WALK (EST.)</span>${walkText}</div>
        <div><span>DRIVE (EST.)</span>${driveText}</div>
      </div>
      <div class="target-notes">${t.notes}</div>
      <button class="edit-btn" id="edit-cafe">✎ EDIT CAFE</button>

      <div class="hud-label">NEXT NEAREST</div>
      <ol class="nearby">
        ${others
          .map(
            (c) => `<li data-index="${CAFES.indexOf(c)}" class="${openStatus(c).state}">
                      <span class="n-name">${c.name}</span>
                      <span class="n-dist">${formatDistance(c.distance)}${
                        myLocation ? " · " + walkEstimate(c.distance).minutes + " min walk" : ""
                      }</span>
                    </li>`
          )
          .join("")}
      </ol>
      <button class="all-btn" id="all-cafes">☰ ALL CAFES</button>
    </div>
  `;

  // ✦ Tapping the grab handle toggles open/closed
  document.getElementById("grab").addEventListener("click", () => setPanelExpanded(!panelExpanded));

  // Make the new buttons/list items respond to taps
  document.getElementById("rescan").addEventListener("click", findMe);
  // ✚ EDIT opens the editor (from editor.js) for this cafe
  document.getElementById("edit-cafe").addEventListener("click", () => openEditor(t));
  // ☰ ALL CAFES opens the cafe list (from list.js)
  document.getElementById("all-cafes").addEventListener("click", openCafeList);
  document.querySelectorAll(".nearby li").forEach((li) => {
    li.addEventListener("click", () => {
      setPanelExpanded(false);   // ✦ fold the panel away so you can see the map fly to it
      lockOnto(CAFES[li.dataset.index]);
    });
  });
}

// ---------- ★ 8. Google Maps link ----------
// Google's official link format. On iPhone it opens the Google Maps app if installed.
// ◆ "mode" is now an input: "walking" or "driving" (Google also accepts "transit" and "bicycling")
function googleMapsLink(cafe, mode) {
  return `https://www.google.com/maps/dir/?api=1&destination=${cafe.lat},${cafe.lng}&travelmode=${mode}`;
}

// =====================================================================
// ▲ LESSON 4: OPENING HOURS + FILTERS
// =====================================================================

// ---------- ▲ 9. Is it open right now? ----------
// JavaScript numbers the days 0–6 starting from Sunday, so this list maps 0 → "sun", 1 → "mon", ...
const DAY_KEYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

// "08:30" → 510 (minutes since midnight). Turning times into plain numbers makes comparing easy.
function toMinutes(hhmm) {
  const [h, m] = hhmm.trim().split(":").map(Number);
  return h * 60 + m;
}

// 510 → "08:30"
function fromMinutes(mins) {
  const h = String(Math.floor(mins / 60) % 24).padStart(2, "0");
  const m = String(mins % 60).padStart(2, "0");
  return h + ":" + m;
}

// Returns { state: "open" | "closed" | "unknown", label: "OPEN · CLOSES 18:00" }
function openStatus(cafe, now = new Date()) {
  const hours = cafe.hours || {};
  const todayKey = DAY_KEYS[now.getDay()];

  // Use today's specific hours if given (e.g. sun: "closed"), otherwise the "daily" default
  const today = todayKey in hours ? hours[todayKey] : hours.daily;

  if (today === undefined) return { state: "unknown", label: "HOURS UNKNOWN" };
  if (!today || today.toLowerCase() === "closed") return { state: "closed", label: "CLOSED TODAY" };

  const nowMins = now.getHours() * 60 + now.getMinutes();

  // "08:00-12:00, 14:00-18:00" → [[480, 720], [840, 1080]]  (supports a lunch break)
  const ranges = today.split(",").map((range) => range.split("-").map(toMinutes));

  for (const [open, close] of ranges) {
    const overnight = close <= open;   // e.g. "18:00-02:00" runs past midnight
    const isOpen = overnight
      ? nowMins >= open || nowMins < close
      : nowMins >= open && nowMins < close;
    if (isOpen) return { state: "open", label: "OPEN · CLOSES " + fromMinutes(close) };
  }

  // Closed right now: does it open again later today?
  const laterOpenings = ranges.map((r) => r[0]).filter((open) => open > nowMins);
  if (laterOpenings.length > 0) {
    return { state: "closed", label: "CLOSED · OPENS " + fromMinutes(Math.min(...laterOpenings)) };
  }
  return { state: "closed", label: "CLOSED · DONE FOR TODAY" };
}

// ---------- ▲ 10. Filters ----------
// Does this cafe pass ALL the switched-on filters?
// (Tags combine with AND: "quiet" + "wifi" means a cafe must have BOTH.)
function passesFilters(cafe) {
  for (const tag of activeTags) {
    if (!cafe.tags.includes(tag)) return false;
  }
  if (openNowOnly && openStatus(cafe).state !== "open") return false;
  return true;
}

function visibleCafes() {
  return CAFES.filter(passesFilters);
}

// Build the chip row ONCE. Afterwards we only switch chips on/off (see updateFilterBar).
function buildFilterBar() {
  // Collect every tag used by any cafe, remove duplicates, sort A→Z.
  // Like copying a column in Excel → Remove Duplicates → Sort.
  const allTags = [...new Set(CAFES.flatMap((c) => c.tags))].sort();

  const bar = document.getElementById("filters");
  bar.innerHTML =
    `<button class="chip" data-open="1">◉ OPEN NOW</button>` +
    allTags.map((tag) => `<button class="chip" data-tag="${tag}">${tag}</button>`).join("") +
    `<span class="filter-count" id="filter-count"></span>`;

  bar.querySelectorAll(".chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      if (chip.dataset.open) {
        openNowOnly = !openNowOnly;                    // "!" flips true ↔ false
      } else {
        const tag = chip.dataset.tag;
        activeTags.has(tag) ? activeTags.delete(tag) : activeTags.add(tag);   // toggle
      }
      SOUNDS.tick();   // ●
      applyFilters();
    });
  });
  updateFilterBar();
}

// Light up the chips that are on, and update the "3/12" counter
function updateFilterBar() {
  document.querySelectorAll("#filters .chip").forEach((chip) => {
    const on = chip.dataset.open ? openNowOnly : activeTags.has(chip.dataset.tag);
    chip.classList.toggle("on", on);
  });
  document.getElementById("filter-count").textContent = `${visibleCafes().length}/${CAFES.length}`;
}

// Show/hide each marker, and dim the closed ones
function refreshMarkers() {
  CAFES.forEach((cafe) => {
    cafe.markerEl.style.display = passesFilters(cafe) ? "" : "none";
    cafe.markerEl.classList.toggle("closed", openStatus(cafe).state === "closed");
  });
}

// Run after ANY filter change (and once a minute)
function applyFilters() {
  refreshMarkers();
  updateFilterBar();
  if (!hudReady) return;   // still waiting for your location: don't touch the camera yet

  const ranked = rankCafes();
  if (ranked.length === 0) {
    renderNoMatches();
  } else if (!targetCafe || !passesFilters(targetCafe)) {
    lockOnto(ranked[0]);   // the current target got filtered out → lock onto the nearest that's left
  } else {
    renderHUD();           // target still valid → just refresh the numbers, no camera move
  }
}

// What the panel shows when nothing matches
function renderNoMatches() {
  targetCafe = null;
  CAFES.forEach((c) => c.markerEl.classList.remove("locked"));
  map.getSource("target-line").setData({ type: "FeatureCollection", features: [] });

  document.getElementById("panel").innerHTML = `
    <div class="hud-label">SCAN COMPLETE</div>
    <div class="target-name">NO CAFES MATCH</div>
    <div class="target-notes">Try switching off a filter.</div>
    <div class="hud-buttons"><button class="nav-btn" id="clear-filters">CLEAR FILTERS</button></div>
  `;
  document.getElementById("clear-filters").addEventListener("click", () => {
    activeTags.clear();
    openNowOnly = false;
    applyFilters();
  });
  setStatus("No cafes match the current filters");
}

// =====================================================================
// ● LESSON 5: SOUND + BOOT SCREEN
// =====================================================================

// ---------- ● 11. Sound, made from scratch ----------
// Instead of downloading sound files, we generate tones with the browser's built-in
// synthesiser (the "Web Audio API"). Think of it as a tiny keyboard in code:
// an OSCILLATOR makes the note, a GAIN knob controls the volume.
//
// Browsers (iPhones especially) refuse to play any sound until you've TAPPED the page.
// That's why the boot screen says "TAP TO INITIALISE": the tap unlocks audio.
let audioCtx = null;

function unlockAudio() {
  if (!SETTINGS.sound) return;
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  if (audioCtx.state === "suspended") audioCtx.resume();
}

// Play one note.
//   freq     = pitch in Hz (440 = the A above middle C; higher number = higher pitch)
//   delay    = seconds to wait before starting
//   duration = how long it lasts, in seconds
//   options  = { type: "sine" | "triangle" | "square", to: end pitch for a sweep, vol: loudness multiplier }
function tone(freq, delay, duration, options = {}) {
  if (!audioCtx || !SETTINGS.sound) return;
  const { type = "sine", to = null, vol = 1 } = options;
  const t0 = audioCtx.currentTime + delay;

  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (to) osc.frequency.exponentialRampToValueAtTime(to, t0 + duration);   // slide the pitch

  // Volume "envelope": fade in quickly, fade out smoothly (avoids clicking sounds)
  const peak = SETTINGS.volume * vol;
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(peak, t0 + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

  osc.connect(gain).connect(audioCtx.destination);   // oscillator → volume knob → speakers
  osc.start(t0);
  osc.stop(t0 + duration + 0.05);
}

// The app's sound effects, each built from a few notes
const SOUNDS = {
  boot() {
    tone(180, 0, 1.1, { type: "triangle", to: 1200 });   // rising power-up sweep
    tone(660, 1.15, 0.9, { vol: 0.6 });                  // then a chord: three notes together
    tone(880, 1.15, 0.9, { vol: 0.5 });
    tone(1320, 1.15, 0.9, { vol: 0.3 });
  },
  lock() {
    tone(1400, 0, 0.07, { type: "square", vol: 0.35 });  // beep
    tone(1900, 0.1, 0.1, { type: "square", vol: 0.35 }); // beep (higher)
  },
  tick() {
    tone(2600, 0, 0.03, { type: "square", vol: 0.25 });  // tiny click
  },
};

// ---------- ● 12. Boot screen ----------
function runBoot() {
  const boot = document.getElementById("boot");

  // Boot screen switched off in SETTINGS → remove it, and unlock audio on your first tap anywhere
  if (!SETTINGS.bootScreen) {
    boot.remove();
    document.addEventListener("pointerdown", unlockAudio, { once: true });
    bootDone = true;
    maybeStart();
    return;
  }

  // { once: true } = this only works on the FIRST tap
  boot.addEventListener("click", () => {
    unlockAudio();
    SOUNDS.boot();
    boot.classList.add("running");   // CSS speeds up the rings and brightens the core

    const lines = [
      "INITIALISING SYSTEMS",
      "LOADING SINGAPORE MAP DATA",
      `${CAFES.length} CAFES IN DATABASE`,
      "SYSTEM ONLINE",
      "GOOD DAY, SIR"
    ];
    const log = document.getElementById("boot-log");
    const gap = 350;   // milliseconds between lines

    // setTimeout(doThis, ms) = "do this after ms milliseconds".
    // Line 0 at 200 ms, line 1 at 550 ms, line 2 at 900 ms...
    lines.forEach((line, i) => {
      setTimeout(() => {
        log.insertAdjacentHTML("beforeend", `<div>&gt; ${line}</div>`);
      }, 200 + gap * i);
    });

    const finish = 200 + gap * lines.length + 500;
    setTimeout(() => {
      boot.classList.add("done");   // CSS fades it out
      bootDone = true;
      maybeStart();
    }, finish);
    setTimeout(() => boot.remove(), finish + 900);   // remove it completely after the fade
  }, { once: true });
}

// Start looking for you only when BOTH the map and the boot screen are ready
function maybeStart() {
  if (mapLoaded && bootDone && !started) {
    started = true;
    findMe();
  }
}

runBoot();

// =====================================================================
// ✦ SWIPEABLE PANEL (iPhone)
// =====================================================================
// On a Mac (wide screen) the panel is always fully open; style.css ignores "collapsed" there.
let panelExpanded = false;

function setPanelExpanded(expanded) {
  panelExpanded = expanded;
  const panel = document.getElementById("panel");
  panel.classList.toggle("collapsed", !expanded);
  if (!expanded) panel.scrollTop = 0;   // back to the top when folding away
}

// Swipe detection: note where your finger STARTS, compare with where it ENDS.
//   Finger moved up by more than 30 px   → expand
//   Finger moved down by more than 30 px → collapse
//   (Only collapse if the list is scrolled to the top, otherwise you're just scrolling the list.)
function setupSwipe() {
  const panel = document.getElementById("panel");
  let startY = null;
  let startScroll = 0;

  panel.addEventListener("touchstart", (e) => {
    startY = e.touches[0].clientY;
    startScroll = panel.scrollTop;
  }, { passive: true });

  panel.addEventListener("touchend", (e) => {
    if (startY === null) return;
    const dy = e.changedTouches[0].clientY - startY;   // negative = finger moved UP
    if (dy < -30 && !panelExpanded) setPanelExpanded(true);
    else if (dy > 30 && panelExpanded && startScroll <= 0) setPanelExpanded(false);
    startY = null;
  });
}

setPanelExpanded(false);
setupSwipe();
