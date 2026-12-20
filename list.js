/*
  list.js = THE CAFE LIST.
  A screen listing every cafe you've added, grouped into fold-out regions
  (North East, North, West, East, Central, South, CBD), with a search box and a sort switch.
  Tapping a cafe closes the list and locks Jarvis onto it.

  Opens from:  the ☰ button (top right, next to + and ⚙)
               the "☰ ALL CAFES" button in the HUD panel (swipe the panel up to see it)
  Uses:        regionOfCafe() from regions.js, and openStatus(), lockOnto() etc. from app.js
*/

// What the list remembers while it's open (and between openings, until the app is closed)
const cafeList = {
  open: false,
  search: "",
  sort: readSort(),             // "nearest" | "rating" | "az"
  expanded: new Set(),          // which regions are unfolded, e.g. {"cbd", "south"}
};

// Remember your sort choice on this device
function readSort() {
  try { return localStorage.getItem("jarvis.listSort") || "nearest"; } catch { return "nearest"; }
}
function saveSort(sort) {
  try { localStorage.setItem("jarvis.listSort", sort); } catch { /* not remembered; fine */ }
}

// ---------- Open / close ----------
function openCafeList() {
  cafeList.open = true;
  document.body.classList.add("listing");
  renderCafeList();
  const box = document.getElementById("cl-search");
  if (box && window.innerWidth >= 800) box.focus();   // on a phone, don't pop the keyboard up straight away
}

function closeCafeList() {
  cafeList.open = false;
  document.body.classList.remove("listing");
  const el = document.getElementById("cafe-list");
  if (el) el.hidden = true;
}

// The list's container, created on first use
function listSheet() {
  let el = document.getElementById("cafe-list");
  if (!el) {
    el = document.createElement("div");
    el.id = "cafe-list";
    document.body.appendChild(el);
    attachSwipeBack(el, closeCafeList);   // swipe right = close the list (from editor.js)
  }
  el.hidden = false;
  return el;
}

// ---------- Sorting ----------
function sortCafes(list) {
  const byName = (a, b) => a.name.localeCompare(b.name);
  const sort = cafeList.sort === "nearest" && !myLocation ? "az" : cafeList.sort;   // no location → A–Z

  if (sort === "nearest") {
    list.forEach((c) => (c.distance = distanceMetres(myLocation, c)));
    return list.sort((a, b) => a.distance - b.distance);
  }
  if (sort === "rating") {
    // Highest first; unrated cafes go to the bottom; ties sorted A–Z
    return list.sort((a, b) => (b.rating ?? -1) - (a.rating ?? -1) || byName(a, b));
  }
  return list.sort(byName);
}

// ---------- Search ----------
// Matches part of the name or any tag, ignoring capitals: "kin" finds "Kings Cart"
function matchesSearch(cafe) {
  const q = cafeList.search.trim().toLowerCase();
  if (!q) return true;
  return cafe.name.toLowerCase().includes(q) || (cafe.tags || []).some((t) => t.includes(q));
}

