// Lantern Bay Grand Prix — race logic: driving, drift boost, rival AI,
// six comeback items, one pier shortcut, three laps, eight karts.

import {
  SEG_LEN, ROAD_WIDTH, DRAW_DIST, CAMERA_HEIGHT, CAMERA_DEPTH, PLAYER_Z,
  TOTAL_LAPS, buildTrack, findSegment, minimapPoints,
} from "./track.js";
import { RACERS, drawItem, gridSlot } from "./karts.js";
import {
  VIEW_W, VIEW_H, drawSky, drawSegment, drawSprite, drawArch, drawGantry,
  drawKart, drawItemBox, drawPeel, drawOrb, drawHud, drawCountdown,
  drawTitle, drawFinish,
} from "./render.js";
import { SoundBank } from "./audio.js";

const MAX_SPEED = SEG_LEN * 60;          // 12,000 units/s ≈ 182 km/h on the HUD
const START_Z = 2 * SEG_LEN;             // checkered line lives on segment 2
const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const sound = new SoundBank();
const track = buildTrack();
const minimap = minimapPoints(track);

let randState = 20261223;
function rand() {
  randState |= 0; randState = (randState + 0x6D2B79F5) | 0;
  let t = Math.imul(randState ^ (randState >>> 15), 1 | randState);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

const keys = {};
let mouseSteer = 0, mouseActive = false;
addEventListener("keydown", e => {
  keys[e.code] = true;
  sound.ensure();
  if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Space"].includes(e.code)) e.preventDefault();
  if (e.code === "Enter") onEnter();
  if (e.code === "KeyM") sound.muted = !sound.muted;
});
addEventListener("keyup", e => { keys[e.code] = false; });
canvas.addEventListener("pointermove", e => {
  const rect = canvas.getBoundingClientRect();
  const x = ((e.clientX - rect.left) / rect.width) * VIEW_W;
  mouseSteer = Math.max(-1, Math.min(1, (x - VIEW_W / 2) / 320));
  mouseActive = true;
});
canvas.addEventListener("pointerdown", () => { sound.ensure(); onEnter(); });

function makeKart(racer, slot, isPlayer) {
  const grid = gridSlot(slot);
  return {
    racer, isPlayer: !!isPlayer, slot,
    total: START_Z - grid.back,
    offset: grid.offset,
    speed: 0, item: null, itemTimer: 2 + rand() * 5,
    boost: 0, moon: 0, shield: false, magnet: 0, spin: 0,
    finished: false, finishTime: 0, wobble: rand() * Math.PI * 2,
    shortcutLap: -1,
  };
}

let state;
function resetRace(mode) {
  randState = 20261223;
  for (const seg of track.segments) for (const box of seg.boxes) { box.taken = false; box.respawn = 0; }
  const order = [2, 7, 1, 4, 6, 3, 5, 0]; // player (index 0) starts last, field ahead
  const karts = order.map((racerIdx, slot) => makeKart(RACERS[racerIdx], slot, racerIdx === 0));
  state = {
    mode, // title | countdown | race | finish
    karts,
    player: karts.find(k => k.isPlayer),
    playerX: 0, steerVis: 0, drifting: false, driftCharge: 0, driftDir: 0,
    countdown: 3.4, counted: 4, raceTime: 0, time: 0,
    message: "", messageTimer: 0, skyOffset: 0, hillOffset: 0,
    particles: [], orbs: [], peels: [], bumpCooldown: 0, lapShown: 1,
    results: null,
  };
  state.playerX = state.player.offset;
}

function onEnter() {
  if (state.mode === "title" || state.mode === "finish") {
    resetRace("countdown");
    state.message = "";
  }
}

function say(text, seconds) {
  state.message = text;
  state.messageTimer = seconds || 1.8;
}

function lapOf(kart) {
  const lap = Math.floor((kart.total - START_Z) / track.length) + 1;
  return Math.max(1, Math.min(TOTAL_LAPS, lap));
}

function placeOf(kart) {
  return 1 + state.karts.filter(k => k !== kart && k.total > kart.total).length;
}

function segmentAt(total) {
  return findSegment(track, ((total % track.length) + track.length) % track.length);
}

function spinKart(kart, byItem) {
  if (kart.moon > 0) return;
  if (kart.shield) {
    kart.shield = false;
    if (kart.isPlayer) { say("SHIELD POPPED!", 1.4); sound.shieldPop(); }
    return;
  }
  kart.spin = 1.15;
  kart.speed *= 0.32;
  if (kart.isPlayer) { say(byItem ? "HIT! SPINNING!" : "SPINNING!", 1.5); sound.spin(); }
}

function useItem(kart) {
  if (!kart.item || kart.spin > 0) return;
  const id = kart.item;
  kart.item = null;
  if (id === "boost") {
    kart.boost = Math.max(kart.boost, 1.7);
    if (kart.isPlayer) { say("LANTERN BOOST!", 1.3); sound.boost(); }
  } else if (id === "peel") {
    state.peels.push({ total: kart.total - 900, offset: kart.offset, owner: kart, age: 0 });
    if (kart.isPlayer) say("PEEL DROPPED!", 1.2);
  } else if (id === "orb") {
    const ahead = state.karts
      .filter(k => k !== kart && k.total > kart.total)
      .sort((a, b) => a.total - b.total)[0];
    state.orbs.push({
      owner: kart, target: ahead || null,
      total: kart.total + 700, offset: kart.offset, life: 6,
    });
    if (kart.isPlayer) { say("GLOW ORB AWAY!", 1.3); sound.boost(); }
  } else if (id === "shield") {
    kart.shield = true;
    if (kart.isPlayer) { say("BUBBLE SHIELD!", 1.3); sound.shieldPop(); }
  } else if (id === "magnet") {
    kart.magnet = 4.5;
    kart.boost = Math.max(kart.boost, 1.1);
    if (kart.isPlayer) say("HARBOUR MAGNET!", 1.3);
  } else if (id === "moon") {
    kart.moon = 8;
    kart.boost = Math.max(kart.boost, 8);
    if (kart.isPlayer) { say("MOONFLARE!", 1.6); sound.boost(); }
  }
}

function updateKartCommon(kart, dt) {
  kart.boost = Math.max(0, kart.boost - dt);
  kart.moon = Math.max(0, kart.moon - dt);
  kart.magnet = Math.max(0, kart.magnet - dt);
  if (kart.spin > 0) {
    kart.spin = Math.max(0, kart.spin - dt);
    kart.speed = Math.max(0, kart.speed - MAX_SPEED * 0.55 * dt);
  }
  // Item boxes: crossing a row with empty hands fills the slot.
  const seg = segmentAt(kart.total);
  if (!kart.item && kart.speed > 0) {
    for (const box of seg.boxes) {
      if (!box.taken && Math.abs(kart.offset - box.offset) < 0.42) {
        box.taken = true;
        box.respawn = 6;
        kart.item = drawItem(placeOf(kart), state.karts.length, rand);
        kart.itemTimer = 1.2 + rand() * 3.5;
        if (kart.isPlayer) { say("ITEM: " + kart.item.toUpperCase() + "!", 1.2); sound.pickup(); }
        break;
      }
    }
  }
  // Peel slips.
  for (const peel of state.peels) {
    if (peel.owner !== kart && peel.age > 0.4 &&
        Math.abs(kart.total - peel.total) < 420 &&
        Math.abs(kart.offset - peel.offset) < 0.34 && kart.spin <= 0) {
      peel.total = -1e12;
      spinKart(kart, true);
    }
  }
  if (!kart.finished && kart.total >= START_Z + TOTAL_LAPS * track.length) {
    kart.finished = true;
    kart.finishTime = state.raceTime;
  }
}

function updatePlayer(dt) {
  const p = state.player;
  const seg = segmentAt(p.total + PLAYER_Z);
  const speedRatio = p.speed / MAX_SPEED;
  let steer = 0;
  if (keys.ArrowLeft || keys.KeyA) steer -= 1;
  if (keys.ArrowRight || keys.KeyD) steer += 1;
  if (steer === 0 && mouseActive && (keys.ArrowUp || keys.KeyW || p.speed > 0)) steer = mouseSteer;
  state.steerVis += (steer - state.steerVis) * Math.min(1, dt * 9);

  const wantDrift = (keys.ShiftLeft || keys.ShiftRight || keys.KeyX) &&
    steer !== 0 && speedRatio > 0.42 && p.spin <= 0;
  if (wantDrift) {
    if (!state.drifting) { state.drifting = true; state.driftDir = Math.sign(steer); state.driftCharge = 0; }
    state.driftCharge = Math.min(1.25, state.driftCharge + dt * 0.85);
    spawnSmoke(state.driftDir);
  } else if (state.drifting) {
    state.drifting = false;
    if (state.driftCharge > 0.35) {
      p.boost = Math.max(p.boost, 0.6 + state.driftCharge * 1.15);
      say(state.driftCharge > 0.8 ? "PINK DRIFT BOOST!" : "DRIFT BOOST!", 1.2);
      sound.boost();
    }
    state.driftCharge = 0;
  }

  const dx = dt * 2.35 * Math.max(0.25, speedRatio);
  state.playerX += steer * dx * (state.drifting ? 1.35 : 1);
  state.playerX -= dx * seg.curve * 0.30; // centrifugal push in the bends
  if (p.magnet > 0) {
    const line = Math.max(-0.7, Math.min(0.7, -seg.curve * 0.16));
    state.playerX += (line - state.playerX) * Math.min(1, dt * 2.2);
  }
  state.playerX = Math.max(-2.4, Math.min(2.4, state.playerX));
  p.offset = state.playerX;

  const boosting = p.boost > 0 || p.moon > 0;
  const top = MAX_SPEED * (p.moon > 0 ? 1.3 : boosting ? 1.36 : 1);
  const offroad = Math.abs(state.playerX) > 1.02 && !seg.flags.shortcutLane;
  if (p.spin > 0) {
    // spinKart already bleeds speed
  } else if (keys.ArrowUp || keys.KeyW || state.mode === "title") {
    p.speed += (boosting ? 6200 : 3900) * dt * (1 - p.speed / (top * 1.12));
  } else if (keys.ArrowDown || keys.KeyS) {
    p.speed -= 9500 * dt;
  } else {
    p.speed -= 1500 * dt;
  }
  if (offroad && p.speed > MAX_SPEED * 0.36) p.speed -= 7800 * dt;
  p.speed = Math.max(0, Math.min(top, p.speed));
  p.total += p.speed * dt;

  // The pier shortcut: hug the right boardwalk and skip a chunk of pier.
  const lap = lapOf(p);
  if (seg.flags.shortcutLane && state.playerX > 0.82 && p.shortcutLap !== lap && speedRatio > 0.4) {
    p.shortcutLap = lap;
    p.total += 8200;
    p.boost = Math.max(p.boost, 1.0);
    say("SHORTCUT! UNDER THE PIER!", 2.0);
    sound.boost();
  }

  if (keys.Space && state.mode === "race") { useItem(p); keys.Space = false; }

  // Bump rivals instead of ghosting through them.
  state.bumpCooldown = Math.max(0, state.bumpCooldown - dt);
  for (const rival of state.karts) {
    if (rival === p) continue;
    if (Math.abs(rival.total - p.total) < 650 && Math.abs(rival.offset - p.offset) < 0.52) {
      if (state.bumpCooldown <= 0) {
        state.bumpCooldown = 0.45;
        state.playerX += (p.offset < rival.offset ? -0.16 : 0.16);
        if (p.moon > 0) spinKart(rival, true);
        else p.speed = Math.min(p.speed, rival.speed + 900);
      }
    }
  }

  const newLap = lapOf(p);
  if (newLap !== state.lapShown && state.mode === "race") {
    state.lapShown = newLap;
    say(newLap >= TOTAL_LAPS ? "FINAL LAP!" : "LAP " + newLap + "!", 2.0);
    sound.countdown(true);
  }
  updateKartCommon(p, dt);
  sound.engine(speedRatio, boosting);
}

function updateRival(kart, dt) {
  const seg = segmentAt(kart.total + PLAYER_Z);
  const p = state.player;
  let target = MAX_SPEED * kart.racer.skill;
  target *= 1 - Math.min(0.34, Math.abs(seg.curve) * 0.055);
  const gap = kart.total - p.total;
  if (gap < -7000) target *= 1.045;       // gentle rubber-banding keeps
  else if (gap > 9000) target *= 0.965;    // the pack in the same race
  if (kart.boost > 0 || kart.moon > 0) target = MAX_SPEED * 1.32;
  if (kart.spin > 0) target = 0;
  const accel = kart.speed < target ? 3400 : 7000;
  kart.speed += Math.max(-accel * dt, Math.min(accel * dt, target - kart.speed));
  kart.total += kart.speed * dt;

  kart.wobble += dt * 0.7;
  let line = Math.max(-0.72, Math.min(0.72, -seg.curve * 0.17)) + Math.sin(kart.wobble) * 0.22;
  if (kart.magnet > 0) line = Math.max(-0.7, Math.min(0.7, -seg.curve * 0.16));
  // Steer around peels they can see.
  for (const peel of state.peels) {
    const ahead = peel.total - kart.total;
    if (ahead > 0 && ahead < 2600 && Math.abs(peel.offset - kart.offset) < 0.4)
      line = peel.offset + (kart.offset < peel.offset ? -0.75 : 0.75);
  }
  kart.offset += Math.max(-dt * 1.5, Math.min(dt * 1.5, line - kart.offset));
  kart.offset = Math.max(-0.95, Math.min(0.95, kart.offset));

  if (kart.item && state.mode === "race") {
    kart.itemTimer -= dt;
    if (kart.itemTimer <= 0) useItem(kart);
  }
  updateKartCommon(kart, dt);
}

function updateProjectiles(dt) {
  for (const orb of state.orbs) {
    orb.life -= dt;
    orb.total += (MAX_SPEED * 1.45) * dt;
    if (orb.target && !orb.target.finished) {
      orb.offset += Math.max(-dt * 2.6, Math.min(dt * 2.6, orb.target.offset - orb.offset));
      if (orb.total >= orb.target.total - 300) {
        spinKart(orb.target, true);
        orb.life = 0;
      }
    }
  }
  state.orbs = state.orbs.filter(o => o.life > 0);
  for (const peel of state.peels) peel.age += dt;
  state.peels = state.peels.filter(peel => peel.total > state.player.total - track.length * 0.6);
  for (const seg of track.segments)
    for (const box of seg.boxes)
      if (box.taken) { box.respawn -= dt; if (box.respawn <= 0) box.taken = false; }
}

function spawnSmoke(dir) {
  for (let i = 0; i < 2; i++) {
    state.particles.push({
      x: VIEW_W / 2 - dir * 120 + (rand() - 0.5) * 90,
      y: VIEW_H - 34 - rand() * 16,
      vx: -dir * (60 + rand() * 90), vy: -30 - rand() * 50,
      life: 0.55 + rand() * 0.3, size: 14 + rand() * 22,
      color: state.driftCharge > 0.8 ? "255,150,220" : "235,240,255",
    });
  }
}

function updateParticles(dt) {
  for (const pt of state.particles) {
    pt.life -= dt; pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.size += dt * 46;
  }
  state.particles = state.particles.filter(pt => pt.life > 0);
}

function update(dt) {
  state.time += dt;
  state.messageTimer = Math.max(0, state.messageTimer - dt);
  if (state.messageTimer === 0) state.message = "";
  updateParticles(dt);

  if (state.mode === "countdown") {
    state.countdown -= dt;
    const shown = Math.ceil(state.countdown - 0.4);
    if (shown !== state.counted && shown >= 0) {
      state.counted = shown;
      sound.countdown(shown === 0);
    }
    if (state.countdown <= 0.4) {
      state.mode = "race";
      say("GO!", 1.1);
    }
    return;
  }
  if (state.mode === "title") {
    // Attract mode: the field cruises the bay behind the title panel.
    state.player.speed = MAX_SPEED * 0.62;
    state.player.total += state.player.speed * dt;
    state.playerX = Math.sin(state.time * 0.35) * 0.35;
    state.player.offset = state.playerX;
    for (const kart of state.karts) if (!kart.isPlayer) updateRival(kart, dt);
    updateProjectiles(dt);
    return;
  }
  if (state.mode !== "race") return;

  state.raceTime += dt;
  updatePlayer(dt);
  for (const kart of state.karts) if (!kart.isPlayer) updateRival(kart, dt);
  updateProjectiles(dt);

  if (state.player.finished) {
    state.mode = "finish";
    const sorted = [...state.karts].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.total - a.total;
    });
    state.results = sorted.map((kart, i) => ({
      name: kart.racer.name, color: kart.racer.body, you: kart.isPlayer,
      time: kart.finished ? formatTime(kart.finishTime)
        : "+" + ((START_Z + TOTAL_LAPS * track.length - kart.total) / MAX_SPEED).toFixed(1) + "s",
      place: i + 1,
    }));
    sound.fanfare();
  }
}

