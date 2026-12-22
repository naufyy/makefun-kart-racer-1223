// Lantern Bay circuit: segment-built pseudo-3D track around a sunset bay.
// One lap runs: start straight -> lantern town -> lighthouse climb ->
// pier bridge (with the shortcut) -> ferris wheel sweep -> harbour esses.

export const SEG_LEN = 200;          // world units per segment
export const RUMBLE = 3;             // segments per colour band
export const ROAD_WIDTH = 2150;      // half-width of the road in world units
export const LANES = 3;
export const DRAW_DIST = 150;        // segments drawn ahead
export const CAMERA_HEIGHT = 1120;
export const CAMERA_DEPTH = 0.84;
export const PLAYER_Z = CAMERA_HEIGHT * CAMERA_DEPTH;
export const TOTAL_LAPS = 3;

const COLORS = {
  light: { road: "#5b6478", grass: "#2e7d6b", rumble: "#f4ead2", lane: "#ffe9a8" },
  dark:  { road: "#525b6e", grass: "#28705f", rumble: "#d94f43", lane: null },
  sandL: { road: "#5f6678", grass: "#c3a26a", rumble: "#f4ead2", lane: "#ffe9a8" },
  sandD: { road: "#565e70", grass: "#bb9a63", rumble: "#d94f43", lane: null },
  pierL: { road: "#71604e", grass: "#20536f", rumble: "#f4ead2", lane: "#ffd98a" },
  pierD: { road: "#6a5947", grass: "#1e4f6a", rumble: "#c96a3b", lane: null },
  townL: { road: "#5a5f74", grass: "#3c4a63", rumble: "#ffb84d", lane: "#ffe9a8" },
  townD: { road: "#51566a", grass: "#35425a", rumble: "#e8e2d2", lane: null },
};

function lastY(segments) {
  return segments.length === 0 ? 0 : segments[segments.length - 1].p2.world.y;
}

function addSegment(segments, curve, y, theme, flags) {
  const n = segments.length;
  const band = Math.floor(n / RUMBLE) % 2 === 0;
  const palette = COLORS[theme + (band ? "L" : "D")] || (band ? COLORS.light : COLORS.dark);
  segments.push({
    index: n,
    curve,
    theme,
    flags: flags || {},
    color: palette,
    sprites: [],
    boxes: [],
    p1: { world: { x: 0, y: lastY(segments), z: n * SEG_LEN }, camera: {}, screen: {} },
    p2: { world: { x: 0, y, z: (n + 1) * SEG_LEN }, camera: {}, screen: {} },
    fog: 0,
    clip: 0,
    looped: false,
  });
}

function easeIn(a, b, t) { return a + (b - a) * t * t; }
function easeInOut(a, b, t) { return a + (b - a) * (-Math.cos(t * Math.PI) / 2 + 0.5); }

function addRoad(segments, enter, hold, leave, curve, hill, theme, flags) {
  const startY = lastY(segments);
  const endY = startY + hill * SEG_LEN;
  const total = enter + hold + leave;
  for (let n = 0; n < enter; n++)
    addSegment(segments, easeIn(0, curve, n / enter), easeInOut(startY, endY, n / total), theme, flags);
  for (let n = 0; n < hold; n++)
    addSegment(segments, curve, easeInOut(startY, endY, (enter + n) / total), theme, flags);
  for (let n = 0; n < leave; n++)
    addSegment(segments, easeInOut(curve, 0, n / leave), easeInOut(startY, endY, (enter + hold + n) / total), theme, flags);
}

const straight = (s, n, theme, flags) => addRoad(s, n, n, n, 0, 0, theme, flags);
const curveRoad = (s, n, c, h, theme, flags) => addRoad(s, n, n, n, c, h, theme, flags);

function addSprite(segments, index, kind, offset, scale) {
  const seg = segments[((index % segments.length) + segments.length) % segments.length];
  seg.sprites.push({ kind, offset, scale: scale || 1 });
}

function addBoxRow(segments, index, offsets) {
  const seg = segments[((index % segments.length) + segments.length) % segments.length];
  for (const offset of offsets) seg.boxes.push({ offset, taken: false, respawn: 0 });
}