// ---------- Drawing the list ----------
function renderCafeList() {
  const el = listSheet();
  const searching = cafeList.search.trim() !== "";
  const matches = CAFES.filter(matchesSearch);

  // Group cafes by region, like a pivot table: region → list of cafes
  const groups = {};
  REGIONS.forEach((r) => (groups[r.key] = []));
  const unknown = [];
  matches.forEach((cafe) => {
    const region = regionOfCafe(cafe);
    if (region) groups[region.key].push(cafe);
    else unknown.push(cafe);
  });

  const sortButton = (key, label) =>
    `<button class="cl-sort-btn ${cafeList.sort === key ? "on" : ""}" data-sort="${key}"
       ${key === "nearest" && !myLocation ? 'disabled title="Needs your location"' : ""}>${label}</button>`;

  const sections = REGIONS.map((r) => regionSection(r.key, r.name, groups[r.key], searching)).join("") +
    (unknown.length ? regionSection("unknown", "Outside Singapore?", unknown, searching) : "");

  el.innerHTML = `
    <div class="ed-head"><span>☰ ALL CAFES · ${CAFES.length}</span><button class="ed-x" id="cl-close">✕</button></div>

    <div class="cl-tools">
      <input id="cl-search" type="search" placeholder="Search name or tag" value="${esc(cafeList.search)}"
             autocomplete="off" enterkeyhint="search">
      <div class="cl-sort">
        ${sortButton("nearest", "NEAREST")}${sortButton("rating", "RATING")}${sortButton("az", "A–Z")}
      </div>
    </div>

    ${searching && matches.length === 0 ? `<div class="ed-msg">No cafes match "${esc(cafeList.search)}".</div>` : ""}
    <div class="cl-regions">${sections}</div>
  `;

  // --- wire up ---
  el.querySelector("#cl-close").addEventListener("click", closeCafeList);

  const search = el.querySelector("#cl-search");
  search.addEventListener("input", () => {
    cafeList.search = search.value;
    const pos = search.selectionStart;
    renderCafeList();
    // re-drawing replaces the search box, so put the cursor back where it was
    const again = document.getElementById("cl-search");
    again.focus();
    again.setSelectionRange(pos, pos);
  });

  el.querySelectorAll(".cl-sort-btn").forEach((btn) =>
    btn.addEventListener("click", () => {
      cafeList.sort = btn.dataset.sort;
      saveSort(cafeList.sort);
      renderCafeList();
    })
  );

  el.querySelectorAll(".cl-region-head").forEach((head) =>
    head.addEventListener("click", () => {
      const key = head.dataset.region;
      cafeList.expanded.has(key) ? cafeList.expanded.delete(key) : cafeList.expanded.add(key);
      renderCafeList();
    })
  );

  el.querySelectorAll(".cl-row").forEach((row) =>
    row.addEventListener("click", () => goToCafe(CAFES[row.dataset.index]))
  );
}

// One fold-out region: a header with a count, and (if unfolded) its cafes
function regionSection(key, name, cafes, searching) {
  const count = cafes.length;
  // While searching, regions with matches open by themselves so you can see the results
  const isOpen = count > 0 && (searching || cafeList.expanded.has(key));

  const rows = isOpen ? sortCafes(cafes).map(cafeRow).join("") : "";
  return `
    <div class="cl-region ${count === 0 ? "empty" : ""}">
      <button class="cl-region-head" data-region="${key}" ${count === 0 ? "disabled" : ""}>
        <span class="cl-chevron">${isOpen ? "▾" : "▸"}</span>
        <span class="cl-region-name">${esc(name)}</span>
        <span class="cl-count">${count}</span>
      </button>
      ${rows ? `<div class="cl-rows">${rows}</div>` : ""}
    </div>`;
}

// One cafe row: photo · name · open/closed · rating + tags
function cafeRow(cafe) {
  const status = openStatus(cafe);
  const photo = cafe._localPhoto || cafe.photo;
  const rating = cafe.rating != null ? `★ ${cafe.rating}` : "";
  const tags = (cafe.tags || []).map((t) => t.toUpperCase()).join(" · ");
  const meta = [rating, tags].filter(Boolean).join(" · ");

  return `
    <button class="cl-row" data-index="${CAFES.indexOf(cafe)}">
      ${photo ? `<img class="cl-thumb" src="${esc(photo)}" alt="" onerror="this.remove()">` : ""}
      <span class="cl-info">
        <span class="cl-name">${esc(cafe.name)}</span>
        <span class="cl-status ${status.state}">${status.label}</span>
        ${meta ? `<span class="cl-meta">${esc(meta)}</span>` : ""}
      </span>
      <span class="cl-go">›</span>
    </button>`;
}

// ---------- Tapping a cafe ----------
function goToCafe(cafe) {
  closeCafeList();
  // If a filter chip would hide this cafe, switch the filters off so you can see it
  if (!passesFilters(cafe)) {
    activeTags.clear();
    openNowOnly = false;
    refreshMarkers();
    updateFilterBar();
  }
  hudReady = true;
  setPanelExpanded(false);
  lockOnto(cafe);
}

// ---------- The ☰ button in the top-right toolbar ----------
function addListButton() {
  const bar = document.getElementById("tools");
  if (!bar || document.getElementById("tool-list")) return;
  bar.insertAdjacentHTML("afterbegin", `<button class="tool" id="tool-list" title="All cafes">☰</button>`);
  document.getElementById("tool-list").addEventListener("click", openCafeList);
}

addListButton();
