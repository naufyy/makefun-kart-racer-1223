// All drawing for Lantern Bay: sunset sky, pseudo-3D road, vector scenery,
// rear-view karts, item boxes, HUD, minimap, title and results screens.
// Everything is canvas shapes — the game ships no image files.

import { ROAD_WIDTH, LANES } from "./track.js";
import { itemById } from "./karts.js";

export const VIEW_W = 1280;
export const VIEW_H = 800;

function poly(ctx, x1, y1, x2, y2, x3, y3, x4, y4, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x3, y3); ctx.lineTo(x4, y4);
  ctx.closePath(); ctx.fill();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function drawSky(ctx, skyOffset, hillOffset, time) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H * 0.62);
  grad.addColorStop(0, "#2b3a6e");
  grad.addColorStop(0.42, "#7a4a7e");
  grad.addColorStop(0.72, "#e86a4e");
  grad.addColorStop(1, "#ffb84d");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  // Low sun with a halo, drifting slowly against steering.
  const sunX = VIEW_W * 0.68 - (skyOffset % VIEW_W) * 0.25;
  const sunY = VIEW_H * 0.47;
  const halo = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, 260);
  halo.addColorStop(0, "rgba(255,230,160,0.95)");
  halo.addColorStop(0.25, "rgba(255,180,90,0.55)");
  halo.addColorStop(1, "rgba(255,140,80,0)");
  ctx.fillStyle = halo;
  ctx.fillRect(sunX - 280, sunY - 280, 560, 560);
  ctx.fillStyle = "#ffe9a8";
  ctx.beginPath(); ctx.arc(sunX, sunY, 58, 0, Math.PI * 2); ctx.fill();

  // Clouds as flat rounded bars.
  ctx.fillStyle = "rgba(255,205,170,0.5)";
  for (let i = 0; i < 7; i++) {
    const cx = ((i * 263 - skyOffset * 0.6) % (VIEW_W + 320) + VIEW_W + 320) % (VIEW_W + 320) - 160;
    const cy = 56 + (i % 3) * 52;
    roundRect(ctx, cx, cy, 190 - (i % 3) * 34, 20, 10); ctx.fill();
    roundRect(ctx, cx + 34, cy - 13, 104, 18, 9); ctx.fill();
  }

  // Headland silhouettes in two parallax layers.
  for (const [off, base, amp, color] of [
    [hillOffset * 0.45, 408, 66, "#4a3a63"],
    [hillOffset, 448, 46, "#2e3350"],
  ]) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, VIEW_H * 0.62);
    for (let x = 0; x <= VIEW_W; x += 32) {
      const y = base - Math.abs(Math.sin((x + off) * 0.0042)) * amp
        - Math.sin((x + off) * 0.011) * amp * 0.32;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(VIEW_W, VIEW_H * 0.62);
    ctx.closePath(); ctx.fill();
  }

  // Tiny festival lanterns strung across the top of the frame.
  for (let i = 0; i < 16; i++) {
    const x = i * 86 + 24;
    const y = 16 + Math.sin(i * 1.7 + time * 0.7) * 4 + (i % 2) * 14;
    ctx.strokeStyle = "rgba(30,20,40,0.6)";
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, y); ctx.stroke();
    const colors = ["#ff5d5d", "#ffb020", "#ff7ad9", "#7ad9ff"];
    ctx.fillStyle = colors[i % 4];
    ctx.beginPath(); ctx.ellipse(x, y + 11, 10, 13, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "rgba(255,240,200,0.85)";
    ctx.beginPath(); ctx.ellipse(x, y + 11, 4.5, 7, 0, 0, Math.PI * 2); ctx.fill();
  }
}

export function drawSegment(ctx, x1, y1, w1, x2, y2, w2, color, flags) {
  const r1 = w1 / 7, r2 = w2 / 7;
  const l1 = w1 / 28, l2 = w2 / 28;
  ctx.fillStyle = color.grass;
  ctx.fillRect(0, y2, VIEW_W, y1 - y2);
  poly(ctx, x1 - w1 - r1, y1, x1 - w1, y1, x2 - w2, y2, x2 - w2 - r2, y2, color.rumble);
  poly(ctx, x1 + w1 + r1, y1, x1 + w1, y1, x2 + w2, y2, x2 + w2 + r2, y2, color.rumble);
  poly(ctx, x1 - w1, y1, x1 + w1, y1, x2 + w2, y2, x2 - w2, y2, color.road);
  if (flags && flags.start) {
    // Checkered start line across the road.
    const cells = 10;
    for (let i = 0; i < cells; i++) {
      const a = x1 - w1 + (2 * w1 * i) / cells;
      const b = x1 - w1 + (2 * w1 * (i + 1)) / cells;
      const c = x2 - w2 + (2 * w2 * (i + 1)) / cells;
      const d = x2 - w2 + (2 * w2 * i) / cells;
      poly(ctx, a, y1, b, y1, c, y2, d, y2, i % 2 ? "#14161f" : "#f6f2e6");
    }
    return;
  }
  if (color.lane) {
    const laneW1 = (w1 * 2) / LANES, laneW2 = (w2 * 2) / LANES;
    let lx1 = x1 - w1 + laneW1, lx2 = x2 - w2 + laneW2;
    for (let lane = 1; lane < LANES; lane++) {
      poly(ctx, lx1 - l1 / 2, y1, lx1 + l1 / 2, y1, lx2 + l2 / 2, y2, lx2 - l2 / 2, y2, color.lane);
      lx1 += laneW1; lx2 += laneW2;
    }
  }
}

