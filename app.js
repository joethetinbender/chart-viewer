// Spot Chart: GPX spots on a NOAA chart. Build number below; bump it every release (YYYY.MM.DD.n).
{
const BUILD = '2026.12.08.4';
// NOAA Chart Display Service (ENC drawn like a paper chart), asked for one square at a time.
// Its cached tile path answers 400/404, so each piece is drawn by its export call. Depths in feet (DisplayDepthUnits 2).
const CHART = 'https://gis.charttools.noaa.gov/arcgis/rest/services/MCS/NOAAChartDisplay/MapServer/exts/MaritimeChartService/MapServer/export';
const PX = (window.devicePixelRatio || 1) > 1.5 ? 512 : 256;
const DISPLAY = encodeURIComponent(JSON.stringify({ECDISParameters: {version: '10.9', DynamicParameters: {Parameter: [{name: 'DisplayDepthUnits', value: 2}]}}}));
const WORLD = 20037508.342789244;
function tileUrl(z, x, y) {
  const size = 2 * WORLD / 2 ** z;
  const x0 = -WORLD + x * size, y1 = WORLD - y * size;
  const b = [x0, y1 - size, x0 + size, y1].map(v => v.toFixed(2)).join(',');
  return `${CHART}?bbox=${b}&bboxSR=3857&imageSR=3857&size=${PX},${PX}&format=png&transparent=false&f=image&display_params=${DISPLAY}`;
}
const TILE_CACHE = 'cv-tiles-v1';
const KEY_FILES = 'spotChart.files', KEY_HOME = 'spotChart.home', KEY_VIEW = 'spotChart.view', KEY_UI = 'spotChart.ui';
const MINE = 'mine';
const TYPES = {
  wreck: {label: 'Wrecks', one: 'Wreck', color: 'var(--wreck)', hex: '#c0392b'},
  reef:  {label: 'Reefs', one: 'Artificial reef', color: 'var(--reef)', hex: '#8e44ad'},
  ledge: {label: 'Ledges', one: 'Ledge', color: 'var(--ledge)', hex: '#1f78c8'},
  other: {label: 'Other', one: 'Spot', color: 'var(--other)', hex: '#e67e22'},
};

// ---------- small helpers ----------
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
let toastT;
function toast(msg, ms = 2600) { const t = $('toast'); t.textContent = msg; t.style.display = 'block'; clearTimeout(toastT); toastT = setTimeout(() => t.style.display = 'none', ms); }
function load(key, dflt) { try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : dflt; } catch { return dflt; } }
function save(key, v) { try { localStorage.setItem(key, JSON.stringify(v)); return true; } catch { toast('Could not save on this phone (storage full or blocked).', 4000); return false; } }
const R_NM = 3440.065;
const rad = d => d * Math.PI / 180, deg = r => r * 180 / Math.PI;
function distNm(a, b) {
  const dLat = rad(b.lat - a.lat), dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R_NM * Math.asin(Math.min(1, Math.sqrt(h)));
}
function bearing(a, b) {
  const y = Math.sin(rad(b.lon - a.lon)) * Math.cos(rad(b.lat));
  const x = Math.cos(rad(a.lat)) * Math.sin(rad(b.lat)) - Math.sin(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.cos(rad(b.lon - a.lon));
  return (deg(Math.atan2(y, x)) + 360) % 360;
}
const fmtNm = n => n < 10 ? n.toFixed(2) + ' nm' : n.toFixed(1) + ' nm';
const fmtBrg = b => String(Math.round(b) % 360).padStart(3, '0') + '°T';
function ddm(v, pos, neg) {
  const h = v >= 0 ? pos : neg, a = Math.abs(v), d = Math.floor(a);
  let m = (a - d) * 60; let dd = d;
  if (+m.toFixed(3) >= 60) { m = 0; dd++; }
  return `${dd}° ${m.toFixed(3).padStart(6, '0')}' ${h}`;
}
const fmtPos = p => `${ddm(p.lat, 'N', 'S')}  ${ddm(p.lon, 'E', 'W')}`;
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

// ---------- GPX in and out ----------
function kindOf(type, sym, name) {
  const s = `${type || ''} ${sym || ''}`.toLowerCase();
  if (/wreck/.test(s)) return 'wreck';
  if (/reef/.test(s)) return 'reef';
  if (/ledge|ridge|fish|bottom|rock/.test(s)) return 'ledge';
  if (/wreck/i.test(name || '')) return 'wreck';
  return 'other';
}
function depthOf(cmt, name, desc, ele) {
  for (const s of [cmt, name, desc]) {
    const m = /(\d{1,5})(?:\s*[-–]\s*(\d{1,5}))?\s*(?:ft|feet|')\b/i.exec(s || '');
    if (m) return {d: +m[1], d2: m[2] ? +m[2] : null};
  }
  if (ele != null && isFinite(ele) && ele < 0) return {d: Math.round(-ele * 3.28084), d2: null};
  return {d: null, d2: null};
}
function parseGpx(text, fileName) {
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  if (doc.querySelector('parsererror')) throw new Error('This file is not a GPX file I can read.');
  const kid = (el, n) => { const c = [...el.children].find(x => x.localName === n); return c ? c.textContent.trim() : ''; };
  const all = n => [...doc.getElementsByTagNameNS('*', n)];
  const points = all('wpt').map(w => {
    const lat = parseFloat(w.getAttribute('lat')), lon = parseFloat(w.getAttribute('lon'));
    if (!isFinite(lat) || !isFinite(lon)) return null;
    const name = kid(w, 'name'), cmt = kid(w, 'cmt'), desc = kid(w, 'desc'), sym = kid(w, 'sym'), type = kid(w, 'type');
    const ele = kid(w, 'ele') ? parseFloat(kid(w, 'ele')) : null;
    const {d, d2} = depthOf(cmt, name, desc, ele);
    return {id: uid(), lat, lon, name: name || 'Spot', cmt, desc, sym, type, kind: kindOf(type, sym, name), depth: d, depth2: d2};
  }).filter(Boolean);
  const lines = [];
  for (const seg of all('trkseg')) lines.push([...seg.children].filter(c => c.localName === 'trkpt').map(p => [+p.getAttribute('lat'), +p.getAttribute('lon')]));
  for (const rte of all('rte')) lines.push([...rte.children].filter(c => c.localName === 'rtept').map(p => [+p.getAttribute('lat'), +p.getAttribute('lon')]));
  const tracks = lines.map(l => l.filter(p => isFinite(p[0]) && isFinite(p[1]))).filter(l => l.length > 1);
  const metaName = doc.querySelector('metadata > name')?.textContent?.trim();
  if (!points.length && !tracks.length) throw new Error('No spots or tracks found in this file.');
  return {id: uid(), name: fileName || metaName || 'GPX file', added: Date.now(), visible: true, points, tracks};
}
function toGpx(file) {
  const x = s => esc(s);
  const w = file.points.map(p => {
    const typeName = p.type || TYPES[p.kind].one.toLowerCase();
    const sym = p.sym || {wreck: 'Shipwreck', reef: 'Reef', ledge: 'Fish'}[p.kind] || 'Waypoint';
    const cmt = p.cmt || [p.name, p.depth != null ? `${p.depth}${p.depth2 ? '-' + p.depth2 : ''} ft` : ''].filter(Boolean).join(' ');
    return `<wpt lat="${p.lat.toFixed(6)}" lon="${p.lon.toFixed(6)}">${p.time ? `<time>${x(p.time)}</time>` : ''}<name>${x(p.name)}</name><cmt>${x(cmt)}</cmt>${p.desc ? `<desc>${x(p.desc)}</desc>` : ''}<sym>${x(sym)}</sym><type>${x(typeName)}</type></wpt>`;
  }).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Spot Chart" xmlns="http://www.topografix.com/GPX/1/1">\n<metadata><name>${x(file.name)}</name><time>${new Date().toISOString()}</time></metadata>\n${w}\n</gpx>\n`;
}

// ---------- state ----------
let files = load(KEY_FILES, []);
let home = load(KEY_HOME, null);
const ui = Object.assign({kinds: {wreck: true, reef: true, ledge: true, other: true}, sort: 'depth', q: '', dmin: '', dmax: '', zoomMax: 14}, load(KEY_UI, {}));
let selected = null;        // {fileId, id}
let fix = null;             // last GPS {lat, lon, acc, sog, cog}
let goTo = null;            // spot we are heading to
const saveFiles = () => save(KEY_FILES, files);
const saveUi = () => save(KEY_UI, {kinds: ui.kinds, sort: ui.sort, zoomMax: ui.zoomMax});
const allPoints = () => files.filter(f => f.visible).flatMap(f => f.points.map(p => ({...p, fileId: f.id, fileName: f.name})));
const findPoint = s => { const f = files.find(f => f.id === s?.fileId); const p = f?.points.find(p => p.id === s.id); return p ? {...p, fileId: f.id, fileName: f.name} : null; };
const origin = () => fix ? {lat: fix.lat, lon: fix.lon, what: 'boat'} : home ? {lat: home.lat, lon: home.lon, what: 'home'} : null;

// ---------- the chart ----------
const barFit = () => document.documentElement.style.setProperty('--barH', $('bar').getBoundingClientRect().height + 'px');
barFit(); new ResizeObserver(() => { barFit(); map?.invalidateSize?.(); }).observe($('bar'));
const v0 = load(KEY_VIEW, null);
const map = L.map('map', {zoomControl: false, worldCopyJump: true, tap: true, attributionControl: false}).setView(v0 ? [v0.lat, v0.lon] : [28.42, -80.35], v0 ? v0.z : 9);
L.control.zoom({position: 'bottomright'}).addTo(map);
L.control.attribution({prefix: false}).addTo(map);
L.control.scale({position: 'bottomleft', metric: false, imperial: true, maxWidth: 140}).addTo(map);
const NoaaLayer = L.TileLayer.extend({getTileUrl: c => tileUrl(c.z, c.x, c.y)});
const chart = new NoaaLayer('', {maxZoom: 18, maxNativeZoom: 18, attribution: 'Chart: NOAA Chart Display Service · Not for navigation'}).addTo(map);
let tileErrors = 0;
chart.on('tileerror', () => { if (++tileErrors === 8 && !navigator.onLine) toast('No signal: showing only the chart saved on this phone.'); });
map.on('moveend', () => { const c = map.getCenter(); save(KEY_VIEW, {lat: c.lat, lon: c.lng, z: map.getZoom()}); });
map.on('zoomend', () => map.getContainer().classList.toggle('showlbl', map.getZoom() >= 13));
map.getContainer().classList.toggle('showlbl', map.getZoom() >= 13);

const GLYPH = {
  wreck: '<path d="M7 15h12l-2.5 4h-7z" fill="#fff"/><path d="M12 8v7M12 8l4 5h-4" stroke="#fff" stroke-width="1.6" fill="none"/>',
  reef: '<rect x="7" y="13" width="4" height="5" fill="#fff"/><rect x="12" y="10" width="4" height="8" fill="#fff"/><rect x="17" y="14" width="2.5" height="4" fill="#fff"/>',
  ledge: '<path d="M6 13c3-4 8-4 11 0-3 4-8 4-11 0z" fill="#fff"/><path d="M17 13l3-3v6z" fill="#fff"/><circle cx="9" cy="12.3" r=".9" fill="#1f78c8"/>',
  other: '<circle cx="13" cy="13" r="3.2" fill="#fff"/>',
};
const pinSvg = (kind, mine) => `<svg viewBox="0 0 26 26"><circle cx="13" cy="13" r="11.5" fill="${TYPES[kind].hex}" stroke="${mine ? '#ff8a1f' : '#fff'}" stroke-width="${mine ? 3 : 2}"/>${GLYPH[kind]}</svg>`;
const icon = (kind, mine, sel) => L.divIcon({className: 'pin' + (sel ? ' sel' : ''), html: pinSvg(kind, mine), iconSize: [26, 26], iconAnchor: [13, 13]});

const spotLayer = L.layerGroup().addTo(map);
const trackLayer = L.layerGroup().addTo(map);
const markers = new Map();
function drawSpots() {
  spotLayer.clearLayers(); trackLayer.clearLayers(); markers.clear();
  for (const f of files) {
    if (!f.visible) continue;
    for (const t of f.tracks || []) L.polyline(t, {color: '#ff3fa4', weight: 3, opacity: .85}).addTo(trackLayer);
    for (const p of f.points) {
      if (!ui.kinds[p.kind]) continue;
      const sel = selected && selected.id === p.id;
      const m = L.marker([p.lat, p.lon], {icon: icon(p.kind, f.id === MINE, sel), zIndexOffset: sel ? 1000 : 0, keyboard: true, title: p.name})
        .bindTooltip(esc(p.name), {permanent: true, direction: 'right', offset: [12, 0], className: 'lbl'})
        .on('click', () => select({fileId: f.id, id: p.id}, false))
        .addTo(spotLayer);
      markers.set(p.id, m);
    }
  }
  $('empty').style.display = files.some(f => f.points.length || (f.tracks || []).length) ? 'none' : 'block';
}

// ---------- sheets ----------
const sheets = ['list', 'card', 'files', 'offline'];
function openSheet(id) { for (const s of sheets) $(s).classList.toggle('open', s === id); syncButtons(); }
function closeSheets() { for (const s of sheets) $(s).classList.remove('open'); syncButtons(); }
document.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', closeSheets));
function syncButtons() {
  $('bList').classList.toggle('on', $('list').classList.contains('open'));
  $('bFiles').classList.toggle('on', $('files').classList.contains('open'));
  $('bOffline').classList.toggle('on', $('offline').classList.contains('open'));
}

// ---------- spot list ----------
function filtered() {
  const q = ui.q.trim().toLowerCase();
  const dmin = ui.dmin === '' ? null : +ui.dmin, dmax = ui.dmax === '' ? null : +ui.dmax;
  const o = origin();
  let pts = allPoints().filter(p => ui.kinds[p.kind])
    .filter(p => !q || `${p.name} ${p.cmt} ${p.desc}`.toLowerCase().includes(q))
    .filter(p => dmin == null || (p.depth != null && (p.depth2 ?? p.depth) >= dmin))
    .filter(p => dmax == null || (p.depth != null && p.depth <= dmax));
  if (o) pts.forEach(p => p.dist = distNm(o, p));
  const by = {depth: (a, b) => (a.depth ?? 1e9) - (b.depth ?? 1e9), name: (a, b) => a.name.localeCompare(b.name, undefined, {numeric: true}), dist: (a, b) => (a.dist ?? 0) - (b.dist ?? 0), file: () => 0};
  pts.sort(ui.sort === 'dist' && !o ? by.depth : by[ui.sort]);
  return pts;
}
const subtitle = p => { const c = (p.cmt || '').replace(/\s*\d+(\s*[-–]\s*\d+)?\s*(ft|feet)\s*$/i, '').trim(); return c && c !== p.name ? c : TYPES[p.kind].one; };
const depthText = p => p.depth == null ? '' : p.depth2 ? `${p.depth}–${p.depth2} ft` : `${p.depth} ft`;
function drawList() {
  const all = allPoints();
  $('chips').innerHTML = Object.entries(TYPES).map(([k, t]) => {
    const n = all.filter(p => p.kind === k).length;
    return n ? `<button class="chip${ui.kinds[k] ? ' on' : ''}" data-kind="${k}">${t.label} ${n}</button>` : '';
  }).join('');
  const pts = filtered(), o = origin();
  $('count').textContent = `${pts.length} of ${all.length}`;
  if (ui.sort === 'dist' && !o) $('spots').innerHTML = `<p class="muted">Closest first needs the GPS on, or a home point (long-press the chart).</p>`;
  else $('spots').innerHTML = '';
  $('spots').innerHTML += pts.map(p => `<div class="spot" data-f="${esc(p.fileId)}" data-id="${esc(p.id)}" role="button" tabindex="0">
    <span class="pin">${pinSvg(p.kind, p.fileId === MINE)}</span>
    <span><b>${esc(p.name)}</b><small>${esc(subtitle(p))}</small></span>
    <span class="d">${esc(depthText(p))}${o && p.dist != null ? `<br><small>${fmtNm(p.dist)} ${fmtBrg(bearing(o, p))}</small>` : ''}</span></div>`).join('')
    || '<p class="muted">No spots match.</p>';
}
$('chips').addEventListener('click', e => { const k = e.target.closest('[data-kind]')?.dataset.kind; if (!k) return; ui.kinds[k] = !ui.kinds[k]; saveUi(); drawSpots(); drawList(); });
$('spots').addEventListener('click', e => { const r = e.target.closest('.spot'); if (r) select({fileId: r.dataset.f, id: r.dataset.id}, true); });
$('spots').addEventListener('keydown', e => { if (e.key === 'Enter') e.target.closest('.spot')?.click(); });
$('q').addEventListener('input', e => { ui.q = e.target.value; drawList(); });
$('dmin').addEventListener('input', e => { ui.dmin = e.target.value.replace(/\D/g, ''); drawList(); });
$('dmax').addEventListener('input', e => { ui.dmax = e.target.value.replace(/\D/g, ''); drawList(); });
$('sort').value = ui.sort;
$('sort').addEventListener('change', e => { ui.sort = e.target.value; saveUi(); drawList(); });
$('bList').addEventListener('click', () => { if ($('list').classList.contains('open')) closeSheets(); else { drawList(); openSheet('list'); } });

// ---------- one spot ----------
function select(s, fly) {
  selected = s; const p = findPoint(s); if (!p) return;
  drawSpots();
  if (fly) map.flyTo([p.lat, p.lon], Math.max(map.getZoom(), 13), {duration: .6});
  drawCard(); openSheet('card');
}
function drawCard() {
  const p = findPoint(selected); if (!p) { closeSheets(); return; }
  const o = origin(), mine = p.fileId === MINE;
  const away = o ? `${fmtNm(distNm(o, p))} at ${fmtBrg(bearing(o, p))} from the ${o.what}` : 'Turn on GPS (or set a home point) to see how far.';
  $('card').innerHTML = `<div class="shead"><span class="pin">${pinSvg(p.kind, mine)}</span><h2>${esc(p.name)}</h2><button data-close>Close</button></div>
  <div class="sbody">${subtitle(p) !== TYPES[p.kind].one ? `<div class="muted">${esc(subtitle(p))}</div>` : ''}
    <div class="big">${esc(depthText(p) || 'Depth not given')}</div>
    <div class="kv"><span>Type</span><span>${esc(TYPES[p.kind].one)}</span><span>Position</span><span>${esc(fmtPos(p))}</span><span>Decimal</span><span>${p.lat.toFixed(5)}, ${p.lon.toFixed(5)}</span><span>From you</span><span>${esc(away)}</span><span>File</span><span>${esc(p.fileName)}</span></div>
    ${p.desc ? `<p style="margin:6px 0 10px">${esc(p.desc)}</p>` : ''}
    <div class="row"><button class="on" id="cGo">Go to</button><button id="cCopy">Copy position</button>${mine ? '<button id="cEdit">Edit</button><button id="cDel">Delete</button>' : ''}</div>
  </div>`;
  $('card').querySelector('[data-close]').addEventListener('click', () => { selected = null; drawSpots(); closeSheets(); });
  $('cGo').addEventListener('click', () => startGoTo(p));
  $('cCopy').addEventListener('click', async () => { try { await navigator.clipboard.writeText(`${p.name}  ${fmtPos(p)}`); toast('Position copied'); } catch { toast(fmtPos(p), 6000); } });
  if (mine) {
    $('cEdit').addEventListener('click', () => editSpot(p));
    $('cDel').addEventListener('click', () => askDelete(p));
  }
}
function askDelete(p) {
  const b = $('cDel');
  if (b.dataset.sure) { const f = files.find(f => f.id === MINE); f.points = f.points.filter(x => x.id !== p.id); saveFiles(); selected = null; drawSpots(); closeSheets(); toast('Spot deleted'); return; }
  b.dataset.sure = '1'; b.textContent = 'Tap again to delete'; b.classList.add('on');
}

// ---------- marking our own spots ----------
function mineFile() {
  let f = files.find(f => f.id === MINE);
  if (!f) { f = {id: MINE, name: 'My spots', added: Date.now(), visible: true, points: [], tracks: []}; files.unshift(f); }
  f.visible = true; return f;
}
function markAt(lat, lon, how) {
  const f = mineFile();
  const n = f.points.length + 1;
  const p = {id: uid(), lat, lon, name: `My spot ${n}`, cmt: '', desc: '', sym: '', type: '', kind: 'other', depth: null, depth2: null, time: new Date().toISOString(), how};
  f.points.push(p); saveFiles();
  selected = {fileId: MINE, id: p.id}; drawSpots(); editSpot({...p, fileId: MINE, fileName: f.name});
}
function editSpot(p) {
  const when = p.time ? new Date(p.time).toLocaleString() : '';
  $('card').innerHTML = `<div class="shead"><h2>${p.how === 'gps' ? 'Marked at the boat' : 'Spot'}</h2></div>
  <div class="sbody"><p class="muted" style="margin-top:0">${esc(fmtPos(p))}${when ? ' · ' + esc(when) : ''}</p>
    <div class="row"><input id="eName" value="${esc(p.name)}" style="flex:1 1 100%" aria-label="Name"></div>
    <div class="row"><input id="eDepth" inputmode="numeric" placeholder="Depth ft" value="${p.depth ?? ''}" style="width:120px" aria-label="Depth in feet">
      <select id="eKind" style="flex:1" aria-label="Type">${Object.entries(TYPES).map(([k, t]) => `<option value="${k}"${p.kind === k ? ' selected' : ''}>${t.one}</option>`).join('')}</select></div>
    <div class="row"><input id="eNote" placeholder="Notes: what you caught, the bottom, bait" value="${esc(p.desc)}" style="flex:1 1 100%" aria-label="Notes"></div>
    <div class="row"><button class="on" id="eSave">Save</button></div></div>`;
  openSheet('card');
  const nm = $('eName'); nm.focus(); nm.select();
  const put = () => {
    const f = files.find(f => f.id === MINE), q = f.points.find(x => x.id === p.id); if (!q) return;
    q.name = $('eName').value.trim() || q.name; q.kind = $('eKind').value; q.desc = $('eNote').value.trim();
    const d = parseInt($('eDepth').value, 10); q.depth = isFinite(d) ? d : null; q.cmt = '';
    saveFiles(); drawSpots(); drawCard(); toast('Spot saved');
  };
  $('eSave').addEventListener('click', put);
  for (const id of ['eName', 'eDepth', 'eNote']) $(id).addEventListener('keydown', e => { if (e.key === 'Enter') put(); });
}
$('bMark').addEventListener('click', () => {
  if (fix) markAt(fix.lat, fix.lon, 'gps');
  else if (!gpsOn) { startGps(true); toast('Getting a GPS fix to mark the spot…', 4000); }
  else toast('Still waiting for GPS. Or long-press the chart to mark a spot there.', 4000);
});

// long press (or right-click) on the chart: mark here, set home, measure from here
map.on('contextmenu', e => {
  if (measuring) return;
  const {lat, lng} = e.latlng;
  const div = L.DomUtil.create('div');
  div.innerHTML = `<div style="font-weight:600;margin-bottom:6px">${esc(fmtPos({lat, lon: lng}))}</div>
    <div style="display:grid;gap:6px"><button data-a="mark" class="on">Mark spot here</button><button data-a="home">Set home point here</button></div>`;
  const pop = L.popup({closeButton: true, minWidth: 220}).setLatLng(e.latlng).setContent(div).openOn(map);
  div.addEventListener('click', ev => {
    const a = ev.target.closest('[data-a]')?.dataset.a; if (!a) return;
    map.closePopup(pop);
    if (a === 'mark') markAt(lat, lng, 'chart');
    if (a === 'home') { home = {lat, lon: lng}; save(KEY_HOME, home); drawHome(); toast('Home point set. Distances are from here when the GPS is off.'); }
  });
});
let homeMk = null;
function drawHome() {
  if (homeMk) homeMk.remove();
  if (!home) return;
  homeMk = L.marker([home.lat, home.lon], {icon: L.divIcon({className: '', html: '<svg width="22" height="22" viewBox="0 0 22 22"><path d="M3 11 11 3l8 8v8H3z" fill="#ff8a1f" stroke="#fff" stroke-width="2"/></svg>', iconSize: [22, 22], iconAnchor: [11, 11]}), title: 'Home point'})
    .bindTooltip('Home', {direction: 'right', offset: [10, 0]}).addTo(map)
    .on('click', () => { const b = L.DomUtil.create('div'); b.innerHTML = '<button class="on">Remove home point</button>'; b.firstChild.onclick = () => { home = null; save(KEY_HOME, null); drawHome(); map.closePopup(); }; L.popup().setLatLng([home.lat, home.lon]).setContent(b).openOn(map); });
}

// ---------- GPS ----------
let gpsOn = false, follow = false, watchId = null, boatMk = null, accCircle = null, markWhenFix = false;
const boatSvg = cog => `<svg viewBox="0 0 30 30" style="transform:rotate(${cog ?? 0}deg)">${cog == null ? '<circle cx="15" cy="15" r="8" fill="#ff8a1f" stroke="#fff" stroke-width="3"/>' : '<path d="M15 3 24 26 15 21 6 26z" fill="#ff8a1f" stroke="#fff" stroke-width="2.5" stroke-linejoin="round"/>'}</svg>`;
function startGps(markAfter) {
  if (!('geolocation' in navigator)) { toast('This phone or browser has no GPS access.'); return; }
  markWhenFix = !!markAfter;
  gpsOn = true; follow = true; $('bGps').classList.add('on'); $('bGps').textContent = 'GPS on';
  watchId = navigator.geolocation.watchPosition(onFix, err => {
    toast(err.code === 1 ? 'GPS is blocked. Allow location for this app in the phone settings.' : 'No GPS fix yet…', 4000);
    if (err.code === 1) stopGps();
  }, {enableHighAccuracy: true, maximumAge: 2000, timeout: 30000});
}
function stopGps() {
  if (watchId != null) navigator.geolocation.clearWatch(watchId);
  watchId = null; gpsOn = false; follow = false; fix = null;
  boatMk?.remove(); accCircle?.remove(); boatMk = accCircle = null;
  $('bGps').classList.remove('on'); $('bGps').textContent = 'GPS';
  updateNav();
}
function onFix(pos) {
  const c = pos.coords, first = !fix;
  fix = {lat: c.latitude, lon: c.longitude, acc: c.accuracy, sog: c.speed != null ? c.speed * 1.943844 : null, cog: c.heading != null && !isNaN(c.heading) && (c.speed ?? 0) > .5 ? c.heading : null};
  const ll = [fix.lat, fix.lon];
  if (!boatMk) { boatMk = L.marker(ll, {icon: L.divIcon({className: 'boat', html: boatSvg(fix.cog), iconSize: [30, 30], iconAnchor: [15, 15]}), zIndexOffset: 2000, interactive: false}).addTo(map); accCircle = L.circle(ll, {radius: fix.acc, color: '#ff8a1f', weight: 1, fillOpacity: .08, interactive: false}).addTo(map); }
  else { boatMk.setLatLng(ll); boatMk.setIcon(L.divIcon({className: 'boat', html: boatSvg(fix.cog), iconSize: [30, 30], iconAnchor: [15, 15]})); accCircle.setLatLng(ll).setRadius(fix.acc); }
  if (follow) first ? map.setView(ll, Math.max(map.getZoom(), 12)) : map.panTo(ll, {animate: true});
  if (markWhenFix) { markWhenFix = false; markAt(fix.lat, fix.lon, 'gps'); }
  updateNav();
  if ($('card').classList.contains('open') && !$('eName')) drawCard();
}
map.on('dragstart', () => { if (follow) { follow = false; $('bGps').textContent = 'GPS (tap to center)'; } });
$('bGps').addEventListener('click', () => {
  if (!gpsOn) startGps(false);
  else if (!follow && fix) { follow = true; $('bGps').textContent = 'GPS on'; map.panTo([fix.lat, fix.lon]); }
  else stopGps();
});

// ---------- go to a spot ----------
let goLine = null;
function startGoTo(p) {
  goTo = p; closeSheets();
  if (!gpsOn) startGps(false);
  updateNav();
}
function updateNav() {
  goLine?.remove(); goLine = null;
  if (!goTo) { $('nav').classList.remove('open'); return; }
  $('nav').classList.add('open');
  if (!fix) { $('navText').textContent = `To ${goTo.name}: waiting for GPS`; return; }
  const d = distNm(fix, goTo), b = bearing(fix, goTo);
  goLine = L.polyline([[fix.lat, fix.lon], [goTo.lat, goTo.lon]], {color: '#ff8a1f', weight: 3, dashArray: '8 8', interactive: false}).addTo(map);
  const eta = fix.sog && fix.sog > 1 ? ` · ${Math.round(d / fix.sog * 60)} min` : '';
  $('navText').textContent = `${goTo.name}: ${fmtNm(d)} at ${fmtBrg(b)}${fix.sog != null ? ` · ${fix.sog.toFixed(1)} kn` : ''}${eta}`;
}
$('navStop').addEventListener('click', () => { goTo = null; updateNav(); });

// ---------- measure ----------
let measuring = false, mPts = [], mLine = null, mMarks = [];
function drawMeasure() {
  mLine?.remove(); mMarks.forEach(m => m.remove()); mMarks = [];
  if (!mPts.length) { $('bMeasure').textContent = 'Measure: tap the chart'; return; }
  mLine = L.polyline(mPts, {color: '#ffd400', weight: 3, interactive: false}).addTo(map);
  mMarks = mPts.map(p => L.circleMarker(p, {radius: 5, color: '#111', fillColor: '#ffd400', fillOpacity: 1, weight: 2, interactive: false}).addTo(map));
  let tot = 0; for (let i = 1; i < mPts.length; i++) tot += distNm({lat: mPts[i - 1][0], lon: mPts[i - 1][1]}, {lat: mPts[i][0], lon: mPts[i][1]});
  const n = mPts.length;
  const last = n > 1 ? fmtBrg(bearing({lat: mPts[n - 2][0], lon: mPts[n - 2][1]}, {lat: mPts[n - 1][0], lon: mPts[n - 1][1]})) : '';
  $('bMeasure').textContent = n > 1 ? `${fmtNm(tot)} · last leg ${last} · tap to stop` : 'Tap the next point';
}
map.on('click', e => { if (!measuring) return; mPts.push([e.latlng.lat, e.latlng.lng]); drawMeasure(); });
$('bMeasure').addEventListener('click', () => {
  measuring = !measuring; $('bMeasure').classList.toggle('on', measuring);
  if (measuring) { mPts = []; drawMeasure(); closeSheets(); }
  else { mPts = []; drawMeasure(); $('bMeasure').textContent = 'Measure'; }
});

// ---------- opening files ----------
async function addFiles(list) {
  let added = 0, spots = 0;
  for (const f of list) {
    try {
      const file = parseGpx(await f.text(), f.name.replace(/\.gpx$/i, ''));
      files.push(file); added++; spots += file.points.length;
    } catch (e) { toast(`${f.name}: ${e.message}`, 5000); }
  }
  if (!added) return;
  saveFiles(); drawSpots(); fitAll(); toast(`Loaded ${spots} spots`);
}
function fitAll() {
  const ll = files.filter(f => f.visible).flatMap(f => [...f.points.map(p => [p.lat, p.lon]), ...(f.tracks || []).flat()]);
  if (ll.length) map.fitBounds(L.latLngBounds(ll).pad(.08), {maxZoom: 13});
}
$('bOpen').addEventListener('click', () => $('file').click());
$('bOpen2').addEventListener('click', () => $('file').click());
$('file').addEventListener('change', e => { addFiles([...e.target.files]); e.target.value = ''; });
let dragN = 0;
addEventListener('dragenter', e => { e.preventDefault(); dragN++; $('drop').classList.add('open'); });
addEventListener('dragleave', () => { if (--dragN <= 0) { dragN = 0; $('drop').classList.remove('open'); } });
addEventListener('dragover', e => e.preventDefault());
addEventListener('drop', e => { e.preventDefault(); dragN = 0; $('drop').classList.remove('open'); addFiles([...e.dataTransfer.files]); });

// ---------- files sheet ----------
function drawFiles() {
  $('fileList').innerHTML = files.map(f => `<div class="spot" style="grid-template-columns:1fr auto;cursor:default">
    <span><b>${esc(f.name)}</b><small>${f.points.length} spots${(f.tracks || []).length ? `, ${f.tracks.length} tracks` : ''} · ${esc(new Date(f.added).toLocaleDateString())}</small></span>
    <span class="row" style="margin:0;justify-content:flex-end">
      <button data-a="vis" data-f="${esc(f.id)}"${f.visible ? ' class="on"' : ''}>${f.visible ? 'Shown' : 'Hidden'}</button>
      <button data-a="send" data-f="${esc(f.id)}">Send</button>
      <button data-a="del" data-f="${esc(f.id)}">Delete</button></span></div>`).join('') || '<p class="muted">No files yet.</p>';
}
$('fileList').addEventListener('click', async e => {
  const b = e.target.closest('[data-a]'); if (!b) return;
  const f = files.find(x => x.id === b.dataset.f); if (!f) return;
  if (b.dataset.a === 'vis') { f.visible = !f.visible; saveFiles(); drawSpots(); drawFiles(); }
  if (b.dataset.a === 'del') {
    if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Tap again'; b.classList.add('on'); return; }
    files = files.filter(x => x !== f); saveFiles(); drawSpots(); drawFiles();
  }
  if (b.dataset.a === 'send') sendFile(f);
});
async function sendFile(f) {
  const name = f.name.replace(/[^\w\- ]+/g, '').trim() || 'spots';
  const blob = new Blob([toGpx(f)], {type: 'application/gpx+xml'});
  const file = new File([blob], `${name}.gpx`, {type: 'application/gpx+xml'});
  try { if (navigator.canShare?.({files: [file]})) { await navigator.share({files: [file], title: f.name}); return; } } catch (e) { if (e.name === 'AbortError') return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  toast(`Saved ${file.name} to Downloads`);
}
$('bFiles').addEventListener('click', () => { if ($('files').classList.contains('open')) closeSheets(); else { drawFiles(); openSheet('files'); } });

// ---------- offline charts ----------
const lon2x = (lon, z) => Math.floor((lon + 180) / 360 * 2 ** z);
const lat2y = (lat, z) => { const r = rad(Math.max(-85, Math.min(85, lat))); return Math.floor((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * 2 ** z); };
function offlineBounds() {
  if ($('oArea').value === 'view') return map.getBounds();
  const ll = allPoints().map(p => [p.lat, p.lon]);
  return ll.length ? L.latLngBounds(ll).pad(.12) : map.getBounds();
}
function tileList(b, zMax) {
  const out = [];
  for (let z = 6; z <= zMax; z++) {
    const x0 = lon2x(b.getWest(), z), x1 = lon2x(b.getEast(), z), y0 = lat2y(b.getNorth(), z), y1 = lat2y(b.getSouth(), z);
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) out.push(tileUrl(z, x, y));
  }
  return out;
}
const ZOOMS = [[11, 'Overview only'], [12, 'Normal detail'], [13, 'Good detail'], [14, 'High detail'], [15, 'Very high detail']];
$('oZoom').innerHTML = ZOOMS.map(([z, t]) => `<option value="${z}"${z === ui.zoomMax ? ' selected' : ''}>${t}</option>`).join('');
function estimate() {
  const n = tileList(offlineBounds(), +$('oZoom').value).length;
  $('oEst').textContent = `${n.toLocaleString()} chart pieces`;
  $('oNote').textContent = `Roughly ${Math.max(1, Math.round(n * 25 / 1024))} MB, a guess until it is saved. ${n > 12000 ? 'That is a lot: pick less detail or a smaller area.' : ''}`;
  $('oGo').disabled = n > 40000;
}
$('oArea').addEventListener('change', estimate);
$('oZoom').addEventListener('change', () => { ui.zoomMax = +$('oZoom').value; saveUi(); estimate(); });
async function stored() {
  try {
    const c = await caches.open(TILE_CACHE); const n = (await c.keys()).length;
    const est = await navigator.storage?.estimate?.();
    $('oStat').textContent = `${n.toLocaleString()} chart pieces saved on this phone${est ? ` · ${Math.round(est.usage / 1048576)} MB used of ${Math.round(est.quota / 1048576).toLocaleString()} MB allowed` : ''}.`;
  } catch { $('oStat').textContent = 'This browser will not save charts (private mode?).'; }
}
let stopSave = false;
$('oGo').addEventListener('click', async () => {
  const urls = tileList(offlineBounds(), +$('oZoom').value);
  try { await navigator.storage?.persist?.(); } catch {}
  let c; try { c = await caches.open(TILE_CACHE); } catch { toast('This browser will not save charts.'); return; }
  stopSave = false; $('oGo').hidden = true; $('oStop').hidden = false; $('oProg').hidden = false; $('oProg').max = urls.length; $('oProg').value = 0;
  let done = 0, failed = 0, bytes = 0, i = 0, opaque = 0;
  const worker = async () => {
    while (i < urls.length && !stopSave) {
      const u = urls[i++];
      try {
        if (!(await c.match(u))) {
          let r;
          try { r = await fetch(u, {mode: 'cors'}); } catch { r = await fetch(u, {mode: 'no-cors'}); opaque++; }
          if (r.type !== 'opaque' && !r.ok) throw 0;
          if (r.type !== 'opaque') bytes += (await r.clone().blob()).size;
          await c.put(u, r);
        }
      } catch { failed++; }
      $('oProg').value = ++done;
      if (done % 25 === 0) $('oStat').textContent = `${done.toLocaleString()} of ${urls.length.toLocaleString()}…`;
    }
  };
  await Promise.all(Array.from({length: 6}, worker));
  $('oGo').hidden = false; $('oStop').hidden = true; $('oProg').hidden = true;
  toast(stopSave ? 'Stopped. What was saved stays saved.' : failed ? `Saved, but ${failed} pieces failed. Run it again on good Wi-Fi.` : 'Chart saved for offline', 5000);
  if (opaque) console.warn('Spot Chart: NOAA answered without CORS for', opaque, 'tiles; stored as opaque.');
  stored();
});
$('oStop').addEventListener('click', () => stopSave = true);
$('oClear').addEventListener('click', async () => {
  const b = $('oClear');
  if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Tap again to delete'; b.classList.add('on'); return; }
  delete b.dataset.sure; b.textContent = 'Delete saved charts'; b.classList.remove('on');
  try { await caches.delete(TILE_CACHE); } catch {}
  toast('Saved charts deleted'); stored();
});
$('bOffline').addEventListener('click', () => { if ($('offline').classList.contains('open')) closeSheets(); else { estimate(); stored(); openSheet('offline'); } });

// ---------- start ----------
drawSpots(); drawHome();
if (!v0) fitAll();
if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
window.spotChart = {BUILD, tileUrl, files: () => files, parseGpx, toGpx, tileList, distNm, bearing, fmtPos, markAt, map};
console.log('Spot Chart build', BUILD);
}
