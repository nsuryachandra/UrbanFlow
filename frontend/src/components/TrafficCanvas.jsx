import React, { useEffect, useMemo, useRef, useState } from "react";
import { Maximize2, Minimize2, RotateCcw, ZoomIn, ZoomOut } from "lucide-react";
import { buildVehicleIndex, computeVehiclesAtTime, ROADS } from "../lib/playback";

const WORLD_SIZE = 760;
const HALF = WORLD_SIZE / 2;
const ROAD_HALF = 70;
const STOP_POS = 96;
const CROSSWALK_INNER = 76;
const CROSSWALK_OUTER = 96;
const OUTER_LANE = 46;
const INNER_LANE = 22;
const EXT = 1100;

const COLORS = {
  ground: "#EDF0F4",
  groundAlt: "#E5EAEF",
  sidewalk: "#DCE1E7",
  asphalt: "#343A40",
  asphaltDeep: "#272B30",
  lawn: "#B9DBBD",
  lawnLight: "#CCE8CE",
  blue: "#3B82F6",
  green: "#22C55E",
  amber: "#F59E0B",
  red: "#EF4444",
  accent: "#007F73",
};

const TREES = [
  { x: -326, y: -178, r: 16 },
  { x: -168, y: -322, r: 13 },
  { x: -120, y: -158, r: 15 },
  { x: -284, y: -244, r: 11 },
  { x: 140, y: -160, r: 16 },
  { x: 330, y: -182, r: 14 },
  { x: 300, y: -330, r: 12 },
  { x: 198, y: -128, r: 10 },
  { x: -330, y: 180, r: 16 },
  { x: -158, y: 148, r: 13 },
  { x: -142, y: 332, r: 15 },
  { x: -262, y: 222, r: 11 },
  { x: 150, y: 300, r: 15 },
  { x: 332, y: 148, r: 16 },
  { x: 360, y: 300, r: 12 },
  { x: 232, y: 188, r: 10 },
];

const BUILDINGS = [
  { x: -352, y: -350, w: 100, h: 74, roof: "#E4E9EF", tone: "#D8E0E8" },
  { x: -216, y: -360, w: 62, h: 50, roof: "#EDF1F5", tone: "#E1E7EE" },
  { x: 118, y: -352, w: 88, h: 64, roof: "#DCE3EB", tone: "#CFD8E2" },
  { x: 256, y: -318, w: 64, h: 46, roof: "#E8EDF3", tone: "#DBE2EA" },
  { x: -350, y: 296, w: 78, h: 66, roof: "#E1E7EE", tone: "#D4DCE6" },
  { x: -212, y: 302, w: 54, h: 44, roof: "#EDF1F6", tone: "#E0E6ED" },
  { x: 126, y: 118, w: 58, h: 48, roof: "#D8E0E9", tone: "#CBD5E1" },
  { x: 218, y: 232, w: 114, h: 84, roof: "#E5EAF0", tone: "#D8DFE8" },
  { x: 306, y: 330, w: 60, h: 44, roof: "#DEE5ED", tone: "#D1DAE4" },
];

const PLANTERS = [
  [-96, -188], [96, 188], [188, 96], [-188, -96], [-96, 196], [196, -96],
];

function getApproachVector(roadIdx) {
  switch (roadIdx) {
    case 0:
      return {
        slStop: { x: OUTER_LANE, y: -STOP_POS },
        rStop: { x: INNER_LANE, y: -STOP_POS },
        back: { x: 0, y: -1 },
        heading: Math.PI / 2,
      };
    case 1:
      return {
        slStop: { x: -OUTER_LANE, y: STOP_POS },
        rStop: { x: -INNER_LANE, y: STOP_POS },
        back: { x: 0, y: 1 },
        heading: -Math.PI / 2,
      };
    case 2:
      return {
        slStop: { x: STOP_POS, y: OUTER_LANE },
        rStop: { x: STOP_POS, y: INNER_LANE },
        back: { x: 1, y: 0 },
        heading: Math.PI,
      };
    case 3:
    default:
      return {
        slStop: { x: -STOP_POS, y: -OUTER_LANE },
        rStop: { x: -STOP_POS, y: -INNER_LANE },
        back: { x: -1, y: 0 },
        heading: 0,
      };
  }
}

export function getMovementPathPoints(fromIdx, toIdx) {
  const key = `${fromIdx}-${toIdx}`;
  switch (key) {
    case "0-1":
      return { p0: [OUTER_LANE, -STOP_POS], p1: [OUTER_LANE, -30], p2: [OUTER_LANE, 30], p3: [OUTER_LANE, STOP_POS + 24] };
    case "1-0":
      return { p0: [-OUTER_LANE, STOP_POS], p1: [-OUTER_LANE, 30], p2: [-OUTER_LANE, -30], p3: [-OUTER_LANE, -STOP_POS - 24] };
    case "2-3":
      return { p0: [STOP_POS, OUTER_LANE], p1: [30, OUTER_LANE], p2: [-30, OUTER_LANE], p3: [-STOP_POS - 24, OUTER_LANE] };
    case "3-2":
      return { p0: [-STOP_POS, -OUTER_LANE], p1: [-30, -OUTER_LANE], p2: [30, -OUTER_LANE], p3: [STOP_POS + 24, -OUTER_LANE] };
    case "0-2":
      return { p0: [OUTER_LANE, -STOP_POS], p1: [OUTER_LANE, -OUTER_LANE], p2: [OUTER_LANE, -OUTER_LANE], p3: [STOP_POS + 24, -OUTER_LANE] };
    case "1-3":
      return { p0: [-OUTER_LANE, STOP_POS], p1: [-OUTER_LANE, OUTER_LANE], p2: [-OUTER_LANE, OUTER_LANE], p3: [-STOP_POS - 24, OUTER_LANE] };
    case "2-1":
      return { p0: [STOP_POS, OUTER_LANE], p1: [OUTER_LANE, OUTER_LANE], p2: [OUTER_LANE, OUTER_LANE], p3: [OUTER_LANE, STOP_POS + 24] };
    case "3-0":
      return { p0: [-STOP_POS, -OUTER_LANE], p1: [-OUTER_LANE, -OUTER_LANE], p2: [-OUTER_LANE, -OUTER_LANE], p3: [-OUTER_LANE, -STOP_POS - 24] };
    case "0-3":
      return { p0: [INNER_LANE, -STOP_POS], p1: [INNER_LANE, INNER_LANE], p2: [INNER_LANE, INNER_LANE], p3: [-STOP_POS - 24, INNER_LANE] };
    case "1-2":
      return { p0: [-INNER_LANE, STOP_POS], p1: [-INNER_LANE, -INNER_LANE], p2: [-INNER_LANE, -INNER_LANE], p3: [STOP_POS + 24, -INNER_LANE] };
    case "2-0":
      return { p0: [STOP_POS, INNER_LANE], p1: [-INNER_LANE, INNER_LANE], p2: [-INNER_LANE, INNER_LANE], p3: [-INNER_LANE, -STOP_POS - 24] };
    case "3-1":
    default:
      return { p0: [-STOP_POS, -INNER_LANE], p1: [INNER_LANE, -INNER_LANE], p2: [INNER_LANE, -INNER_LANE], p3: [INNER_LANE, STOP_POS + 24] };
  }
}