const SPRITE_SIZE = {
  lantern: [340, 1050], pine: [980, 1750], house: [2400, 1650],
  lighthouse: [1500, 5400], ferris: [5600, 5600], boat: [2000, 1250],
  banner: [560, 1500], pierPost: [240, 900], shortcutSign: [1150, 1250],
};

export function drawSprite(ctx, kind, destX, destY, scale, clipY, time) {
  const size = SPRITE_SIZE[kind] || [600, 900];
  const w = size[0] * scale * (VIEW_W / 2);
  const h = size[1] * scale * (VIEW_W / 2);
  if (w < 2 || destX < -w || destX > VIEW_W + w) return;
  const x = destX - w / 2;
  const y = destY - h;
  ctx.save();
  if (clipY) { ctx.beginPath(); ctx.rect(0, 0, VIEW_W, clipY); ctx.clip(); }
  const u = w / 100; // unit so shapes scale with the sprite
  if (kind === "lantern") {
    ctx.fillStyle = "#2a2138";
    ctx.fillRect(destX - 2.2 * u, y + 26 * u, 4.4 * u, h - 26 * u);
    ctx.fillRect(destX - 16 * u, y + 24 * u, 32 * u, 4 * u);
    const glow = ctx.createRadialGradient(destX, y + 13 * u, 2, destX, y + 13 * u, 30 * u);
    glow.addColorStop(0, "rgba(255,214,120,0.95)");
    glow.addColorStop(1, "rgba(255,160,60,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(destX - 32 * u, y - 18 * u, 64 * u, 64 * u);
    ctx.fillStyle = "#ffcf6e";
    ctx.beginPath(); ctx.ellipse(destX, y + 13 * u, 13 * u, 16 * u, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#c96a2e"; ctx.lineWidth = Math.max(1, 1.6 * u);
    ctx.beginPath(); ctx.ellipse(destX, y + 13 * u, 7 * u, 16 * u, 0, 0, Math.PI * 2); ctx.stroke();
  } else if (kind === "pine") {
    ctx.fillStyle = "#4a3423";
    ctx.fillRect(destX - 3 * u, destY - 22 * u, 6 * u, 22 * u);
    const greens = ["#17573c", "#1d6b47", "#238253"];
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = greens[i];
      const tw = (92 - i * 24) * u, ty = destY - (18 + i * 30) * u;
      ctx.beginPath();
      ctx.moveTo(destX - tw / 2, ty); ctx.lineTo(destX + tw / 2, ty);
      ctx.lineTo(destX, ty - 52 * u); ctx.closePath(); ctx.fill();
    }
  } else if (kind === "house") {
    ctx.fillStyle = "#f2e3c8";
    ctx.fillRect(x + 12 * u, y + 42 * u, 76 * u, 58 * u);
    ctx.fillStyle = "#b03a30";
    ctx.beginPath();
    ctx.moveTo(x + 4 * u, y + 44 * u); ctx.lineTo(x + 96 * u, y + 44 * u);
    ctx.lineTo(destX, y + 8 * u); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#ffd98a";
    for (const wx of [24, 44, 64]) ctx.fillRect(x + wx * u, y + 56 * u, 11 * u, 14 * u);
    ctx.fillStyle = "#5a3a26";
    ctx.fillRect(destX - 6 * u, y + 74 * u, 12 * u, 26 * u);
  } else if (kind === "lighthouse") {
    const bw = 34 * u;
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = i % 2 ? "#e83e2e" : "#f6f2e6";
      const ty = destY - (i + 1) * 17 * u;
      const tw = bw * (1 - i * 0.09);
      ctx.fillRect(destX - tw / 2, ty, tw, 17 * u);
    }
    ctx.fillStyle = "#2a2138";
    ctx.fillRect(destX - 15 * u, y + 4 * u, 30 * u, 12 * u);
    const beam = ctx.createRadialGradient(destX, y + 10 * u, 2, destX, y + 10 * u, 46 * u);
    beam.addColorStop(0, "rgba(255,240,180,0.95)");
    beam.addColorStop(1, "rgba(255,220,140,0)");
    ctx.fillStyle = beam;
    ctx.fillRect(destX - 48 * u, y - 36 * u, 96 * u, 96 * u);
    ctx.fillStyle = "#fff3a8";
    ctx.beginPath(); ctx.arc(destX, y + 10 * u, 8 * u, 0, Math.PI * 2); ctx.fill();
  } else if (kind === "ferris") {
    const cy = y + 50 * u, r = 46 * u;
    ctx.strokeStyle = "#ffe9c4"; ctx.lineWidth = Math.max(1.5, 2.4 * u);
    ctx.beginPath(); ctx.arc(destX, cy, r, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(destX, cy, r * 0.72, 0, Math.PI * 2); ctx.stroke();
    const spin = time * 0.12;
    for (let i = 0; i < 8; i++) {
      const a = spin + (i * Math.PI) / 4;
      const gx = destX + Math.cos(a) * r, gy = cy + Math.sin(a) * r;
      ctx.beginPath(); ctx.moveTo(destX, cy); ctx.lineTo(gx, gy); ctx.stroke();
      ctx.fillStyle = ["#ff5d5d", "#ffb020", "#7ad9ff", "#ff7ad9"][i % 4];
      roundRect(ctx, gx - 6 * u, gy - 2 * u, 12 * u, 11 * u, 3 * u); ctx.fill();
    }
    ctx.strokeStyle = "#d9c9a8"; ctx.lineWidth = Math.max(2, 4 * u);
    ctx.beginPath();
    ctx.moveTo(destX, cy); ctx.lineTo(destX - 26 * u, destY);
    ctx.moveTo(destX, cy); ctx.lineTo(destX + 26 * u, destY);
    ctx.stroke();
    ctx.fillStyle = "#fff3a8";
    ctx.beginPath(); ctx.arc(destX, cy, 5 * u, 0, Math.PI * 2); ctx.fill();
  } else if (kind === "boat") {
    ctx.fillStyle = "#7a4a2e";
    ctx.beginPath();
    ctx.moveTo(x + 8 * u, destY - 16 * u); ctx.lineTo(x + 92 * u, destY - 16 * u);
    ctx.lineTo(x + 78 * u, destY - 2 * u); ctx.lineTo(x + 22 * u, destY - 2 * u);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "#3a2a1c"; ctx.lineWidth = Math.max(1.5, 3 * u);
    ctx.beginPath(); ctx.moveTo(destX, destY - 16 * u); ctx.lineTo(destX, y + 6 * u); ctx.stroke();
    ctx.fillStyle = "#fff6e0";
    ctx.beginPath();
    ctx.moveTo(destX + 3 * u, y + 8 * u); ctx.lineTo(destX + 3 * u, destY - 20 * u);
    ctx.lineTo(destX + 34 * u, destY - 20 * u); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#ffd98a";
    ctx.beginPath();
    ctx.moveTo(destX - 3 * u, y + 16 * u); ctx.lineTo(destX - 3 * u, destY - 20 * u);
    ctx.lineTo(destX - 26 * u, destY - 20 * u); ctx.closePath(); ctx.fill();
  } else if (kind === "banner") {
    ctx.fillStyle = "#2a2138";
    ctx.fillRect(destX - 2.4 * u, y, 4.8 * u, h);
    const cols = ["#e83e2e", "#ffb020", "#14b8b0"];
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = cols[i];
      ctx.beginPath();
      ctx.moveTo(destX + 3 * u, y + (6 + i * 22) * u);
      ctx.lineTo(destX + 44 * u, y + (14 + i * 22) * u);
      ctx.lineTo(destX + 3 * u, y + (24 + i * 22) * u);
      ctx.closePath(); ctx.fill();
    }
  } else if (kind === "pierPost") {
    ctx.fillStyle = "#4a3826";
    ctx.fillRect(destX - 9 * u, y + 18 * u, 18 * u, h - 18 * u);
    ctx.fillStyle = "#ffcf6e";
    ctx.beginPath(); ctx.arc(destX, y + 12 * u, 11 * u, 0, Math.PI * 2); ctx.fill();
  } else if (kind === "shortcutSign") {
    ctx.fillStyle = "#2a2138";
    ctx.fillRect(destX - 3 * u, y + 30 * u, 6 * u, h - 30 * u);
    ctx.fillStyle = "#ffb020";
    roundRect(ctx, x + 4 * u, y + 2 * u, 92 * u, 34 * u, 6 * u); ctx.fill();
    ctx.fillStyle = "#33240a";
    ctx.font = `900 ${Math.max(9, 15 * u)}px "Trebuchet MS", sans-serif`;
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText("SHORTCUT →", destX, y + 20 * u);
  }
  ctx.restore();
}

