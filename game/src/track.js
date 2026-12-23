// Seaside circuit geometry: a closed Catmull-Rom spline sampled into a
// centerline with tangents, normals and arc length, plus scenery anchors,
// item-box rows, boost pads and the starting grid.
export const ROAD_HALF = 152;

const CONTROL = [
  [0, -980], [520, -900], [880, -560], [760, -140], [980, 260],
  [700, 640], [180, 560], [-160, 880], [-700, 820], [-980, 380],
  [-760, -60], [-1020, -520], [-560, -860],
];

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export function buildTrack() {
  const pts = [];
  const per = 60;
  for (let i = 0; i < CONTROL.length; i++) {
    const p0 = CONTROL[(i - 1 + CONTROL.length) % CONTROL.length];
    const p1 = CONTROL[i];
    const p2 = CONTROL[(i + 1) % CONTROL.length];
    const p3 = CONTROL[(i + 2) % CONTROL.length];
    for (let j = 0; j < per; j++) pts.push(catmull(p0, p1, p2, p3, j / per));
  }
  const n = pts.length;
  const samples = [];
  let length = 0;
  for (let i = 0; i < n; i++) {
    const [x, y] = pts[i];
    const [nx, ny] = pts[(i + 1) % n];
    const [px, py] = pts[(i - 1 + n) % n];
    let tx = nx - px, ty = ny - py;
    const m = Math.hypot(tx, ty) || 1;
    tx /= m; ty /= m;
    if (i > 0) length += Math.hypot(x - pts[i - 1][0], y - pts[i - 1][1]);
    samples.push({ x, y, tx, ty, nx: -ty, ny: tx, s: length });
  }
  length += Math.hypot(pts[0][0] - pts[n - 1][0], pts[0][1] - pts[n - 1][1]);
  return { samples, length, count: n };
}

export function pointAt(track, frac, lateral = 0) {
  const f = ((frac % 1) + 1) % 1;
  const idx = Math.floor(f * track.count) % track.count;
  const s = track.samples[idx];
  return { x: s.x + s.nx * lateral, y: s.y + s.ny * lateral, angle: Math.atan2(s.ty, s.tx), idx };
}

export function nearestSample(track, x, y, hint) {
  let best = hint, bestD = Infinity;
  for (let k = -70; k <= 70; k++) {
    const i = ((hint + k) % track.count + track.count) % track.count;
    const s = track.samples[i];
    const d = (s.x - x) ** 2 + (s.y - y) ** 2;
    if (d < bestD) { bestD = d; best = i; }
  }
  const s = track.samples[best];
  const lateral = (x - s.x) * s.nx + (y - s.y) * s.ny;
  return { idx: best, dist: Math.sqrt(bestD), lateral, frac: best / track.count };
}

export const ITEM_ROWS = [0.10, 0.30, 0.52, 0.74, 0.92];
export const BOOST_PADS = [
  { frac: 0.205, lateral: -34 }, { frac: 0.205, lateral: 34 },
  { frac: 0.63, lateral: 0 }, { frac: 0.845, lateral: -30 }, { frac: 0.845, lateral: 30 },
];

export function gridSlot(track, place) {
  const row = Math.floor(place / 2);
  const col = place % 2 === 0 ? -58 : 58;
  const back = 78 + row * 92;
  const p = pointAt(track, 1 - back / track.length, col);
  return { x: p.x, y: p.y, angle: p.angle, idx: p.idx };
}

export function scenery(track, rand) {
  const trees = [], rocks = [], flowers = [];
  for (let i = 0; i < 400; i++) {
    const frac = rand();
    const side = rand() < 0.5 ? -1 : 1;
    const lat = side * (ROAD_HALF + 118 + rand() * 560);
    const p = pointAt(track, frac, lat);
    if (nearestSample(track, p.x, p.y, p.idx).dist < ROAD_HALF + 58) continue;
    const kind = rand();
    if (kind < 0.62) trees.push({ x: p.x, y: p.y, r: 26 + rand() * 34, hue: rand() });
    else if (kind < 0.8) rocks.push({ x: p.x, y: p.y, r: 12 + rand() * 24, a: rand() * 6.28 });
    else flowers.push({ x: p.x, y: p.y, c: Math.floor(rand() * 5) });
  }
  return { trees, rocks, flowers };
}