function evalCubicBezier(pts, t) {
  const u = 1 - t;
  const tt = t * t;
  const uu = u * u;
  const uuu = uu * u;
  const ttt = tt * t;

  const x = uuu * pts.p0[0] + 3 * uu * t * pts.p1[0] + 3 * u * tt * pts.p2[0] + ttt * pts.p3[0];
  const y = uuu * pts.p0[1] + 3 * uu * t * pts.p1[1] + 3 * u * tt * pts.p2[1] + ttt * pts.p3[1];
  const dx = 3 * uu * (pts.p1[0] - pts.p0[0]) + 6 * u * t * (pts.p2[0] - pts.p1[0]) + 3 * tt * (pts.p3[0] - pts.p2[0]);
  const dy = 3 * uu * (pts.p1[1] - pts.p0[1]) + 6 * u * t * (pts.p2[1] - pts.p1[1]) + 3 * tt * (pts.p3[1] - pts.p2[1]);

  return { x, y, angle: Math.atan2(dy, dx) };
}

function shade(hex, amount) {
  const value = hex.replace("#", "");
  const full = value.length === 3 ? value.split("").map((c) => c + c).join("") : value;
  const num = parseInt(full, 16);
  const r = Math.round(Math.min(255, Math.max(0, ((num >> 16) & 255) + amount)));
  const g = Math.round(Math.min(255, Math.max(0, ((num >> 8) & 255) + amount)));
  const b = Math.round(Math.min(255, Math.max(0, (num & 255) + amount)));
  return `rgb(${r},${g},${b})`;
}

function roundRectPath(ctx, x, y, w, h, r) {
  const radius = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
}

/* ── Vehicle illustration (canvas, top-down) ─────────────────── */

function drawVehicle(ctx, x, y, angle, visual, isStopped) {
  const { kind, length, width, color } = visual;
  const l = length;
  const w = width;

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);

  // Ground shadow
  ctx.fillStyle = "rgba(16,24,40,0.24)";
  roundRectPath(ctx, -l / 2 + 1.8, -w / 2 + 2.6, l, w, kind === "rickshaw" ? 3.4 : 3);
  ctx.fill();

  // Wheels
  ctx.fillStyle = "rgba(17,24,39,0.82)";
  ctx.fillRect(-l * 0.32, -w / 2 - 0.6, l * 0.18, 1.8);
  ctx.fillRect(l * 0.14, -w / 2 - 0.6, l * 0.18, 1.8);
  ctx.fillRect(-l * 0.32, w / 2 - 1.2, l * 0.18, 1.8);
  ctx.fillRect(l * 0.14, w / 2 - 1.2, l * 0.18, 1.8);

  // Body
  const bodyGradient = ctx.createLinearGradient(0, -w / 2, 0, w / 2);
  bodyGradient.addColorStop(0, shade(color, 26));
  bodyGradient.addColorStop(0.45, color);
  bodyGradient.addColorStop(1, shade(color, -30));
  ctx.fillStyle = bodyGradient;
  roundRectPath(ctx, -l / 2, -w / 2, l, w, kind === "rickshaw" ? 3.6 : 2.8);
  ctx.fill();

  // Edge highlight
  ctx.strokeStyle = "rgba(255,255,255,0.34)";
  ctx.lineWidth = 0.7;
  roundRectPath(ctx, -l / 2 + 0.4, -w / 2 + 0.5, l - 0.8, w - 1, 2.6);
  ctx.stroke();

  if (kind === "bus") {
    ctx.fillStyle = "rgba(248,250,252,0.9)";
    roundRectPath(ctx, -l / 2 + 3, -w / 2 + 1.6, l - 11, w - 3.2, 1.6);
    ctx.fill();
    ctx.fillStyle = "rgba(51,65,85,0.72)";
    for (let i = 0; i < 4; i += 1) {
      roundRectPath(ctx, -l / 2 + 4.5 + i * 5.4, -w / 2 + 2.4, 3.6, w - 4.8, 1);
      ctx.fill();
    }
    ctx.fillStyle = "rgba(22,24,29,0.7)";
    ctx.fillRect(l / 2 - 6.2, -w / 2 + 1.6, 3.8, w - 3.2);
    ctx.fillStyle = "rgba(255,255,255,0.55)";
    ctx.fillRect(-l / 2 + 2, w / 2 - 2.4, l - 10, 0.9);
    ctx.fillStyle = "rgba(22,24,29,0.2)";
    ctx.fillRect(-l / 2 + 2, -w / 2 + 2.2, l - 10, 0.9);
  } else if (kind === "rickshaw") {
    ctx.fillStyle = "rgba(22,24,29,0.76)";
    roundRectPath(ctx, -l / 2 + 1.4, -w / 2 + 1.2, l * 0.5, w - 2.4, 2);
    ctx.fill();
    ctx.fillStyle = shade(color, 28);
    roundRectPath(ctx, -l / 2 + 1.8, -w / 2 + 1.8, l * 0.32, w - 3.6, 1.6);
    ctx.fill();
    ctx.fillStyle = "rgba(248,250,252,0.86)";
    roundRectPath(ctx, l / 2 - 5.4, -w / 2 + 1.4, 3, w - 2.8, 1.2);
    ctx.fill();
    ctx.fillStyle = "#334155";
    ctx.fillRect(-l / 2 + 3.2, -w / 2 + 2.2, 1.2, w - 4.4);
  } else {
    // Cabin / roof
    const cabinW = l * 0.46;
    const cabinX = -l * 0.12;
    ctx.fillStyle = "rgba(248,250,252,0.94)";
    roundRectPath(ctx, cabinX, -w / 2 + 1.8, cabinW, w - 3.6, 2);
    ctx.fill();

    // Windscreen + rear glass
    const glass = ctx.createLinearGradient(0, -w / 2, 0, w / 2);
    glass.addColorStop(0, "rgba(30,41,59,0.86)");
    glass.addColorStop(0.5, "rgba(71,85,105,0.58)");
    glass.addColorStop(1, "rgba(15,23,42,0.86)");
    ctx.fillStyle = glass;
    roundRectPath(ctx, cabinX + cabinW - 1.8, -w / 2 + 2.4, 3, w - 4.8, 1);
    ctx.fill();
    roundRectPath(ctx, cabinX - 1.2, -w / 2 + 2.4, 2.6, w - 4.8, 1);
    ctx.fill();

    // Hood + boot crease
    ctx.strokeStyle = "rgba(255,255,255,0.18)";
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.moveTo(l / 2 - 2.8, -w / 2 + 2.2);
    ctx.lineTo(l / 2 - 2.8, w / 2 - 2.2);
    ctx.moveTo(-l / 2 + 2.4, -w / 2 + 2.2);
    ctx.lineTo(-l / 2 + 2.4, w / 2 - 2.2);
    ctx.stroke();

    // Side mirrors
    ctx.fillStyle = shade(color, -20);
    ctx.fillRect(cabinX + cabinW - 0.6, -w / 2 - 1.2, 1.8, 1.4);
    ctx.fillRect(cabinX + cabinW - 0.6, w / 2 - 0.2, 1.8, 1.4);
  }

  // Headlights
  ctx.fillStyle = "rgba(255,248,220,0.96)";
  roundRectPath(ctx, l / 2 - 1.8, -w / 2 + 1.3, 1.6, 2.2, 0.6);
  ctx.fill();
  roundRectPath(ctx, l / 2 - 1.8, w / 2 - 3.5, 1.6, 2.2, 0.6);
  ctx.fill();

  // Taillights
  ctx.fillStyle = isStopped ? "rgba(239,68,68,1)" : "rgba(185,28,28,0.9)";
  roundRectPath(ctx, -l / 2 + 0.2, -w / 2 + 1.2, 1.4, 2, 0.5);
  ctx.fill();
  roundRectPath(ctx, -l / 2 + 0.2, w / 2 - 3.2, 1.4, 2, 0.5);
  ctx.fill();

  ctx.restore();
}