// Overhead festival arch across the road in the lantern town.
export function drawArch(ctx, seg, time) {
  const p = seg.p1.screen;
  if (!p.scale || p.w < 30) return;
  const half = p.w * 1.12;
  const topY = p.y - p.w * 0.52;
  ctx.save();
  ctx.beginPath(); ctx.rect(0, 0, VIEW_W, seg.clip || VIEW_H); ctx.clip();
  ctx.strokeStyle = "rgba(42,33,56,0.85)";
  ctx.lineWidth = Math.max(1, p.w * 0.012);
  ctx.beginPath();
  ctx.moveTo(p.x - half, p.y);
  ctx.quadraticCurveTo(p.x, topY - p.w * 0.16, p.x + half, p.y);
  ctx.stroke();
  const cols = ["#ff5d5d", "#ffb020", "#ff7ad9", "#7ad9ff", "#7dff9a"];
  const n = 9;
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const lx = p.x - half + 2 * half * t;
    const ly = p.y + (topY - p.w * 0.08 - p.y) * (1 - Math.pow(2 * t - 1, 2)) + Math.sin(time * 2 + i) * p.w * 0.006;
    const r = Math.max(1.5, p.w * 0.028);
    ctx.fillStyle = cols[i % cols.length];
    ctx.beginPath(); ctx.ellipse(lx, ly + r, r * 0.82, r, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "rgba(255,244,205,0.9)";
    ctx.beginPath(); ctx.ellipse(lx, ly + r, r * 0.36, r * 0.55, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

export function drawGantry(ctx, seg) {
  const p = seg.p1.screen;
  if (!p.scale || p.w < 40) return;
  const half = p.w * 1.14;
  const topY = p.y - p.w * 0.62;
  ctx.save();
  ctx.beginPath(); ctx.rect(0, 0, VIEW_W, seg.clip || VIEW_H); ctx.clip();
  ctx.fillStyle = "#232946";
  ctx.fillRect(p.x - half - p.w * 0.03, topY, p.w * 0.06, p.y - topY);
  ctx.fillRect(p.x + half - p.w * 0.03, topY, p.w * 0.06, p.y - topY);
  ctx.fillStyle = "#e83e2e";
  roundRect(ctx, p.x - half, topY - p.w * 0.13, half * 2, p.w * 0.17, p.w * 0.03); ctx.fill();
  ctx.fillStyle = "#fff6e0";
  ctx.font = `900 ${Math.max(10, p.w * 0.105)}px "Trebuchet MS", sans-serif`;
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText("LANTERN BAY GRAND PRIX", p.x, topY - p.w * 0.042);
  ctx.restore();
}

// Rear-view kart. w is the on-screen width; opts: tilt, spin, boost, shield,
// moon, name plate, drift smoke handled by caller particles.
export function drawKart(ctx, cx, baseY, w, racer, opts) {
  const o = opts || {};
  const h = w * 0.66;
  ctx.save();
  ctx.translate(cx, baseY);
  if (o.spin) ctx.rotate(Math.sin(o.spin * Math.PI * 2) * 0.5);
  else if (o.tilt) ctx.rotate(o.tilt * 0.06);
  const u = w / 100;

  // Ground shadow
  ctx.fillStyle = "rgba(10,10,24,0.38)";
  ctx.beginPath(); ctx.ellipse(0, -2 * u, 52 * u, 9 * u, 0, 0, Math.PI * 2); ctx.fill();

  // Boost flames
  if (o.boost) {
    for (const fx of [-24, 24]) {
      const fl = (26 + Math.random() * 20) * u;
      const grad = ctx.createLinearGradient(fx * u, -14 * u, fx * u, -14 * u + fl);
      grad.addColorStop(0, "#fff3a8");
      grad.addColorStop(0.4, "#ffb020");
      grad.addColorStop(1, "rgba(232,62,46,0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo((fx - 8) * u, -16 * u); ctx.lineTo((fx + 8) * u, -16 * u);
      ctx.lineTo(fx * u, -16 * u + fl); ctx.closePath(); ctx.fill();
    }
  }

  // Rear tires
  for (const side of [-1, 1]) {
    ctx.fillStyle = "#191c26";
    roundRect(ctx, side * 38 * u - 13 * u, -34 * u, 26 * u, 34 * u, 8 * u); ctx.fill();
    ctx.fillStyle = "#2c3040";
    roundRect(ctx, side * 38 * u - 13 * u, -34 * u, 26 * u, 10 * u, 5 * u); ctx.fill();
    ctx.fillStyle = racer.trim;
    ctx.beginPath(); ctx.arc(side * 38 * u, -13 * u, 6.5 * u, 0, Math.PI * 2); ctx.fill();
  }
  // Front tires peeking out
  for (const side of [-1, 1]) {
    ctx.fillStyle = "#14161f";
    roundRect(ctx, side * 34 * u - 8 * u, -42 * u, 16 * u, 20 * u, 6 * u); ctx.fill();
  }

  // Body shell
  ctx.fillStyle = racer.body;
  roundRect(ctx, -40 * u, -46 * u, 80 * u, 30 * u, 12 * u); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.22)";
  roundRect(ctx, -40 * u, -46 * u, 80 * u, 10 * u, 8 * u); ctx.fill();
  // Nose stripe and side pods
  ctx.fillStyle = racer.trim;
  roundRect(ctx, -7 * u, -50 * u, 14 * u, 26 * u, 6 * u); ctx.fill();
  for (const side of [-1, 1]) {
    ctx.fillStyle = racer.body;
    roundRect(ctx, side * 40 * u - (side > 0 ? 0 : 14 * u), -40 * u, 14 * u, 16 * u, 6 * u); ctx.fill();
  }
  // Exhausts
  for (const fx of [-24, 24]) {
    ctx.fillStyle = "#3a3f52";
    ctx.beginPath(); ctx.arc(fx * u, -15 * u, 6 * u, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#10121c";
    ctx.beginPath(); ctx.arc(fx * u, -15 * u, 3.6 * u, 0, Math.PI * 2); ctx.fill();
  }
  // Number plate
  ctx.fillStyle = "#fff6e0";
  roundRect(ctx, -13 * u, -34 * u, 26 * u, 17 * u, 4 * u); ctx.fill();
  ctx.fillStyle = "#232946";
  ctx.font = `900 ${15 * u}px "Trebuchet MS", sans-serif`;
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText(String(o.number || 1), 0, -25 * u);

  // Seat, driver torso and arms
  ctx.fillStyle = "#232946";
  roundRect(ctx, -17 * u, -58 * u, 34 * u, 22 * u, 8 * u); ctx.fill();
  ctx.fillStyle = racer.trim;
  roundRect(ctx, -14 * u, -62 * u, 28 * u, 24 * u, 9 * u); ctx.fill();
  ctx.strokeStyle = racer.trim;
  ctx.lineWidth = 8 * u; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(-13 * u, -54 * u); ctx.lineTo(-24 * u, -44 * u); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(13 * u, -54 * u); ctx.lineTo(24 * u, -44 * u); ctx.stroke();

  // Spoiler on struts
  ctx.fillStyle = "#232946";
  ctx.fillRect(-26 * u, -66 * u, 5 * u, 16 * u);
  ctx.fillRect(21 * u, -66 * u, 5 * u, 16 * u);
  ctx.fillStyle = racer.body;
  roundRect(ctx, -44 * u, -74 * u, 88 * u, 11 * u, 5 * u); ctx.fill();
  ctx.fillStyle = racer.trim;
  roundRect(ctx, -44 * u, -74 * u, 88 * u, 4.5 * u, 3 * u); ctx.fill();

  // Helmet with visor stripe and a little lantern charm
  ctx.fillStyle = racer.helmet;
  ctx.beginPath(); ctx.arc(0, -72 * u, 15 * u, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = racer.body;
  ctx.beginPath(); ctx.arc(0, -72 * u, 15 * u, Math.PI * 1.08, Math.PI * 1.92); ctx.fill();
  ctx.fillStyle = racer.trim;
  roundRect(ctx, -3.4 * u, -87 * u, 6.8 * u, 30 * u, 3 * u); ctx.fill();
  ctx.fillStyle = "#ffcf6e";
  ctx.beginPath(); ctx.ellipse(17 * u, -84 * u, 4 * u, 5.4 * u, 0, 0, Math.PI * 2); ctx.fill();

  if (o.shield) {
    ctx.strokeStyle = "rgba(122,217,255,0.9)";
    ctx.lineWidth = Math.max(2, 3 * u);
    ctx.fillStyle = "rgba(122,217,255,0.14)";
    ctx.beginPath(); ctx.arc(0, -42 * u, 56 * u, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "rgba(255,255,255,0.75)";
    ctx.beginPath(); ctx.ellipse(-24 * u, -74 * u, 12 * u, 6 * u, -0.6, 0, Math.PI * 2); ctx.fill();
  }
  if (o.moon) {
    ctx.strokeStyle = "rgba(255,243,168,0.95)";
    ctx.lineWidth = Math.max(2, 3.4 * u);
    ctx.beginPath(); ctx.arc(0, -42 * u, 58 * u, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.restore();

  if (o.name && w > 54) {
    const fs = Math.min(21, Math.max(11, w * 0.11));
    ctx.font = `800 ${fs}px "Trebuchet MS", sans-serif`;
    ctx.textAlign = "center"; ctx.textBaseline = "bottom";
    const tw = ctx.measureText(o.name).width + 14;
    const plateY = baseY - h - fs - 7;
    ctx.fillStyle = "rgba(16,20,38,0.72)";
    roundRect(ctx, cx - tw / 2, plateY, tw, fs + 7, 8);
    ctx.fill();
    ctx.fillStyle = "#fff6e0";
    ctx.fillText(o.name, cx, plateY + fs + 3);
  }
}

export function drawItemBox(ctx, cx, cy, size, time) {
  const bob = Math.sin(time * 3 + cx * 0.01) * size * 0.08;
  const s = size;
  ctx.save();
  ctx.translate(cx, cy + bob);
  ctx.rotate(Math.sin(time * 2.2 + cx * 0.02) * 0.16);
  const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, s * 1.15);
  glow.addColorStop(0, "rgba(255,220,130,0.85)");
  glow.addColorStop(1, "rgba(255,180,80,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(-s * 1.2, -s * 1.2, s * 2.4, s * 2.4);
  const grad = ctx.createLinearGradient(-s / 2, -s / 2, s / 2, s / 2);
  grad.addColorStop(0, "#ffe9a8");
  grad.addColorStop(0.5, "#ffb020");
  grad.addColorStop(1, "#ff7ad9");
  ctx.fillStyle = grad;
  roundRect(ctx, -s / 2, -s / 2, s, s, s * 0.18); ctx.fill();
  ctx.strokeStyle = "rgba(255,246,224,0.95)";
  ctx.lineWidth = Math.max(1.5, s * 0.055);
  roundRect(ctx, -s / 2, -s / 2, s, s, s * 0.18); ctx.stroke();
  ctx.fillStyle = "#5a2e6e";
  ctx.font = `900 ${s * 0.72}px "Trebuchet MS", sans-serif`;
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText("?", 0, s * 0.04);
  ctx.restore();
}

export function drawPeel(ctx, cx, baseY, w) {
  const u = w / 100;
  ctx.save();
  ctx.translate(cx, baseY);
  ctx.fillStyle = "rgba(10,10,24,0.3)";
  ctx.beginPath(); ctx.ellipse(0, 0, 34 * u, 7 * u, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#ffe23e";
  for (const a of [-0.9, -0.3, 0.3, 0.9]) {
    ctx.save(); ctx.rotate(a);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(10 * u, -34 * u, 26 * u, -40 * u);
    ctx.quadraticCurveTo(12 * u, -16 * u, 6 * u, 0);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  ctx.fillStyle = "#e8b81e";
  ctx.beginPath(); ctx.arc(0, -4 * u, 8 * u, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

export function drawOrb(ctx, cx, cy, r, time) {
  const glow = ctx.createRadialGradient(cx, cy, 1, cx, cy, r * 2.6);
  glow.addColorStop(0, "rgba(255,200,240,0.95)");
  glow.addColorStop(0.4, "rgba(255,122,217,0.55)");
  glow.addColorStop(1, "rgba(255,122,217,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(cx - r * 2.6, cy - r * 2.6, r * 5.2, r * 5.2);
  ctx.fillStyle = "#fff0fa";
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "#ff7ad9"; ctx.lineWidth = Math.max(1.5, r * 0.22);
  ctx.beginPath();
  ctx.ellipse(cx, cy, r * 1.25, r * 0.5, time * 4, 0, Math.PI * 2);
  ctx.stroke();
}

function panel(ctx, x, y, w, h, fill) {
  ctx.fillStyle = fill || "rgba(16,20,38,0.78)";
  roundRect(ctx, x, y, w, h, 14); ctx.fill();
  ctx.strokeStyle = "rgba(255,233,196,0.35)";
  ctx.lineWidth = 2;
  roundRect(ctx, x, y, w, h, 14); ctx.stroke();
}

export function drawHud(ctx, state) {
  const { place, total, lap, laps, speedKmh, item, driftCharge, message, raceTime, minimap, dots } = state;
  ctx.textBaseline = "alphabetic";

  // Position + lap, top left, huge.
  panel(ctx, 22, 20, 218, 128);
  ctx.fillStyle = "#ffd23e";
  ctx.font = '900 76px "Trebuchet MS", sans-serif';
  ctx.textAlign = "left";
  ctx.fillText(String(place), 40, 102);
  const placeW = ctx.measureText(String(place)).width;
  ctx.fillStyle = "#fff6e0";
  ctx.font = '800 34px "Trebuchet MS", sans-serif';
  ctx.fillText("/ " + total, 52 + placeW, 102);
  ctx.font = '900 25px "Trebuchet MS", sans-serif';
  ctx.fillStyle = lap >= laps ? "#ff8f6e" : "#bfe3ff";
  ctx.fillText(lap >= laps ? "FINAL LAP" : "LAP " + lap + " / " + laps, 42, 136);

  // Race clock, top centre.
  panel(ctx, VIEW_W / 2 - 92, 20, 184, 52);
  ctx.fillStyle = "#fff6e0";
  ctx.font = '800 30px "Trebuchet MS", sans-serif';
  ctx.textAlign = "center";
  const m = Math.floor(raceTime / 60), sec = raceTime - m * 60;
  ctx.fillText(m + ":" + sec.toFixed(1).padStart(4, "0"), VIEW_W / 2, 58);

  if (message) {
    ctx.font = '900 54px "Trebuchet MS", sans-serif';
    ctx.textAlign = "center";
    ctx.lineWidth = 9; ctx.strokeStyle = "rgba(20,16,40,0.85)";
    ctx.strokeText(message, VIEW_W / 2, 168);
    ctx.fillStyle = "#ffd23e";
    ctx.fillText(message, VIEW_W / 2, 168);
  }

  // Minimap, top right.
  const mx = VIEW_W - 226, my = 20, ms = 204;
  panel(ctx, mx, my, ms, ms);
  ctx.strokeStyle = "#8fa3c8"; ctx.lineWidth = 9; ctx.lineJoin = "round";
  ctx.beginPath();
  minimap.forEach((p, i) => {
    const px = mx + 18 + p.x * (ms - 36), py = my + 18 + p.y * (ms - 36);
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  });
  ctx.closePath(); ctx.stroke();
  ctx.strokeStyle = "#f6f2e6"; ctx.lineWidth = 3.5;
  ctx.stroke();
  for (const d of dots) {
    ctx.fillStyle = d.color;
    ctx.beginPath();
    ctx.arc(mx + 18 + d.x * (ms - 36), my + 18 + d.y * (ms - 36), d.you ? 8 : 5.5, 0, Math.PI * 2);
    ctx.fill();
    if (d.you) {
      ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 2.5; ctx.stroke();
    }
  }
  ctx.fillStyle = "#fff6e0";
  ctx.font = '800 15px "Trebuchet MS", sans-serif';
  ctx.textAlign = "center";
  ctx.fillText("LANTERN BAY", mx + ms / 2, my + ms - 8);

  // Speed + drift charge, bottom left.
  panel(ctx, 22, VIEW_H - 138, 232, 116);
  ctx.fillStyle = "#fff6e0";
  ctx.font = '900 58px "Trebuchet MS", sans-serif';
  ctx.textAlign = "left";
  ctx.fillText(String(Math.round(speedKmh)), 40, VIEW_H - 72);
  const speedW = ctx.measureText(String(Math.round(speedKmh))).width;
  ctx.font = '800 20px "Trebuchet MS", sans-serif';
  ctx.fillStyle = "#bfe3ff";
  ctx.fillText("km/h", 50 + speedW, VIEW_H - 72);
  ctx.fillStyle = "#ffe9c4";
  ctx.font = '800 14px "Trebuchet MS", sans-serif';
  ctx.fillText("DRIFT BOOST", 40, VIEW_H - 52);
  ctx.fillStyle = "rgba(255,255,255,0.18)";
  roundRect(ctx, 40, VIEW_H - 44, 196, 13, 7); ctx.fill();
  if (driftCharge > 0.02) {
    ctx.fillStyle = driftCharge > 0.75 ? "#ff7ad9" : driftCharge > 0.4 ? "#ffb020" : "#7ad9ff";
    roundRect(ctx, 40, VIEW_H - 44, 196 * Math.min(1, driftCharge), 13, 7); ctx.fill();
  }

  // Item slot, bottom right.
  const ix = VIEW_W - 252, iy = VIEW_H - 150;
  panel(ctx, ix, iy, 230, 128, item ? "rgba(58,36,86,0.88)" : "rgba(16,20,38,0.78)");
  ctx.textAlign = "center";
  if (item) {
    const def = itemById(item);
    ctx.fillStyle = def.color;
    ctx.font = '900 62px "Trebuchet MS", sans-serif';
    ctx.fillText(def.icon, ix + 58, iy + 82);
    ctx.fillStyle = "#fff6e0";
    ctx.font = '900 24px "Trebuchet MS", sans-serif';
    ctx.textAlign = "left";
    const words = def.name.split(" ");
    ctx.fillText(words[0], ix + 104, iy + 54);
    if (words[1]) ctx.fillText(words.slice(1).join(" "), ix + 104, iy + 82);
    ctx.fillStyle = "#ffd23e";
    ctx.font = '800 16px "Trebuchet MS", sans-serif';
    ctx.fillText("SPACE to use", ix + 104, iy + 108);
  } else {
    ctx.fillStyle = "rgba(255,246,224,0.55)";
    ctx.font = '900 44px "Trebuchet MS", sans-serif';
    ctx.fillText("?", ix + 115, iy + 68);
    ctx.font = '800 17px "Trebuchet MS", sans-serif';
    ctx.fillText("grab a glowing box", ix + 115, iy + 102);
  }
}

export function drawCountdown(ctx, label) {
  ctx.textAlign = "center";
  ctx.font = '900 170px "Trebuchet MS", sans-serif';
  ctx.lineWidth = 18; ctx.strokeStyle = "rgba(20,16,40,0.88)";
  ctx.strokeText(label, VIEW_W / 2, VIEW_H * 0.46);
  ctx.fillStyle = label === "GO!" ? "#7dff9a" : "#ffd23e";
  ctx.fillText(label, VIEW_W / 2, VIEW_H * 0.46);
  ctx.font = '800 26px "Trebuchet MS", sans-serif';
  ctx.lineWidth = 6; ctx.strokeStyle = "rgba(20,16,40,0.85)";
  ctx.strokeText("3 LAPS · 8 KARTS · FIRST ACROSS THE LINE WINS", VIEW_W / 2, VIEW_H * 0.46 + 58);
  ctx.fillStyle = "#fff6e0";
  ctx.fillText("3 LAPS · 8 KARTS · FIRST ACROSS THE LINE WINS", VIEW_W / 2, VIEW_H * 0.46 + 58);
}

export function drawTitle(ctx, time) {
  ctx.fillStyle = "rgba(13,17,36,0.42)";
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(ctx, VIEW_W / 2 - 430, 92, 860, 470, "rgba(16,20,44,0.9)");
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffb020";
  ctx.font = '900 30px "Trebuchet MS", sans-serif';
  ctx.fillText("★  S U N S E T   G R A N D   P R I X  ★", VIEW_W / 2, 158);
  ctx.fillStyle = "#fff6e0";
  ctx.font = '900 92px "Trebuchet MS", sans-serif';
  ctx.fillText("LANTERN BAY", VIEW_W / 2, 248);
  ctx.fillStyle = "#ffd23e";
  ctx.font = '900 54px "Trebuchet MS", sans-serif';
  ctx.fillText("GRAND PRIX", VIEW_W / 2, 312);
  ctx.fillStyle = "#bfe3ff";
  ctx.font = '800 27px "Trebuchet MS", sans-serif';
  ctx.fillText("3 Laps · 8 Karts · 6 Items · 1 Shortcut under the pier", VIEW_W / 2, 362);

  const items = ["▲ Boost", "◠ Peel", "● Glow Orb", "○ Shield", "∩ Magnet", "★ Moonflare"];
  ctx.font = '800 22px "Trebuchet MS", sans-serif';
  items.forEach((label, i) => {
    const x = VIEW_W / 2 - 330 + (i % 3) * 230;
    const y = 412 + Math.floor(i / 3) * 42;
    ctx.fillStyle = ["#ffb020", "#ffe23e", "#ff7ad9", "#7ad9ff", "#ff5d5d", "#fff3a8"][i];
    ctx.fillText(label, x + 80, y);
  });

  ctx.fillStyle = "#fff6e0";
  ctx.font = '700 23px "Trebuchet MS", sans-serif';
  ctx.fillText("Drive: ← → ↑ ↓ or WASD (mouse steers too)   ·   Drift: SHIFT   ·   Item: SPACE", VIEW_W / 2, 516);
  if (Math.sin(time * 3.2) > -0.25) {
    ctx.fillStyle = "#7dff9a";
    ctx.font = '900 34px "Trebuchet MS", sans-serif';
    ctx.fillText("PRESS ENTER TO RACE", VIEW_W / 2, 592);
  }
}

export function drawFinish(ctx, results, playerPlace) {
  ctx.fillStyle = "rgba(13,17,36,0.45)";
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(ctx, VIEW_W / 2 - 340, 74, 680, 620, "rgba(16,20,44,0.93)");
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffd23e";
  ctx.font = '900 58px "Trebuchet MS", sans-serif';
  ctx.fillText(playerPlace === 1 ? "🏆 YOU WIN!" : "FINISH — " + ordinal(playerPlace), VIEW_W / 2, 152);
  ctx.fillStyle = "#bfe3ff";
  ctx.font = '800 23px "Trebuchet MS", sans-serif';
  ctx.fillText("Lantern Bay Grand Prix · final standings", VIEW_W / 2, 190);
  results.forEach((r, i) => {
    const y = 246 + i * 52;
    if (r.you) {
      ctx.fillStyle = "rgba(255,210,62,0.2)";
      roundRect(ctx, VIEW_W / 2 - 300, y - 34, 600, 46, 10); ctx.fill();
    }
    ctx.fillStyle = r.color;
    ctx.beginPath(); ctx.arc(VIEW_W / 2 - 258, y - 10, 13, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#fff6e0";
    ctx.font = '900 28px "Trebuchet MS", sans-serif';
    ctx.textAlign = "left";
    ctx.fillText((i + 1) + ".  " + r.name, VIEW_W / 2 - 228, y);
    ctx.textAlign = "right";
    ctx.fillStyle = "#ffe9c4";
    ctx.font = '700 25px "Trebuchet MS", sans-serif';
    ctx.fillText(r.time, VIEW_W / 2 + 282, y);
    ctx.textAlign = "center";
  });
  ctx.fillStyle = "#7dff9a";
  ctx.font = '900 27px "Trebuchet MS", sans-serif';
  ctx.fillText("PRESS ENTER TO RACE AGAIN", VIEW_W / 2, 662);
}

function ordinal(n) {
  return n + (["th", "st", "nd", "rd"][n] || "th");
}

export { ROAD_WIDTH };