function formatTime(t) {
  const m = Math.floor(t / 60);
  return m + ":" + (t - m * 60).toFixed(1).padStart(4, "0");
}

function project(p, cameraX, cameraY, cameraZ) {
  p.camera.x = (p.world.x || 0) - cameraX;
  p.camera.y = (p.world.y || 0) - cameraY;
  p.camera.z = (p.world.z || 0) - cameraZ;
  p.screen.scale = CAMERA_DEPTH / Math.max(1, p.camera.z);
  p.screen.x = Math.round(VIEW_W / 2 + (p.screen.scale * p.camera.x * VIEW_W) / 2);
  p.screen.y = Math.round(VIEW_H / 2 - (p.screen.scale * p.camera.y * VIEW_H) / 2);
  p.screen.w = Math.round(p.screen.scale * ROAD_WIDTH * VIEW_W / 2);
}

function render() {
  const p = state.player;
  const position = ((p.total % track.length) + track.length) % track.length;
  const baseSegment = findSegment(track, position);
  const basePercent = (position % SEG_LEN) / SEG_LEN;
  const playerSegment = findSegment(track, position + PLAYER_Z);
  const playerPercent = ((position + PLAYER_Z) % SEG_LEN) / SEG_LEN;
  const playerY = playerSegment.p1.world.y +
    (playerSegment.p2.world.y - playerSegment.p1.world.y) * playerPercent;

  state.skyOffset += playerSegment.curve * (p.speed / MAX_SPEED) * 2.2;
  state.hillOffset += playerSegment.curve * (p.speed / MAX_SPEED) * 5.5;
  drawSky(ctx, state.skyOffset, state.hillOffset, state.time);

  let maxy = VIEW_H;
  let x = 0;
  let dx = -(baseSegment.curve * basePercent);
  for (let n = 0; n < DRAW_DIST; n++) {
    const seg = track.segments[(baseSegment.index + n) % track.count];
    seg.looped = seg.index < baseSegment.index;
    seg.fog = Math.pow(n / DRAW_DIST, 2.1) * 0.72;
    seg.clip = maxy;
    seg.rendered = false;
    const camZ = position - (seg.looped ? track.length : 0);
    project(seg.p1, state.playerX * ROAD_WIDTH - x, playerY + CAMERA_HEIGHT, camZ);
    project(seg.p2, state.playerX * ROAD_WIDTH - x - dx, playerY + CAMERA_HEIGHT, camZ);
    x += dx;
    dx += seg.curve;
    if (seg.p1.camera.z <= CAMERA_DEPTH || seg.p2.screen.y >= seg.p1.screen.y ||
        seg.p2.screen.y >= maxy) continue;
    drawSegment(ctx, seg.p1.screen.x, seg.p1.screen.y, seg.p1.screen.w,
      seg.p2.screen.x, seg.p2.screen.y, seg.p2.screen.w, seg.color, seg.flags);
    if (seg.flags.shortcutLane) {
      // Boardwalk strip peeling off to the right under the pier.
      const a = seg.p1.screen, b = seg.p2.screen;
      ctx.fillStyle = "#a87f52";
      ctx.beginPath();
      ctx.moveTo(a.x + a.w * 0.98, a.y); ctx.lineTo(a.x + a.w * 1.62, a.y);
      ctx.lineTo(b.x + b.w * 1.62, b.y); ctx.lineTo(b.x + b.w * 0.98, b.y);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = "#ffb020";
      ctx.beginPath();
      ctx.moveTo(a.x + a.w * 0.98, a.y); ctx.lineTo(a.x + a.w * 1.08, a.y);
      ctx.lineTo(b.x + b.w * 1.08, b.y); ctx.lineTo(b.x + b.w * 0.98, b.y);
      ctx.closePath(); ctx.fill();
    }
    if (seg.fog > 0.03) {
      ctx.fillStyle = "rgba(255,168,104," + (seg.fog * 0.5).toFixed(3) + ")";
      ctx.fillRect(0, seg.p2.screen.y, VIEW_W, seg.p1.screen.y - seg.p2.screen.y);
    }
    seg.rendered = true;
    maxy = seg.p1.screen.y;
  }

  // Sprites, boxes, peels, orbs and rival karts, far to near.
  const rivalsBySegment = new Map();
  for (const kart of state.karts) {
    if (kart.isPlayer) continue;
    const rel = kart.total - p.total;
    if (rel < -1200 || rel > DRAW_DIST * SEG_LEN) continue;
    const idx = segmentAt(kart.total).index;
    if (!rivalsBySegment.has(idx)) rivalsBySegment.set(idx, []);
    rivalsBySegment.get(idx).push(kart);
  }
  for (let n = DRAW_DIST - 1; n > 0; n--) {
    const seg = track.segments[(baseSegment.index + n) % track.count];
    if (!seg.rendered) continue;
    const scale = seg.p1.screen.scale;
    for (const sprite of seg.sprites) {
      const destX = seg.p1.screen.x + (scale * sprite.offset * ROAD_WIDTH * VIEW_W) / 2;
      drawSprite(ctx, sprite.kind, destX, seg.p1.screen.y, scale * sprite.scale, seg.clip, state.time);
    }
    if (seg.flags.arch && seg.index % 6 === 0) drawArch(ctx, seg, state.time);
    if (seg.flags.gantry) drawGantry(ctx, seg);
    for (const box of seg.boxes) {
      if (box.taken) continue;
      const destX = seg.p1.screen.x + (scale * box.offset * ROAD_WIDTH * VIEW_W) / 2;
      const size = Math.max(6, 400 * scale * (VIEW_W / 2));
      const bobY = seg.p1.screen.y - size * 0.95;
      if (bobY < seg.clip) drawItemBox(ctx, destX, bobY, size, state.time + seg.index);
    }
    for (const peel of state.peels) {
      if (segmentAt(peel.total).index !== seg.index) continue;
      const destX = seg.p1.screen.x + (scale * peel.offset * ROAD_WIDTH * VIEW_W) / 2;
      drawPeel(ctx, destX, seg.p1.screen.y, Math.max(8, 640 * scale * (VIEW_W / 2)));
    }
    for (const orb of state.orbs) {
      if (segmentAt(orb.total).index !== seg.index) continue;
      const destX = seg.p1.screen.x + (scale * orb.offset * ROAD_WIDTH * VIEW_W) / 2;
      const r = Math.max(4, 240 * scale * (VIEW_W / 2));
      drawOrb(ctx, destX, seg.p1.screen.y - r * 2.2, r, state.time);
    }
    const rivals = rivalsBySegment.get(seg.index) || [];
    for (const kart of rivals) {
      const percent = (((kart.total % SEG_LEN) + SEG_LEN) % SEG_LEN) / SEG_LEN;
      const kScale = seg.p1.screen.scale + (seg.p2.screen.scale - seg.p1.screen.scale) * percent;
      const destX = seg.p1.screen.x + (seg.p2.screen.x - seg.p1.screen.x) * percent +
        (kScale * kart.offset * ROAD_WIDTH * VIEW_W) / 2;
      const destY = seg.p1.screen.y + (seg.p2.screen.y - seg.p1.screen.y) * percent;
      const w = 640 * kScale * (VIEW_W / 2);
      if (w < 7 || destY > seg.clip + w) continue;
      ctx.save();
      ctx.beginPath(); ctx.rect(0, 0, VIEW_W, seg.clip + w * 0.2); ctx.clip();
      drawKart(ctx, destX, destY, w, kart.racer, {
        number: kart.slot + 1, name: kart.racer.name,
        boost: kart.boost > 0 || kart.moon > 0, shield: kart.shield,
        moon: kart.moon > 0, spin: kart.spin > 0 ? (1.15 - kart.spin) / 1.15 : 0,
        tilt: Math.sin(kart.wobble) * 0.4,
      });
      ctx.restore();
    }
  }

  // Drift smoke behind the player kart.
  for (const pt of state.particles) {
    ctx.fillStyle = "rgba(" + pt.color + "," + (pt.life * 0.5).toFixed(3) + ")";
    ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2); ctx.fill();
  }

  // Player kart, large at the bottom centre.
  const bounce = Math.sin(state.time * 26) * (p.speed / MAX_SPEED) * 2.4 +
    (Math.abs(state.playerX) > 1.02 && p.speed > 0 ? Math.sin(state.time * 47) * 3.4 : 0);
  drawKart(ctx, VIEW_W / 2 + state.steerVis * 26, VIEW_H - 14 + bounce, 368, p.racer, {
    number: p.slot + 1, boost: p.boost > 0 || p.moon > 0, shield: p.shield,
    moon: p.moon > 0, spin: p.spin > 0 ? (1.15 - p.spin) / 1.15 : 0,
    tilt: state.drifting ? state.driftDir * 1.6 : state.steerVis,
  });

  if (p.boost > 0 || p.moon > 0) {
    ctx.strokeStyle = "rgba(255,240,200,0.35)";
    ctx.lineWidth = 3;
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + state.time * 2;
      const r1 = 430 + ((i * 97 + state.time * 900) % 180);
      ctx.beginPath();
      ctx.moveTo(VIEW_W / 2 + Math.cos(a) * r1, VIEW_H / 2 + Math.sin(a) * r1 * 0.62);
      ctx.lineTo(VIEW_W / 2 + Math.cos(a) * (r1 + 74), VIEW_H / 2 + Math.sin(a) * (r1 + 74) * 0.62);
      ctx.stroke();
    }
  }

  if (state.mode === "title") {
    drawTitle(ctx, state.time);
    return;
  }
  const dots = state.karts.map(kart => {
    const idx = segmentAt(kart.total).index;
    const pt = minimap[Math.min(minimap.length - 1, Math.floor(idx / 2))];
    return { x: pt.x, y: pt.y, color: kart.racer.body, you: kart.isPlayer };
  });
  drawHud(ctx, {
    place: placeOf(p), total: state.karts.length,
    lap: lapOf(p), laps: TOTAL_LAPS,
    speedKmh: (p.speed / MAX_SPEED) * 182,
    item: p.item, driftCharge: state.driftCharge,
    message: state.message, raceTime: state.raceTime,
    minimap, dots,
  });
  if (state.mode === "countdown") {
    const n = Math.ceil(state.countdown - 0.4);
    drawCountdown(ctx, n > 0 ? String(n) : "GO!");
  }
  if (state.mode === "finish" && state.results) {
    drawFinish(ctx, state.results, state.results.find(r => r.you).place);
  }
}