/* ── Signal head ─────────────────────────────────────────────── */

function drawSignalHead(ctx, x, y, slColor, rColor, label) {
  const colorMap = { green: COLORS.green, yellow: COLORS.amber, red: COLORS.red };
  const sl = colorMap[slColor] || COLORS.red;
  const right = colorMap[rColor] || COLORS.red;

  ctx.save();
  ctx.translate(x, y);

  // Mount point / pole
  ctx.fillStyle = "rgba(22,24,29,0.22)";
  ctx.beginPath();
  ctx.arc(0.8, 10.5, 4.4, 0, Math.PI * 2);
  ctx.fill();

  // Glow pools
  if (slColor === "green") {
    ctx.fillStyle = "rgba(34,197,94,0.18)";
    ctx.beginPath();
    ctx.arc(-9, -1, 13, 0, Math.PI * 2);
    ctx.fill();
  }
  if (rColor === "green") {
    ctx.fillStyle = "rgba(34,197,94,0.18)";
    ctx.beginPath();
    ctx.arc(9, -1, 13, 0, Math.PI * 2);
    ctx.fill();
  }

  const head = ctx.createLinearGradient(0, -13, 0, 13);
  head.addColorStop(0, "#39424D");
  head.addColorStop(1, "#171A1F");
  ctx.fillStyle = head;
  roundRectPath(ctx, -21, -12, 42, 24, 5);
  ctx.fill();
  ctx.strokeStyle = "rgba(255, 255, 255, 0.16)";
  ctx.lineWidth = 0.8;
  ctx.stroke();

  // Lamps with inner highlight
  ctx.fillStyle = sl;
  ctx.beginPath();
  ctx.arc(-9, -1, 4.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.45)";
  ctx.beginPath();
  ctx.arc(-10.2, -2.2, 1.2, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = right;
  ctx.beginPath();
  ctx.arc(9, -1, 4.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.45)";
  ctx.beginPath();
  ctx.arc(7.8, -2.2, 1.2, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#C7D0DA";
  ctx.font = "600 6.5px 'IBM Plex Mono', monospace";
  ctx.textAlign = "center";
  ctx.fillText("S/L", -9, 9.6);
  ctx.fillText("R", 9, 9.6);

  if (label) {
    ctx.fillStyle = "rgba(22,24,29,0.72)";
    ctx.font = "700 8.5px 'Sora', sans-serif";
    ctx.fillText(label, 0, -17);
  }
  ctx.restore();
}

/* ── Environment illustration helpers ────────────────────────── */

function drawTree(ctx, x, y, r) {
  ctx.fillStyle = "rgba(16,24,40,0.14)";
  ctx.beginPath();
  ctx.ellipse(x + r * 0.38, y + r * 0.42, r * 0.94, r * 0.72, 0.3, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#4E8C5F";
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#6FA976";
  ctx.beginPath();
  ctx.arc(x - r * 0.28, y - r * 0.26, r * 0.66, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#8DC190";
  ctx.beginPath();
  ctx.arc(x - r * 0.4, y - r * 0.38, r * 0.3, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "rgba(36,93,56,0.45)";
  ctx.beginPath();
  ctx.arc(x + r * 0.22, y + r * 0.2, r * 0.16, 0, Math.PI * 2);
  ctx.fill();
}

function drawBuilding(ctx, b) {
  // Paved lot
  ctx.fillStyle = "rgba(218,224,231,0.72)";
  roundRectPath(ctx, b.x - 9, b.y - 9, b.w + 18, b.h + 18, 10);
  ctx.fill();

  // Cast shadow
  ctx.fillStyle = "rgba(16,24,40,0.15)";
  roundRectPath(ctx, b.x + 6, b.y + 9, b.w, b.h, 6);
  ctx.fill();

  // Roof volume
  const roof = ctx.createLinearGradient(b.x, b.y, b.x + b.w, b.y + b.h);
  roof.addColorStop(0, shade(b.roof, 12));
  roof.addColorStop(1, shade(b.tone, -4));
  ctx.fillStyle = roof;
  roundRectPath(ctx, b.x, b.y, b.w, b.h, 5);
  ctx.fill();
  ctx.strokeStyle = "rgba(22,24,29,0.15)";
  ctx.lineWidth = 0.9;
  ctx.stroke();

  // Parapet inset
  ctx.strokeStyle = "rgba(255, 255, 255, 0.4)";
  ctx.lineWidth = 1.2;
  roundRectPath(ctx, b.x + 5, b.y + 5, b.w - 10, b.h - 10, 3);
  ctx.stroke();

  // Rooftop equipment
  ctx.fillStyle = "rgba(22,24,29,0.1)";
  roundRectPath(ctx, b.x + b.w * 0.38, b.y + b.h * 0.34, b.w * 0.28, b.h * 0.23, 2);
  ctx.fill();
  ctx.fillStyle = "rgba(255, 255, 255, 0.32)";
  roundRectPath(ctx, b.x + b.w * 0.12, b.y + b.h * 0.16, b.w * 0.16, b.h * 0.1, 1.5);
  ctx.fill();
  ctx.fillStyle = "rgba(22,24,29,0.08)";
  roundRectPath(ctx, b.x + b.w * 0.68, b.y + b.h * 0.68, b.w * 0.16, b.h * 0.12, 1.5);
  ctx.fill();

  // Service stripe
  ctx.strokeStyle = "rgba(22,24,29,0.07)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(b.x + 8, b.y + b.h - 9);
  ctx.lineTo(b.x + b.w - 8, b.y + b.h - 9);
  ctx.stroke();
}

function drawPlanter(ctx, x, y) {
  ctx.fillStyle = "rgba(22,24,29,0.12)";
  roundRectPath(ctx, x - 7, y - 4, 15, 11, 3);
  ctx.fill();
  ctx.fillStyle = "#D7DEE6";
  roundRectPath(ctx, x - 7.5, y - 6, 15, 11, 3);
  ctx.fill();
  ctx.fillStyle = "#6FA976";
  ctx.beginPath();
  ctx.arc(x - 2.8, y - 5.5, 3.8, 0, Math.PI * 2);
  ctx.arc(x + 3, y - 4.5, 3.2, 0, Math.PI * 2);
  ctx.fill();
}

function drawStreetLamp(ctx, x, y) {
  const glow = ctx.createRadialGradient(x, y, 1, x, y, 22);
  glow.addColorStop(0, "rgba(255,232,170,0.32)");
  glow.addColorStop(1, "rgba(255,232,170,0)");
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, y, 22, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "rgba(22,24,29,0.22)";
  ctx.beginPath();
  ctx.arc(x + 1.5, y + 2, 3.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#3B4450";
  ctx.beginPath();
  ctx.arc(x, y, 2.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#FEF3C7";
  ctx.beginPath();
  ctx.arc(x, y, 1.3, 0, Math.PI * 2);
  ctx.fill();
}

function drawQuadrant(ctx, x0, y0, x1, y1, innerX, innerY, tone) {
  const x = Math.min(x0, x1);
  const y = Math.min(y0, y1);
  const w = Math.abs(x1 - x0);
  const h = Math.abs(y1 - y0);

  // Lawn base (gradient anchored around the visible junction corner)
  const gx0 = innerX === x + w ? innerX - 420 : innerX;
  const gy0 = innerY === y + h ? innerY - 420 : innerY;
  const lawn = ctx.createLinearGradient(gx0, gy0, gx0 + 420, gy0 + 420);
  lawn.addColorStop(0, shade(tone, 10));
  lawn.addColorStop(1, shade(tone, -8));
  ctx.fillStyle = lawn;
  ctx.fillRect(x, y, w, h);

  // Mowing stripes aligned from the inner corner so they stay consistent at any zoom
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  const stripeStart = Math.floor((x - innerX) / 30) * 30 + innerX;
  for (let sx = stripeStart; sx < x + w; sx += 30) {
    ctx.fillStyle = "rgba(255, 255, 255, 0.055)";
    ctx.fillRect(sx, y, 15, h);
  }
  ctx.restore();

  // Rounded inner curb: carve a quarter circle of pavement at the corner nearest the junction
  const radius = 28;
  const quarter = Math.PI / 2;

  let from = 0;
  if (innerX === x + w && innerY === y + h) from = Math.PI;
  else if (innerX === x && innerY === y + h) from = -quarter;
  else if (innerX === x + w && innerY === y) from = quarter;
  else from = 0;

  ctx.fillStyle = COLORS.sidewalk;
  ctx.beginPath();
  ctx.moveTo(innerX, innerY);
  ctx.arc(innerX, innerY, radius, from, from + quarter);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = "rgba(22,24,29,0.14)";
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(innerX, innerY, radius, from, from + quarter);
  ctx.stroke();

  ctx.strokeStyle = "rgba(255, 255, 255, 0.22)";
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 1.5, y + 1.5, w - 3, h - 3);
}

function drawEnvironment(ctx, viewRadius) {
  // Ambient background
  const base = ctx.createLinearGradient(-HALF, -HALF, HALF, HALF);
  base.addColorStop(0, "#F0F3F6");
  base.addColorStop(0.55, COLORS.ground);
  base.addColorStop(1, COLORS.groundAlt);
  ctx.fillStyle = base;
  ctx.fillRect(-EXT, -EXT, EXT * 2, EXT * 2);

  // Sidewalk bands flanking the carriageways
  ctx.fillStyle = COLORS.sidewalk;
  ctx.fillRect(-88, -EXT, 18, EXT * 2);
  ctx.fillRect(70, -EXT, 18, EXT * 2);
  ctx.fillRect(-EXT, -88, EXT * 2, 18);
  ctx.fillRect(-EXT, 70, EXT * 2, 18);

  // Sidewalk seams
  ctx.strokeStyle = "rgba(22,24,29,0.06)";
  ctx.lineWidth = 1;
  for (let t = -EXT; t < EXT; t += 26) {
    ctx.beginPath();
    ctx.moveTo(-88, t);
    ctx.lineTo(-70, t);
    ctx.moveTo(70, t);
    ctx.lineTo(88, t);
    ctx.moveTo(t, -88);
    ctx.lineTo(t, -70);
    ctx.moveTo(t, 70);
    ctx.lineTo(t, 88);
    ctx.stroke();
  }

  // Corner blocks extending seamlessly to canvas boundaries
  drawQuadrant(ctx, -EXT, -EXT, -88, -88, -88, -88, "#BADEBD");
  drawQuadrant(ctx, 88, -EXT, EXT, -88, 88, -88, "#C2E3C5");
  drawQuadrant(ctx, -EXT, 88, -88, EXT, -88, 88, "#B3D7B7");
  drawQuadrant(ctx, 88, 88, EXT, EXT, 88, 88, "#C7E6C9");

  // Carriageways
  const vert = ctx.createLinearGradient(-ROAD_HALF, 0, ROAD_HALF, 0);
  vert.addColorStop(0, "#30363D");
  vert.addColorStop(0.5, "#3A4148");
  vert.addColorStop(1, "#30363C");
  ctx.fillStyle = vert;
  ctx.fillRect(-ROAD_HALF, -EXT, ROAD_HALF * 2, EXT * 2);

  const horiz = ctx.createLinearGradient(0, -ROAD_HALF, 0, ROAD_HALF);
  horiz.addColorStop(0, "#30363D");
  horiz.addColorStop(0.5, "#3A4148");
  horiz.addColorStop(1, "#30363C");
  ctx.fillStyle = horiz;
  ctx.fillRect(-EXT, -ROAD_HALF, EXT * 2, ROAD_HALF * 2);

  // Asphalt grain across the full carriageway extent
  let seed = 91;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 820; i += 1) {
    const onVertical = rand() > 0.5;
    const x = onVertical ? (rand() * 2 - 1) * ROAD_HALF : (rand() * 2 - 1) * EXT;
    const y = onVertical ? (rand() * 2 - 1) * EXT : (rand() * 2 - 1) * ROAD_HALF;
    ctx.fillStyle = rand() > 0.5 ? "rgba(255,255,255,0.05)" : "rgba(10,14,20,0.10)";
    ctx.beginPath();
    ctx.arc(x, y, rand() * 1.2 + 0.4, 0, Math.PI * 2);
    ctx.fill();
  }

  // Tire treads extending along all four approaches
  ctx.strokeStyle = "rgba(15,23,32,0.08)";
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.moveTo(OUTER_LANE - 4, -EXT);
  ctx.lineTo(OUTER_LANE - 4, -STOP_POS - 12);
  ctx.moveTo(INNER_LANE + 2, -EXT);
  ctx.lineTo(INNER_LANE + 2, -STOP_POS - 12);
  ctx.moveTo(-OUTER_LANE + 4, STOP_POS + 12);
  ctx.lineTo(-OUTER_LANE + 4, EXT);
  ctx.moveTo(-INNER_LANE - 2, STOP_POS + 12);
  ctx.lineTo(-INNER_LANE - 2, EXT);
  ctx.moveTo(STOP_POS + 12, OUTER_LANE - 4);
  ctx.lineTo(EXT, OUTER_LANE - 4);
  ctx.moveTo(STOP_POS + 12, INNER_LANE + 2);
  ctx.lineTo(EXT, INNER_LANE + 2);
  ctx.moveTo(-EXT, -OUTER_LANE + 4);
  ctx.lineTo(-STOP_POS - 12, -OUTER_LANE + 4);
  ctx.moveTo(-EXT, -INNER_LANE - 2);
  ctx.lineTo(-STOP_POS - 12, -INNER_LANE - 2);
  ctx.stroke();

  // Curb shadows at road edges
  ctx.strokeStyle = "rgba(16,24,40,0.22)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-ROAD_HALF, -EXT);
  ctx.lineTo(-ROAD_HALF, -STOP_POS);
  ctx.moveTo(ROAD_HALF, -EXT);
  ctx.lineTo(ROAD_HALF, -STOP_POS);
  ctx.moveTo(-ROAD_HALF, STOP_POS);
  ctx.lineTo(-ROAD_HALF, EXT);
  ctx.moveTo(ROAD_HALF, STOP_POS);
  ctx.lineTo(ROAD_HALF, EXT);
  ctx.stroke();

  ctx.strokeStyle = "rgba(255, 255, 255, 0.22)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-ROAD_HALF + 1.5, -EXT);
  ctx.lineTo(-ROAD_HALF + 1.5, -STOP_POS);
  ctx.moveTo(ROAD_HALF - 1.5, -EXT);
  ctx.lineTo(ROAD_HALF - 1.5, -STOP_POS);
  ctx.stroke();

  // Edge lines extending continuously to canvas edges
  ctx.strokeStyle = "rgba(255, 255, 255, 0.5)";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-ROAD_HALF + 6, -EXT);
  ctx.lineTo(-ROAD_HALF + 6, -STOP_POS - 8);
  ctx.moveTo(ROAD_HALF - 6, -EXT);
  ctx.lineTo(ROAD_HALF - 6, -STOP_POS - 8);
  ctx.moveTo(-ROAD_HALF + 6, STOP_POS + 8);
  ctx.lineTo(-ROAD_HALF + 6, EXT);
  ctx.moveTo(ROAD_HALF - 6, STOP_POS + 8);
  ctx.lineTo(ROAD_HALF - 6, EXT);
  ctx.moveTo(-EXT, -ROAD_HALF + 6);
  ctx.lineTo(-STOP_POS - 8, -ROAD_HALF + 6);
  ctx.moveTo(-EXT, ROAD_HALF - 6);
  ctx.lineTo(-STOP_POS - 8, ROAD_HALF - 6);
  ctx.moveTo(STOP_POS + 8, -ROAD_HALF + 6);
  ctx.lineTo(EXT, -ROAD_HALF + 6);
  ctx.moveTo(STOP_POS + 8, ROAD_HALF - 6);
  ctx.lineTo(EXT, ROAD_HALF - 6);
  ctx.stroke();

  // Double yellow medians extending continuously
  ctx.strokeStyle = "#EAB308";
  ctx.lineWidth = 1.7;
  ctx.beginPath();
  ctx.moveTo(-2.2, -EXT);
  ctx.lineTo(-2.2, -STOP_POS);
  ctx.moveTo(2.2, -EXT);
  ctx.lineTo(2.2, -STOP_POS);
  ctx.moveTo(-2.2, STOP_POS);
  ctx.lineTo(-2.2, EXT);
  ctx.moveTo(2.2, STOP_POS);
  ctx.lineTo(2.2, EXT);
  ctx.moveTo(-EXT, -2.2);
  ctx.lineTo(-STOP_POS, -2.2);
  ctx.moveTo(-EXT, 2.2);
  ctx.lineTo(-STOP_POS, 2.2);
  ctx.moveTo(STOP_POS, -2.2);
  ctx.lineTo(EXT, -2.2);
  ctx.moveTo(STOP_POS, 2.2);
  ctx.lineTo(EXT, 2.2);
  ctx.stroke();

  // Dashed lane dividers extending continuously
  ctx.strokeStyle = "rgba(255, 255, 255, 0.52)";
  ctx.lineWidth = 1.4;
  ctx.setLineDash([10, 12]);
  ctx.beginPath();
  for (const lane of [-34, 34]) {
    ctx.moveTo(lane, -EXT);
    ctx.lineTo(lane, -STOP_POS);
    ctx.moveTo(lane, STOP_POS);
    ctx.lineTo(lane, EXT);
    ctx.moveTo(-EXT, lane);
    ctx.lineTo(-STOP_POS, lane);
    ctx.moveTo(STOP_POS, lane);
    ctx.lineTo(EXT, lane);
  }
  ctx.stroke();
  ctx.setLineDash([]);

  // Zebra crossings
  ctx.fillStyle = "rgba(248,250,252,0.82)";
  for (let offset = -58; offset <= 50; offset += 14) {
    ctx.fillRect(offset, -CROSSWALK_OUTER, 8, CROSSWALK_OUTER - CROSSWALK_INNER);
    ctx.fillRect(offset, CROSSWALK_INNER, 8, CROSSWALK_OUTER - CROSSWALK_INNER);
    ctx.fillRect(-CROSSWALK_OUTER, offset, CROSSWALK_OUTER - CROSSWALK_INNER, 8);
    ctx.fillRect(CROSSWALK_INNER, offset, CROSSWALK_OUTER - CROSSWALK_INNER, 8);
  }

  // Stop lines
  ctx.strokeStyle = "rgba(255,255,255,0.94)";
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(3, -STOP_POS);
  ctx.lineTo(ROAD_HALF - 6, -STOP_POS);
  ctx.moveTo(-ROAD_HALF + 6, STOP_POS);
  ctx.lineTo(-3, STOP_POS);
  ctx.moveTo(STOP_POS, 3);
  ctx.lineTo(STOP_POS, ROAD_HALF - 6);
  ctx.moveTo(-STOP_POS, -ROAD_HALF + 6);
  ctx.lineTo(-STOP_POS, -3);
  ctx.stroke();

  // Approach arrows
  const drawArrow = (x, y, rotation, type) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rotation);
    ctx.strokeStyle = "rgba(255, 255, 255, 0.55)";
    ctx.lineWidth = 1.9;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(-9, 0);
    ctx.lineTo(8, 0);
    ctx.moveTo(8, 0);
    ctx.lineTo(4, -3.4);
    ctx.moveTo(8, 0);
    ctx.lineTo(4, 3.4);
    if (type === "straight_left") {
      ctx.moveTo(-2, 0);
      ctx.lineTo(2, -7);
      ctx.moveTo(2, -7);
      ctx.lineTo(-1.5, -6.4);
      ctx.moveTo(2, -7);
      ctx.lineTo(4.4, -3.8);
    }
    ctx.stroke();
    ctx.restore();
  };

  drawArrow(OUTER_LANE, -136, Math.PI / 2, "straight_left");
  drawArrow(INNER_LANE, -136, Math.PI / 2, "right");
  drawArrow(-OUTER_LANE, 136, -Math.PI / 2, "straight_left");
  drawArrow(-INNER_LANE, 136, -Math.PI / 2, "right");
  drawArrow(136, OUTER_LANE, Math.PI, "straight_left");
  drawArrow(136, INNER_LANE, Math.PI, "right");
  drawArrow(-136, -OUTER_LANE, 0, "straight_left");
  drawArrow(-136, -INNER_LANE, 0, "right");

  // Buildings, landscaping, street furniture
  BUILDINGS.forEach((building) => drawBuilding(ctx, building));
  TREES.forEach((tree) => drawTree(ctx, tree.x, tree.y, tree.r));
  PLANTERS.forEach(([x, y]) => drawPlanter(ctx, x, y));
  [
    [-80, -80], [80, -80], [-80, 80], [80, 80],
    [-108, -250], [108, 250], [250, -108], [-250, 108],
  ].forEach(([x, y]) => drawStreetLamp(ctx, x, y));

  // Soft ambient vignette spanning full canvas without hard box seams
  const vignetteR = Math.max(HALF, viewRadius || HALF) * 1.18;
  const vignette = ctx.createRadialGradient(0, 0, vignetteR * 0.35, 0, 0, vignetteR);
  vignette.addColorStop(0, "rgba(16,24,40,0)");
  vignette.addColorStop(1, "rgba(22,24,29,0.10)");
  ctx.fillStyle = vignette;
  ctx.fillRect(-EXT, -EXT, EXT * 2, EXT * 2);
}

/* ── Component ───────────────────────────────────────────────── */

export default function TrafficCanvas({
  simulation,
  playbackTime = 0,
  title,
  compact = false,
  highlightRoad = null,
  highlightMovement = null,
  heightClass = "h-[520px] lg:h-[600px]",
  fitMode = "cover",
  bottomOverlay,
}) {
  const containerRef = useRef(null);
  const canvasRef = useRef(null);
  const envCacheRef = useRef(null);
  const [zoom, setZoom] = useState(1);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [resizeTick, setResizeTick] = useState(0);

  const vehicleIndex = useMemo(() => buildVehicleIndex(simulation), [simulation]);

  const currentStep = useMemo(() => {
    if (!simulation?.steps?.length) return null;
    const idx = Math.min(simulation.steps.length - 1, Math.max(0, Math.floor(playbackTime)));
    return simulation.steps[idx];
  }, [simulation, playbackTime]);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
      setResizeTick((t) => t + 1);
    };
    const onResize = () => setResizeTick((t) => t + 1);
    document.addEventListener("fullscreenchange", onFsChange);
    window.addEventListener("resize", onResize);
    return () => {
      document.removeEventListener("fullscreenchange", onFsChange);
      window.removeEventListener("resize", onResize);
    };
  }, []);

  const toggleFullscreen = () => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      containerRef.current.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    const pixelWidth = Math.round(rect.width * dpr);
    const pixelHeight = Math.round(rect.height * dpr);
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth;
      canvas.height = pixelHeight;
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, rect.width, rect.height);

    // Compute uniform default zoom from actual canvas dimensions
    const baseScale =
      fitMode === "contain"
        ? Math.min(rect.width / 600, rect.height / 480)
        : Math.max(rect.width, rect.height) / WORLD_SIZE;
    const scale = baseScale * zoom;
    const centerX = rect.width / 2;
    const centerY = rect.height / 2;
    const viewHalfWidth = rect.width / (2 * scale);
    const viewHalfHeight = rect.height / (2 * scale);
    const viewRadius = Math.hypot(viewHalfWidth, viewHalfHeight);
    const cacheKey = `${pixelWidth}x${pixelHeight}|${zoom}|${fitMode}`;

    if (!envCacheRef.current || envCacheRef.current.key !== cacheKey) {
      const offscreen = document.createElement("canvas");
      offscreen.width = pixelWidth;
      offscreen.height = pixelHeight;
      const offCtx = offscreen.getContext("2d");
      offCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      offCtx.translate(centerX, centerY);
      offCtx.scale(scale, scale);
      drawEnvironment(offCtx, viewRadius);
      envCacheRef.current = { key: cacheKey, canvas: offscreen };
    }

    ctx.drawImage(envCacheRef.current.canvas, 0, 0, rect.width, rect.height);

    ctx.save();
    ctx.translate(centerX, centerY);
    ctx.scale(scale, scale);

    const simThresholds = simulation?.config?.thresholds;
    const warnThresh = simThresholds?.moderate ?? 12;
    const heavyThresh = simThresholds?.heavy ?? 28;

    // Approach highlights (selection + queue pressure)
    if (currentStep?.road_queues) {
      const approachRects = [
        [0, -EXT, ROAD_HALF, EXT - STOP_POS],
        [-ROAD_HALF, STOP_POS, ROAD_HALF, EXT - STOP_POS],
        [STOP_POS, 0, EXT - STOP_POS, ROAD_HALF],
        [-EXT, -ROAD_HALF, EXT - STOP_POS, ROAD_HALF],
      ];
      ROADS.forEach((roadName, idx) => {
        const q = currentStep.road_queues[roadName] || 0;
        if (highlightRoad === idx) {
          ctx.fillStyle = "rgba(0,127,115,0.14)";
          ctx.fillRect(...approachRects[idx]);
          const [x, y, w, h] = approachRects[idx];
          ctx.strokeStyle = "rgba(0,127,115,0.55)";
          ctx.lineWidth = 2;
          ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
        } else if (q >= heavyThresh) {
          ctx.fillStyle = "rgba(239,68,68,0.12)";
          ctx.fillRect(...approachRects[idx]);
        } else if (q >= warnThresh) {
          ctx.fillStyle = "rgba(245,158,11,0.12)";
          ctx.fillRect(...approachRects[idx]);
        }
      });
    }

    // Highlighted matrix movement path
    if (highlightMovement && highlightMovement[0] !== highlightMovement[1]) {
      const pts = getMovementPathPoints(highlightMovement[0], highlightMovement[1]);
      ctx.save();
      ctx.lineCap = "round";
      ctx.strokeStyle = "rgba(0,127,115,0.18)";
      ctx.lineWidth = 12;
      ctx.beginPath();
      ctx.moveTo(pts.p0[0], pts.p0[1]);
      ctx.bezierCurveTo(pts.p1[0], pts.p1[1], pts.p2[0], pts.p2[1], pts.p3[0], pts.p3[1]);
      ctx.stroke();

      ctx.strokeStyle = "#00A08F";
      ctx.lineWidth = 4;
      ctx.setLineDash([10, 8]);
      ctx.lineDashOffset = -((playbackTime * 26) % 36);
      ctx.beginPath();
      ctx.moveTo(pts.p0[0], pts.p0[1]);
      ctx.bezierCurveTo(pts.p1[0], pts.p1[1], pts.p2[0], pts.p2[1], pts.p3[0], pts.p3[1]);
      ctx.stroke();
      ctx.setLineDash([]);

      const dotT = (playbackTime * 0.35) % 1;
      const pos = evalCubicBezier(pts, dotT);
      ctx.fillStyle = "rgba(34,197,94,0.22)";
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#F0FDFA";
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, 3.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Vehicles
    const { queuesByRoadLane, crossing } = computeVehiclesAtTime(vehicleIndex, playbackTime);
    const maxVisiblePerLane = compact ? 7 : 8;
    const vehicleSpacing = 27;

    for (let rIdx = 0; rIdx < 4; rIdx += 1) {
      const app = getApproachVector(rIdx);
      for (const laneKey of ["straight_left", "right"]) {
        const list = queuesByRoadLane[rIdx][laneKey];
        const anchor = laneKey === "straight_left" ? app.slStop : app.rStop;
        const visibleCount = Math.min(list.length, maxVisiblePerLane);

        for (let slot = 0; slot < visibleCount; slot += 1) {
          const v = list[slot];
          const age = Math.max(0, playbackTime - v.arrivalTime);
          const targetDist = 14 + slot * vehicleSpacing;
          const spawnDist = Math.max(targetDist, 275);
          const approachProgress = Math.min(1, age / 1.3);
          const eased = 1 - Math.pow(1 - approachProgress, 2);
          const dist = v.isInitial ? targetDist : spawnDist + (targetDist - spawnDist) * eased;

          drawVehicle(
            ctx,
            anchor.x + app.back.x * dist,
            anchor.y + app.back.y * dist,
            app.heading,
            v.visual,
            true
          );
        }

        if (list.length > maxVisiblePerLane) {
          const extra = list.length - maxVisiblePerLane;
          const bx = anchor.x + app.back.x * (16 + maxVisiblePerLane * vehicleSpacing + 20);
          const by = anchor.y + app.back.y * (16 + maxVisiblePerLane * vehicleSpacing + 20);
          ctx.save();
          ctx.fillStyle = "rgba(22,24,29,0.9)";
          roundRectPath(ctx, bx - 21, by - 9, 42, 18, 9);
          ctx.fill();
          ctx.strokeStyle = "rgba(255,255,255,0.3)";
          ctx.lineWidth = 0.8;
          ctx.stroke();
          ctx.fillStyle = "#F8FAFC";
          ctx.font = "600 9px 'IBM Plex Mono', monospace";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(`+${extra}`, bx, by + 0.5);
          ctx.restore();
        }
      }
    }

    for (const cv of crossing) {
      const pts = getMovementPathPoints(cv.fromIdx, cv.toIdx);
      const tNorm = Math.min(1, cv.elapsed / cv.crossDuration);
      if (tNorm < 1) {
        const pos = evalCubicBezier(pts, tNorm);
        drawVehicle(ctx, pos.x, pos.y, pos.angle, cv.visual, false);
      } else {
        const exitElapsed = cv.elapsed - cv.crossDuration;
        const endPos = evalCubicBezier(pts, 1);
        const speed = 95;
        const vx = endPos.x + Math.cos(endPos.angle) * exitElapsed * speed;
        const vy = endPos.y + Math.sin(endPos.angle) * exitElapsed * speed;
        if (Math.abs(vx) < EXT && Math.abs(vy) < EXT) {
          drawVehicle(ctx, vx, vy, endPos.angle, cv.visual, false);
        }
      }
    }

    // Signal heads
    const roadSigs = currentStep?.road_signals || {
      North: { straight_left: "green", right: "red" },
      South: { straight_left: "green", right: "red" },
      East: { straight_left: "red", right: "red" },
      West: { straight_left: "red", right: "red" },
    };
    drawSignalHead(ctx, 102, -108, roadSigs.North.straight_left, roadSigs.North.right, "NORTH");
    drawSignalHead(ctx, -102, 108, roadSigs.South.straight_left, roadSigs.South.right, "SOUTH");
    drawSignalHead(ctx, 108, 102, roadSigs.East.straight_left, roadSigs.East.right, "EAST");
    drawSignalHead(ctx, -108, -102, roadSigs.West.straight_left, roadSigs.West.right, "WEST");

    // Queue chips near the road edges (clamped cleanly inside visible viewport bounds)
    if (currentStep?.road_queues) {
      const topY = fitMode === "contain" ? -Math.min(338, Math.max(150, viewHalfHeight - 54)) : -338;
      const botY = fitMode === "contain" ? Math.min(338, Math.max(140, viewHalfHeight - (bottomOverlay ? 88 : 26))) : 338;
      const sideX = fitMode === "contain" ? Math.min(330, Math.max(170, viewHalfWidth - 50)) : 330;
      const badges = [
        { name: "North", x: fitMode === "contain" ? -40 : 40, y: topY, short: "N" },
        { name: "South", x: fitMode === "contain" ? 40 : -40, y: botY, short: "S" },
        { name: "East", x: sideX, y: fitMode === "contain" ? -40 : 40, short: "E" },
        { name: "West", x: -sideX, y: fitMode === "contain" ? 40 : -40, short: "W" },
      ];
      badges.forEach((b, idx) => {
        const qCount = currentStep.road_queues[b.name] ?? 0;
        const active = highlightRoad === idx;
        const tone = qCount >= heavyThresh ? COLORS.red : qCount >= warnThresh ? COLORS.amber : COLORS.green;
        ctx.save();
        ctx.fillStyle = active ? "rgba(0,127,115,0.94)" : "rgba(255,255,255,0.94)";
        roundRectPath(ctx, b.x - 32, b.y - 11, 64, 22, 7);
        ctx.fill();
        ctx.strokeStyle = active ? "rgba(255,255,255,0.35)" : "rgba(22,24,29,0.12)";
        ctx.lineWidth = 0.9;
        ctx.stroke();
        ctx.fillStyle = active ? "#CCFBF1" : tone;
        ctx.beginPath();
        ctx.arc(b.x - 21, b.y, 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = active ? "#FFFFFF" : "rgba(22,24,29,0.82)";
        ctx.font = "600 8.5px 'IBM Plex Mono', monospace";
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.fillText(b.short, b.x - 14, b.y + 0.5);
        ctx.fillStyle = active ? "#FFFFFF" : "rgba(22,24,29,0.62)";
        ctx.font = "600 9.5px 'IBM Plex Mono', monospace";
        ctx.textAlign = "right";
        ctx.fillText(String(qCount), b.x + 23, b.y + 0.5);
        ctx.restore();
      });
    }

    ctx.restore();
  }, [
    simulation,
    vehicleIndex,
    playbackTime,
    currentStep,
    zoom,
    highlightRoad,
    highlightMovement,
    compact,
    fitMode,
    bottomOverlay,
    isFullscreen,
    resizeTick,
  ]);

  const signalTone =
    currentStep?.signal_state === "green"
      ? "bg-[#22C55E]"
      : currentStep?.signal_state === "yellow"
      ? "bg-[#F59E0B]"
      : "bg-[#EF4444]";

  return (
    <div
      ref={containerRef}
      className={`relative bg-[#EDF0F4] border border-[rgba(22,24,29,0.10)] rounded-[24px] overflow-hidden flex flex-col shadow-[0_2px_4px_rgba(16,24,40,0.04),0_24px_60px_-32px_rgba(16,24,40,0.22)] ${
        isFullscreen ? "h-screen w-screen rounded-none" : heightClass
      }`}
    >
      <div className="absolute inset-x-0 top-0 z-10 p-3 flex items-start justify-between gap-2 pointer-events-none">
        <div className="pointer-events-auto uf-glass rounded-[13px] px-3 py-2 flex items-center gap-2.5 max-w-[75%]">
          {title && (
            <span className="font-display text-[12px] font-bold text-[var(--uf-ink)] truncate">
              {title}
            </span>
          )}
          {currentStep ? (
            <>
              {title && <span className="w-px h-4 bg-[rgba(22,24,29,0.12)]" />}
              <span className={`w-2 h-2 rounded-full ${signalTone}`} />
              <span className="text-[11.5px] font-semibold text-[var(--uf-ink)] truncate">
                {currentStep.phase_label}
              </span>
              <span className="font-mono-num text-[10.5px] font-semibold text-[var(--uf-muted)] bg-white/70 rounded-md px-1.5 py-0.5">
                {currentStep.state_remaining}s
              </span>
            </>
          ) : (
            <span className="text-[11.5px] text-[var(--uf-muted)]">Indian LHT four-road junction</span>
          )}
        </div>

        {!compact && (
          <div className="pointer-events-auto flex items-center gap-0.5 uf-glass rounded-[12px] p-1">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(1.8, Number((z + 0.15).toFixed(2))))}
              className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--uf-muted)] hover:bg-white/80 hover:text-[var(--uf-ink)]"
              aria-label="Zoom in"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.75, Number((z - 0.15).toFixed(2))))}
              className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--uf-muted)] hover:bg-white/80 hover:text-[var(--uf-ink)]"
              aria-label="Zoom out"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setZoom(1)}
              className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--uf-muted)] hover:bg-white/80 hover:text-[var(--uf-ink)]"
              aria-label="Reset view"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
            {!bottomOverlay && (
              <button
                type="button"
                onClick={toggleFullscreen}
                className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--uf-muted)] hover:bg-white/80 hover:text-[var(--uf-ink)]"
                aria-label={isFullscreen ? "Exit fullscreen" : "Fullscreen"}
              >
                {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
              </button>
            )}
          </div>
        )}
      </div>

      {bottomOverlay && (
        <div className="absolute inset-x-0 bottom-0 z-10 p-3 pointer-events-none">
          {bottomOverlay({ toggleFullscreen, isFullscreen })}
        </div>
      )}

      <canvas ref={canvasRef} className="w-full h-full block" />
    </div>
  );
}