export function buildTrack() {
  const s = [];
  // Start straight past the grandstand, gentle rise.
  straight(s, 14, "sand");
  curveRoad(s, 16, 2, 6, "sand");
  // Lantern town: tight left under strings of festival lanterns.
  curveRoad(s, 18, -3.4, 2, "town", { arch: true });
  straight(s, 8, "town", { arch: true });
  // Lighthouse climb: long right sweeper up the headland.
  curveRoad(s, 22, 3.2, 26, "light");
  curveRoad(s, 14, 1.4, 8, "light");
  // Descent to the pier bridge over the bay.
  curveRoad(s, 16, -2.2, -30, "sand");
  straight(s, 20, "pier", { bridge: true, shortcut: true });
  // Ferris wheel sweep: fast left along the water.
  curveRoad(s, 24, -3.8, 4, "pier");
  curveRoad(s, 14, -1.2, -4, "sand");
  // Harbour esses, then home.
  curveRoad(s, 13, 3.6, 0, "town", { arch: true });
  curveRoad(s, 13, -3.6, 0, "town", { arch: true });
  curveRoad(s, 16, 2.0, -6, "sand");
  straight(s, 12, "sand");

  const total = s.length;
  // Close the loop smoothly: blend the final heights back to the start.
  const drop = lastY(s) / total;
  for (let i = 0; i < total; i++) {
    s[i].p1.world.y -= drop * i;
    s[i].p2.world.y -= drop * (i + 1);
  }

  // Start / finish gantry and checkered line.
  s[2].flags.start = true;
  s[3].flags.gantry = true;

  // Item boxes: six rows a lap, spread across the racing line.
  for (const at of [46, 150, 250, 352, 500, 600]) addBoxRow(s, at, [-0.55, 0, 0.55]);

  // Scenery, placed by hand so every screenshot corner has a landmark.
  for (let i = 6; i < total; i += 7) {
    addSprite(s, i, "lantern", -1.55);
    addSprite(s, i + 3, "lantern", 1.55);
  }
  for (let i = 10; i < total; i += 23) addSprite(s, i, "pine", -2.6 - (i % 5) * 0.3, 1.2);
  for (let i = 18; i < total; i += 29) addSprite(s, i, "pine", 2.7 + (i % 4) * 0.3, 1.1);
  for (let i = 4; i < total; i += 41) addSprite(s, i, "banner", i % 82 === 4 ? -1.9 : 1.9);
  addSprite(s, 256, "lighthouse", -4.6, 0.9);
  addSprite(s, 424, "ferris", 5.4, 0.95);
  for (const at of [336, 360, 392, 436, 470]) addSprite(s, at, "boat", at % 2 ? -4.4 : 4.4, 1.3);
  for (const at of [104, 124, 144, 516, 548]) addSprite(s, at, "house", at % 2 ? -3.1 : 3.1, 1.25);
  for (let i = 326; i < 452; i += 4) {
    addSprite(s, i, "pierPost", -1.35);
    addSprite(s, i + 2, "pierPost", 1.35);
  }
  // The shortcut: a narrow boardwalk peeling right under the pier.
  for (let i = 338; i < 374; i++) s[i].flags.shortcutLane = true;
  addSprite(s, 334, "shortcutSign", 1.7, 1.1);

  return { segments: s, length: total * SEG_LEN, count: total };
}

export function findSegment(track, z) {
  const n = track.count;
  const idx = Math.floor(z / SEG_LEN) % n;
  return track.segments[(idx + n) % n];
}

// Minimap outline: a bay-shaped loop (town, headland, pier, harbour)
// with one point per two segments so kart dots sit on the right bend.
export function minimapPoints(track) {
  const pts = [];
  for (let i = 0; i < track.count; i += 2) {
    const t = (i / track.count) * Math.PI * 2 - Math.PI / 2;
    const r = 0.40 + 0.075 * Math.sin(t * 3 + 0.7) + 0.045 * Math.cos(t * 5);
    pts.push({ x: 0.5 + Math.cos(t) * r * 1.12, y: 0.5 + Math.sin(t) * r, i });
  }
  return pts;
}
