// Character billboard cards drawn with the skill's toon Pen/bodyFront, cached by pose key.
import * as THREE from "three";
import { Pen, bodyFront, Outfit, Expr, INK, headBlob, mix } from "./toon";
import { NOINK } from "./ink";

export const SINTA: Outfit = {
  jacket: "#e86a92", pants: "#4a4e69", boots: "#f4f1ea",
  hat: "hair", hair: "#2e1f16", skin: "#f5c9a0",
};
export const SINTA_PAJAMA: Outfit = {
  jacket: "#f2a7bb", pants: "#7d6ba8", boots: "#f6c9d4",
  hat: "hair", hair: "#2e1f16", skin: "#f5c9a0",
};
export const IBU = (v: number): Outfit => {
  const dresses = ["#d9a441", "#c25a7a", "#5a8fc2", "#8cbf5a", "#e86a92", "#7fb5b0"];
  const skins = ["#f5c9a0", "#c99067", "#ecd0b6", "#e8b48c"];
  return v % 2
    ? { jacket: dresses[v % 6], pants: "#3b3f52", boots: "#4a3426", hat: "bonnet", dress: dresses[v % 6], skin: skins[v % 4], build: v % 3 === 0 ? "stout" : "adult" }
    : { jacket: dresses[v % 6], pants: "#3b3f52", boots: "#4a3426", hat: "hair", hair: "#241a12", dress: dresses[v % 6], skin: skins[v % 4], build: v % 3 === 0 ? "stout" : "adult" };
};
export const PENJUAL: Outfit = {
  jacket: "#2a9d8f", pants: "#3d4440", boots: "#4a3426",
  hat: "cap", cap: "#d93b3b", skin: "#c99067", moustache: "#2a201a",
};

const cache = new Map<string, THREE.CanvasTexture>();
export type PoseOpts = {
  outfit: Outfit; expr: Expr; mode?: "march" | "stroll" | "stand" | "sit" | "fall";
  phase?: number; look?: number; blink?: number; tilt?: number; headTilt?: number;
  wave?: number; seed?: number; phone?: boolean; basket?: boolean; light?: number;
};

/**
 * Geometry for the held phone, matching bodyFront's adult-build proportions
 * (toon.ts): shoulders, elbows, phone centre and grip points, all rotated by
 * the same upper-body tilt/sway bodyFront applies, so arms + phone move as
 * one unit with the torso instead of floating in front of it.
 */
function phoneGeo(o: PoseOpts, phaseBucket: number) {
  const mode = o.mode ?? "stand";
  const H = headBlob(o.seed ?? 1, 118, 0);
  const HH = 2 * H.b, u = (2 * H.a) / 100, sole = 975, two = Math.PI * 2;
  const tall = 3.5 * HH;
  const bob = mode === "stroll" ? 0.015 * tall * Math.cos(2 * two * phaseBucket) : 0;
  const torsoBot = mode === "sit" ? sole - 0.2 * HH : sole - 1.4 * HH + bob;
  const chin = torsoBot - 1.1 * HH, hipY = torsoBot - 0.12 * HH;
  const Ta = (0.4 * 2 * H.a) / 1.06; // torso half-width (adult tw=0.8)
  const sway = mode === "stroll" ? 1.0 * Math.sin(two * phaseBucket) : 0;
  const A = ((o.tilt ?? 0) + sway) * Math.PI / 180;
  const rot = (x: number, y: number): [number, number] => [
    300 + (x - 300) * Math.cos(A) - (y - hipY) * Math.sin(A),
    hipY + (x - 300) * Math.sin(A) + (y - hipY) * Math.cos(A),
  ];
  const shY = chin + 0.12 * HH;
  const phoneC: [number, number] = [300, chin + (mode === "sit" ? 0.58 : 0.62) * HH];
  const sides = [-1, 1].map((side) => {
    const shoulder: [number, number] = [300 + side * 0.85 * Ta, shY];
    // original hanging arm (to be erased) — same formulas as bodyFront
    let origElbow: [number, number], origHand: [number, number];
    if (mode === "sit") {
      origElbow = [300 + side * (1.1 * Ta + 6 * u), shY + 0.4 * HH];
      origHand = [300 + side * (1.2 * Ta + 10 * u), torsoBot + 0.04 * HH];
    } else {
      const sw = mode === "stroll" ? Math.sin(two * phaseBucket) : 0;
      const fwd = side < 0 ? -sw : sw;
      const ex = 300 + side * (1.12 * Ta + 4 * u);
      origElbow = [ex, shY + 0.48 * HH];
      origHand = [ex + side * 3 * u - side * 6 * u * Math.max(0, fwd) + side * 4 * u * Math.max(0, -fwd),
        chin + 1.04 * HH - Math.abs(fwd) * 9 * u];
    }
    // new bent arm: elbow out at torso side, hand gripping the phone's lower edge
    const elbow: [number, number] = [300 + side * (1.18 * Ta + 4 * u), shY + 0.44 * HH];
    const grip: [number, number] = [phoneC[0] + side * 44, phoneC[1] + 40];
    return {
      side,
      shoulder: rot(...shoulder), elbow: rot(...elbow), grip: rot(...grip),
      origElbow: rot(...origElbow), origHand: rot(...origHand),
    };
  });
  return { HH, u, phoneC: rot(...phoneC), phoneAngle: A - 0.06, sides };
}