// Deterministic scenes for screenshots: ?scene=title|grid|race|drift|finish
function setupScene(name) {
  if (name === "grid") {
    resetRace("countdown");
    state.countdown = 2.4;
    state.counted = 2;
    return;
  }
  if (name === "race" || name === "drift" || name === "finish") {
    resetRace("race");
    const p = state.player;
    const segAt = name === "drift" ? 234 : name === "race" ? 334 : 12;
    p.total = START_Z + track.length + segAt * SEG_LEN;
    p.speed = MAX_SPEED * 0.94;
    state.playerX = name === "drift" ? 0.34 : -0.18;
    p.offset = state.playerX;
    p.item = name === "drift" ? "boost" : "orb";
    state.raceTime = 74.6;
    state.lapShown = 2;
    const gaps = [5200, 2600, -1500, -3300, -5600, -8200, -11200];
    const offs = [-0.45, 0.38, 0.55, -0.5, 0.15, -0.25, 0.62];
    let gi = 0;
    for (const kart of state.karts) {
      if (kart.isPlayer) continue;
      kart.total = p.total + gaps[gi];
      kart.offset = offs[gi];
      kart.speed = MAX_SPEED * 0.92;
      kart.shield = gi === 1;
      kart.boost = gi === 0 ? 1 : 0;
      gi++;
    }
    if (name === "drift") {
      state.drifting = true;
      state.driftDir = 1;
      state.driftCharge = 0.86;
      state.steerVis = 0.9;
      for (let i = 0; i < 26; i++) spawnSmoke(1);
      say("PINK DRIFT CHARGING…", 3);
    } else if (name === "race") {
      say("SHORTCUT AHEAD →", 3);
    }
    if (name === "finish") {
      state.mode = "finish";
      p.total = START_Z + TOTAL_LAPS * track.length + 400;
      const names = [...state.karts].sort((a, b) => b.total - a.total);
      state.results = names.map((kart, i) => ({
        name: kart.racer.name, color: kart.racer.body, you: kart.isPlayer,
        time: formatTime(118.4 + i * 2.7), place: i + 1,
      }));
      // Put the player on the podium for the results shot.
      const youIdx = state.results.findIndex(r => r.you);
      const [you] = state.results.splice(youIdx, 1);
      you.time = formatTime(118.4);
      state.results.unshift(you);
      state.results.forEach((r, i) => { r.place = i + 1; });
    }
    return;
  }
  resetRace("title");
  const p = state.player;
  p.total = START_Z + 338 * SEG_LEN;
  p.speed = MAX_SPEED * 0.62;
  let gi = 0;
  for (const kart of state.karts) {
    if (kart.isPlayer) continue;
    kart.total = p.total + [4600, 2400, -1800, -3600, -6000, -8800, -11800][gi];
    kart.offset = [-0.45, 0.4, 0.55, -0.5, 0.15, -0.25, 0.62][gi];
    kart.speed = MAX_SPEED * 0.6;
    gi++;
  }
}

const scene = new URLSearchParams(location.search).get("scene");
setupScene(scene || "title");

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!scene) update(dt);
  else { state.time += dt; updateParticles(dt); }
  render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