function charTexture(o: PoseOpts): THREE.CanvasTexture {
  const phaseBucket = Math.round(((o.phase ?? 0) % 1) * 12) / 12;
  const key = JSON.stringify([o.outfit, o.expr, o.mode ?? "stand", phaseBucket, o.look ?? 0,
    Math.round((o.blink ?? 0) * 4), o.tilt ?? 0, o.headTilt ?? 0,
    o.wave === undefined ? -9 : Math.round(o.wave * 6), o.seed ?? 1, o.phone ? 1 : 0, o.basket ? 1 : 0]);
  const hit = cache.get(key);
  if (hit) return hit;
  const c = document.createElement("canvas");
  c.width = 600; c.height = 1000;
  const g = c.getContext("2d")!;
  const p = new Pen(g);
  bodyFront(p, o.outfit, {
    expr: o.expr, mode: o.mode ?? "stand", phase: phaseBucket, look: o.look ?? 0,
    blink: o.blink ?? 0, tilt: o.tilt ?? 0, headTilt: o.headTilt ?? 0, wave: o.wave,
    seed: o.seed ?? 1, light: o.light,
  });
  // --- beautify pass: blush, panic sweat, dazed stars, warm phone glow on skin ---
  {
    const sit = (o.mode ?? "stand") === "sit";
    const hc = sit ? 576 : 309; // head centre on the 600x1000 card (adult build)
    g.save();
    const blushA = o.expr === "grin" || o.expr === "laugh" || o.expr === "smile" ? 0.5 : 0.34;
    g.fillStyle = `rgba(244,130,150,${blushA})`;
    for (const side of [-1, 1]) { g.beginPath(); g.ellipse(300 + side * 54, hc + 30, 26, 15, side * 0.25, 0, 7); g.fill(); }
    if (o.expr === "nervous" || o.expr === "shock") {
      g.fillStyle = "#a8dcff"; g.strokeStyle = INK; g.lineWidth = 4;
      const drops: [number, number, number][] = o.expr === "shock"
        ? [[168, hc - 96, 15], [438, hc - 110, 17], [452, hc - 40, 12]]
        : [[178, hc - 78, 12], [430, hc - 92, 13]];
      for (const [x, y, r] of drops) {
        g.beginPath(); g.moveTo(x, y - r * 1.7);
        g.quadraticCurveTo(x + r, y - r * 0.2, x + r * 0.72, y + r * 0.55);
        g.quadraticCurveTo(x, y + r * 1.05, x - r * 0.72, y + r * 0.55);
        g.quadraticCurveTo(x - r, y - r * 0.2, x, y - r * 1.7);
        g.fill(); g.stroke();
      }
    }
    if (o.expr === "dazed") {
      g.fillStyle = "#ffe14a"; g.strokeStyle = INK; g.lineWidth = 3.5;
      for (const [x, y, r] of [[176, hc - 104, 17], [428, hc - 88, 14], [300, hc - 148, 12]] as const) {
        g.beginPath();
        for (let k = 0; k < 10; k++) {
          const a = (k / 10) * Math.PI * 2 - Math.PI / 2, rad = k % 2 ? r * 0.45 : r;
          const px = x + Math.cos(a) * rad, py = y + Math.sin(a) * rad;
          k ? g.lineTo(px, py) : g.moveTo(px, py);
        }
        g.closePath(); g.fill(); g.stroke();
      }
    }
    if (o.phone) {
      const pc = phoneGeo(o, phaseBucket).phoneC;
      const glow = g.createRadialGradient(pc[0], pc[1], 30, pc[0], pc[1], 330);
      glow.addColorStop(0, "rgba(255,170,110,0.34)"); glow.addColorStop(1, "rgba(255,170,110,0)");
      g.fillStyle = glow; g.fillRect(0, 340, 600, 660);
    }
    g.restore();
  }
  if (o.phone) {
    // Phone held in BOTH hands: erase bodyFront's hanging arms, redraw bent
    // arms shoulder -> elbow -> grip on the phone edges, phone between the
    // hands, fingers wrapping the edges. Nothing floats.
    const geo = phoneGeo(o, phaseBucket);
    const armCol = mix(o.outfit.jacket, INK, 0.5);
    const skin = o.outfit.skin ?? "#f5c9a0";
    const curvePts = (a: [number, number], k: [number, number], b: [number, number]) => {
      const c: [number, number] = [2 * k[0] - (a[0] + b[0]) / 2, 2 * k[1] - (a[1] + b[1]) / 2];
      const pts: [number, number][] = [];
      for (let i = 0; i <= 12; i++) {
        const t = i / 12, s = 1 - t;
        pts.push([s * s * a[0] + 2 * s * t * c[0] + t * t * b[0],
          s * s * a[1] + 2 * s * t * c[1] + t * t * b[1]]);
      }
      return pts;
    };
    // 1) erase the original hanging arms (start just outside the torso edge
    //    so the torso outline is not notched; new upper arm covers the join)
    g.save();
    g.globalCompositeOperation = "destination-out";
    g.lineCap = "round"; g.lineJoin = "round";
    for (const s of geo.sides) {
      const start: [number, number] = [
        s.shoulder[0] + (s.origElbow[0] - s.shoulder[0]) * 0.45,
        s.shoulder[1] + (s.origElbow[1] - s.shoulder[1]) * 0.45,
      ];
      g.beginPath();
      curvePts(start, s.origElbow, s.origHand).forEach(([x, y], i) =>
        i ? g.lineTo(x, y) : g.moveTo(x, y));
      g.lineWidth = 5.2 * geo.u + 7; g.stroke();
      g.beginPath(); g.arc(s.origHand[0], s.origHand[1], 5.5 * geo.u + 3, 0, 7); g.fill();
    }
    g.restore();
    // 2) bent arms reaching to the phone
    for (const s of geo.sides) {
      p.stroke(curvePts(s.shoulder, s.elbow, s.grip), 5.2 * geo.u + 3, INK);
      p.stroke(curvePts(s.shoulder, s.elbow, s.grip), 5.2 * geo.u, armCol);
    }
    // 3) the phone, centred between the grips, tilted with the torso
    g.save();
    g.translate(geo.phoneC[0], geo.phoneC[1]); g.rotate(geo.phoneAngle);
    g.fillStyle = INK; g.beginPath(); g.roundRect(-46, -82, 92, 164, 15); g.fill();
    const grad = g.createLinearGradient(0, -74, 0, 74);
    grad.addColorStop(0, "#ff9a5c"); grad.addColorStop(1, "#e83e6b");
    g.fillStyle = grad; g.beginPath(); g.roundRect(-39, -74, 78, 148, 11); g.fill();
    g.fillStyle = "#fff"; g.textAlign = "center";
    g.font = "900 27px sans-serif"; g.fillText("12.12", 0, -30);
    g.font = "900 20px sans-serif"; g.fillStyle = "#ffe14a"; g.fillText("SALE", 0, -2);
    g.fillStyle = "rgba(255,255,255,0.85)";
    g.beginPath(); g.roundRect(-30, 14, 60, 11, 5); g.fill();
    g.beginPath(); g.roundRect(-30, 34, 60, 11, 5); g.fill();
    g.beginPath(); g.roundRect(-30, 54, 40, 11, 5); g.fill();
    g.restore();
    // 4) hands gripping: palm over each lower edge, fingers wrapping the
    //    sides, thumb on the front — drawn over the phone so the grip reads
    for (const s of geo.sides) {
      p.dot(s.grip[0], s.grip[1], 14, INK);
      p.dot(s.grip[0], s.grip[1], 11.5, skin);
      for (let i = 0; i < 3; i++) {
        const fy = geo.phoneC[1] + 8 + i * 17;
        const fx = geo.phoneC[0] + s.side * 45;
        const [rx, ry] = [fx - geo.phoneC[0], fy - geo.phoneC[1]];
        const ca = Math.cos(geo.phoneAngle), sa = Math.sin(geo.phoneAngle);
        const px = geo.phoneC[0] + rx * ca - ry * sa;
        const py = geo.phoneC[1] + rx * sa + ry * ca;
        p.dot(px, py, 8.5, INK);
        p.dot(px, py, 6.5, skin);
      }
      const tx = geo.phoneC[0] + s.side * 30, ty = geo.phoneC[1] + 58;
      const [rx, ry] = [tx - geo.phoneC[0], ty - geo.phoneC[1]];
      const ca = Math.cos(geo.phoneAngle), sa = Math.sin(geo.phoneAngle);
      p.dot(geo.phoneC[0] + rx * ca - ry * sa, geo.phoneC[1] + rx * sa + ry * ca, 8, INK);
      p.dot(geo.phoneC[0] + rx * ca - ry * sa, geo.phoneC[1] + rx * sa + ry * ca, 6, skin);
    }
  }
  if (o.basket) {
    // market basket at her side
    g.save(); g.translate(448, 760);
    g.strokeStyle = INK; g.lineWidth = 9;
    g.beginPath(); g.arc(0, -34, 52, Math.PI, 0); g.stroke();
    g.fillStyle = "#b5653f";
    g.beginPath(); g.moveTo(-72, -30); g.lineTo(72, -30); g.lineTo(56, 74); g.lineTo(-56, 74); g.closePath(); g.fill();
    g.strokeStyle = "rgba(60,35,20,0.5)"; g.lineWidth = 5;
    for (let i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(i * 28, -28); g.lineTo(i * 22, 72); g.stroke(); }
    g.beginPath(); g.moveTo(-68, 6); g.lineTo(68, 6); g.stroke();
    g.beginPath(); g.moveTo(-62, 42); g.lineTo(62, 42); g.stroke();
    g.fillStyle = "#8cbf5a"; g.beginPath(); g.arc(-30, -42, 24, 0, 7); g.fill();
    g.fillStyle = "#ff8c3a"; g.beginPath(); g.arc(14, -48, 22, 0, 7); g.fill();
    g.fillStyle = "#d93b3b"; g.beginPath(); g.arc(44, -38, 18, 0, 7); g.fill();
    g.restore();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  cache.set(key, tex);
  return tex;
}

/** A camera-facing character card. Origin at the soles; height in metres. */
export class Card {
  mesh: THREE.Mesh;
  private mat: THREE.MeshBasicMaterial;
  constructor(height = 1.62) {
    this.mat = new THREE.MeshBasicMaterial({ transparent: true, alphaTest: 0.02, side: THREE.DoubleSide });
    const geo = new THREE.PlaneGeometry(height * 0.6, height);
    geo.translate(0, height / 2, 0);
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.layers.set(NOINK);
    this.mesh.renderOrder = 5;
  }
  pose(o: PoseOpts) { this.mat.map = charTexture(o); this.mat.needsUpdate = true; }
  place(x: number, y: number, z: number, camPos: THREE.Vector3, scale = 1, flip = false) {
    this.mesh.position.set(x, y, z);
    this.mesh.rotation.y = Math.atan2(camPos.x - x, camPos.z - z);
    this.mesh.scale.set(flip ? -scale : scale, scale, scale);
  }
  set visible(v: boolean) { this.mesh.visible = v; }
}

/** Soft contact shadow blob under a card. */
export function blobShadow(r = 0.42): THREE.Mesh {
  const tex = (() => {
    const c = document.createElement("canvas"); c.width = c.height = 128;
    const g = c.getContext("2d")!;
    const grad = g.createRadialGradient(64, 64, 4, 64, 64, 62);
    grad.addColorStop(0, "rgba(20,12,30,0.5)"); grad.addColorStop(1, "rgba(20,12,30,0)");
    g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  })();
  const m = new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2;
  m.layers.set(NOINK);
  m.renderOrder = 1;
  return m;
}
