// Sets for "Kenapa Tanggal 12.12 Bikin Orang Kalap Checkout?" — painted 3D dioramas:
// Sinta's bedroom at midnight (reused in the morning), a giant shopping-app world,
// and a traditional market for the analogy beat. Dense props, no flat empty corners.
import * as THREE from "three";
import { ctex, planks, cobble, brick, rng, jit } from "./paint";
import { twoTone } from "./shade";

export const M = (color: string, opts: Partial<THREE.MeshLambertMaterialParameters> = {}) =>
  twoTone(new THREE.MeshLambertMaterial({ color, ...opts }));
export const MT = (map: THREE.Texture, opts: Partial<THREE.MeshLambertMaterialParameters> = {}) =>
  twoTone(new THREE.MeshLambertMaterial({ map, ...opts }));
export const BASIC = (color: string, k = 1) => {
  const m = new THREE.MeshBasicMaterial({ color });
  if (k !== 1) m.color.multiplyScalar(k);
  return m;
};

export const box = (parent: THREE.Object3D, w: number, h: number, d: number, mat: THREE.Material,
  x: number, y: number, z: number, ry = 0) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z); m.rotation.y = ry; parent.add(m); return m;
};
export const cyl = (parent: THREE.Object3D, r0: number, r1: number, h: number, mat: THREE.Material,
  x: number, y: number, z: number, seg = 14) => {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, seg), mat);
  m.position.set(x, y, z); parent.add(m); return m;
};
export const sph = (parent: THREE.Object3D, r: number, mat: THREE.Material, x: number, y: number, z: number) => {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), mat);
  m.position.set(x, y, z); parent.add(m); return m;
};
const plane = (parent: THREE.Object3D, w: number, h: number, mat: THREE.Material, x: number, y: number, z: number, ry = 0, rx = 0) => {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  m.position.set(x, y, z); m.rotation.set(rx, ry, 0); parent.add(m); return m;
};

// ---------- painted canvas textures ----------
export const wallpaper = () => ctex("wallpaper2", 512, 512, (g, r) => {
  const grad = g.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, "#8a76b8"); grad.addColorStop(0.55, "#7763a6"); grad.addColorStop(1, "#65528f");
  g.fillStyle = grad; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 1400; i++) { g.fillStyle = jit(r, "#7d6ba8", 0.08); g.fillRect(r() * 512, r() * 512, 24, 9); }
  // painted moons, stars and dots — a girl's bedroom wall, not a flat field
  for (let x = 42; x < 512; x += 86) for (let y = 46; y < 512; y += 86) {
    g.fillStyle = "rgba(255,233,170,0.5)";
    g.beginPath(); g.arc(x, y, 11, 0, 7); g.fill();
    g.fillStyle = "rgba(119,99,166,0.85)";
    g.beginPath(); g.arc(x + 6, y - 4, 9.5, 0, 7); g.fill();
    g.fillStyle = "rgba(255,240,200,0.55)";
    const sx = x + 42, sy = y + 40;
    g.beginPath();
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2 - Math.PI / 2, rad = k % 2 ? 4 : 10;
      const px = sx + Math.cos(a) * rad, py = sy + Math.sin(a) * rad;
      k ? g.lineTo(px, py) : g.moveTo(px, py);
    }
    g.closePath(); g.fill();
    g.fillStyle = "rgba(255,205,220,0.35)";
    g.beginPath(); g.arc(x - 34, y + 34, 4, 0, 7); g.fill();
  }
});
export const rugTex = () => ctex("rug", 512, 384, (g, r) => {
  const cols = ["#b84a5e", "#e8d8b0", "#4a7d8c", "#e8d8b0", "#b84a5e"];
  cols.forEach((c, i) => { g.fillStyle = c; g.fillRect(i * 36, i * 27, 512 - i * 72, 384 - i * 54); });
  for (let i = 0; i < 1400; i++) { g.fillStyle = `rgba(60,30,40,${0.05 + r() * 0.08})`; g.fillRect(r() * 512, r() * 384, 8, 3); }
  g.strokeStyle = "rgba(255,240,210,0.75)"; g.lineWidth = 5;
  for (const [cx, cy, w, h] of [[256, 192, 150, 104], [256, 192, 92, 62]] as const) {
    g.beginPath(); g.moveTo(cx, cy - h); g.lineTo(cx + w, cy); g.lineTo(cx, cy + h); g.lineTo(cx - w, cy);
    g.closePath(); g.stroke();
  }
  g.fillStyle = "rgba(255,225,160,0.9)";
  for (let x = 64; x < 512; x += 64) for (let y = 48; y < 384; y += 64) {
    g.save(); g.translate(x, y); g.rotate(Math.PI / 4); g.fillRect(-6, -6, 12, 12); g.restore();
  }
});
export const blanketTex = () => ctex("blanket", 512, 512, (g, r) => {
  const cols = ["#e86a92", "#f6e3c5", "#7fb5b0", "#f6e3c5", "#e8a13c", "#f6e3c5"];
  cols.forEach((c, i) => { g.fillStyle = c; g.fillRect(0, i * 86, 512, 86); });
  for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(90,50,60,${0.04 + r() * 0.06})`; g.fillRect(r() * 512, r() * 512, 16, 4); }
});
export const calendarTex = () => ctex("calendar", 256, 320, (g) => {
  g.fillStyle = "#fdf6e3"; g.fillRect(0, 0, 256, 320);
  g.fillStyle = "#d93b3b"; g.fillRect(0, 0, 256, 64);
  g.fillStyle = "#fff"; g.font = "800 40px sans-serif"; g.textAlign = "center";
  g.fillText("DESEMBER", 128, 46);
  g.fillStyle = "#3a3348"; g.font = "700 30px sans-serif";
  let d = 1;
  for (let row = 0; row < 5; row++) for (let col = 0; col < 7 && d <= 31; col++, d++) {
    const x = 24 + col * 35, y = 108 + row * 42;
    if (d === 12) { g.fillStyle = "#d93b3b"; g.beginPath(); g.arc(x, y - 10, 17, 0, 7); g.fill(); g.fillStyle = "#fff"; }
    g.fillText(String(d), x, y);
    g.fillStyle = "#3a3348";
  }
});
export const clockTex = (hh: number, mm: number) => ctex(`clock${hh}_${mm}`, 256, 256, (g) => {
  g.fillStyle = "#fdf6e3"; g.beginPath(); g.arc(128, 128, 124, 0, 7); g.fill();
  g.strokeStyle = "#3a3348"; g.lineWidth = 6;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    g.beginPath(); g.moveTo(128 + Math.sin(a) * 100, 128 - Math.cos(a) * 100);
    g.lineTo(128 + Math.sin(a) * 114, 128 - Math.cos(a) * 114); g.stroke();
  }
  const hand = (a: number, len: number, w: number, col: string) => {
    g.strokeStyle = col; g.lineWidth = w; g.lineCap = "round";
    g.beginPath(); g.moveTo(128, 128); g.lineTo(128 + Math.sin(a) * len, 128 - Math.cos(a) * len); g.stroke();
  };
  hand(((hh % 12) + mm / 60) / 12 * Math.PI * 2, 62, 13, "#3a3348");
  hand(mm / 60 * Math.PI * 2, 92, 9, "#3a3348");
  hand(0, 100, 4, "#d93b3b");
  g.fillStyle = "#d93b3b"; g.beginPath(); g.arc(128, 128, 10, 0, 7); g.fill();
});
export const posterTex = () => ctex("poster1212", 320, 420, (g, r) => {
  const grad = g.createLinearGradient(0, 0, 0, 420);
  grad.addColorStop(0, "#ff7a3c"); grad.addColorStop(1, "#d93b6b");
  g.fillStyle = grad; g.fillRect(0, 0, 320, 420);
  for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(255,255,255,${0.1 + r() * 0.25})`; g.beginPath(); g.arc(r() * 320, r() * 420, 2 + r() * 4, 0, 7); g.fill(); }
  g.textAlign = "center"; g.fillStyle = "#fff";
  g.font = "900 92px sans-serif"; g.fillText("12.12", 160, 150);
  g.font = "900 54px sans-serif"; g.fillStyle = "#ffe14a"; g.fillText("SALE!", 160, 225);
  g.font = "800 34px sans-serif"; g.fillStyle = "#fff";
  g.fillText("GRATIS", 160, 300); g.fillText("ONGKIR", 160, 345);
});
export const nightSkyTex = () => ctex("nightsky", 512, 512, (g, r) => {
  const grad = g.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, "#141c3f"); grad.addColorStop(1, "#2c3a6e");
  g.fillStyle = grad; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 160; i++) { g.fillStyle = `rgba(255,250,220,${0.4 + r() * 0.6})`; g.fillRect(r() * 512, r() * 512, 2.4, 2.4); }
  g.fillStyle = "#f6ecd0"; g.beginPath(); g.arc(400, 110, 44, 0, 7); g.fill();
  g.fillStyle = "#1a2450"; g.beginPath(); g.arc(424, 96, 40, 0, 7); g.fill();
  g.fillStyle = "#101736";
  for (let x = 0; x < 512; x += 64) g.fillRect(x, 400 + r() * 50, 58, 130);
  g.fillStyle = "#ffd97a";
  for (let i = 0; i < 26; i++) g.fillRect(r() * 500, 420 + r() * 70, 7, 9);
});
export const morningSkyTex = () => ctex("morningsky", 512, 512, (g, r) => {
  const grad = g.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, "#7ec3ee"); grad.addColorStop(0.7, "#cdeef7"); grad.addColorStop(1, "#ffe9c4");
  g.fillStyle = grad; g.fillRect(0, 0, 512, 512);
  g.fillStyle = "#fff3b0"; g.beginPath(); g.arc(110, 120, 52, 0, 7); g.fill();
  g.fillStyle = "rgba(255,255,255,0.9)";
  for (const [x, y, s] of [[300, 90, 1], [430, 170, 0.7], [180, 210, 0.6]] as const) {
    g.beginPath(); g.ellipse(x, y, 62 * s, 24 * s, 0, 0, 7); g.fill();
    g.beginPath(); g.ellipse(x + 34 * s, y + 8 * s, 44 * s, 18 * s, 0, 0, 7); g.fill();
  }
  g.fillStyle = "#8fa8c8";
  for (let x = 0; x < 512; x += 64) g.fillRect(x, 420 + r() * 40, 58, 110);
});
export const cardboardTex = () => ctex("cardboard", 256, 256, (g, r) => {
  g.fillStyle = "#c99a63"; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 700; i++) { g.fillStyle = jit(r, "#c99a63", 0.08); g.fillRect(r() * 256, r() * 256, 18, 5); }
  g.fillStyle = "rgba(120,80,40,0.55)"; g.fillRect(118, 0, 20, 256);
  g.fillStyle = "#fdf6e3"; g.fillRect(150, 150, 84, 62);
  g.fillStyle = "#3a3348";
  for (let i = 0; i < 5; i++) g.fillRect(160, 162 + i * 10, 40 + r() * 24, 4);
});
export const voucherTex = (label: string, col: string) => ctex("voucher" + label, 384, 192, (g) => {
  g.fillStyle = col; g.fillRect(0, 0, 384, 192);
  g.fillStyle = "rgba(255,255,255,0.25)"; g.fillRect(0, 0, 384, 26); g.fillRect(0, 166, 384, 26);
  g.fillStyle = "#fff"; g.textAlign = "center";
  g.font = "900 52px sans-serif"; g.fillText(label, 192, 92);
  g.font = "800 34px sans-serif"; g.fillText("12.12", 192, 142);
  g.fillStyle = "#2c2440";
  g.beginPath(); g.arc(0, 96, 20, 0, 7); g.fill();
  g.beginPath(); g.arc(384, 96, 20, 0, 7); g.fill();
});
export const signTex = (text: string, bg: string, fg = "#fff") => ctex("sign" + text, 512, 160, (g) => {
  g.fillStyle = bg; g.fillRect(0, 0, 512, 160);
  g.strokeStyle = fg; g.lineWidth = 8; g.strokeRect(10, 10, 492, 140);
  g.fillStyle = fg; g.textAlign = "center"; g.font = "900 58px sans-serif";
  g.fillText(text, 256, 106);
});
export const canopyTex = (a: string, b: string) => ctex("canopy" + a + b, 512, 256, (g, r) => {
  for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? a : b; g.fillRect(i * 64, 0, 64, 256); }
  for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(80,50,30,${0.04 + r() * 0.05})`; g.fillRect(r() * 512, r() * 256, 14, 4); }
});

// shopping-app screen, redrawn per countdown second (cached by ctex key)
export const phoneScreenTex = (countdown: string, stock: number) =>
  ctex(`phonescreen_${countdown}_${stock}`, 512, 1024, (g, r) => {
    g.fillStyle = "#fff7ee"; g.fillRect(0, 0, 512, 1024);
    const grad = g.createLinearGradient(0, 0, 512, 240);
    grad.addColorStop(0, "#ff7a3c"); grad.addColorStop(1, "#e83e6b");
    g.fillStyle = grad; g.fillRect(0, 0, 512, 250);
    g.textAlign = "center"; g.fillStyle = "#fff";
    g.font = "900 64px sans-serif"; g.fillText("FLASH SALE", 256, 92);
    g.font = "900 84px sans-serif"; g.fillStyle = "#ffe14a"; g.fillText("12.12", 256, 182);
    // search bar + cart with a 12 badge
    g.fillStyle = "rgba(255,255,255,0.92)"; g.beginPath(); g.roundRect(28, 258, 330, 46, 23); g.fill();
    g.fillStyle = "#9a8fa8"; g.font = "700 25px sans-serif"; g.textAlign = "left";
    g.fillText("Cari charger...", 56, 290); g.textAlign = "center";
    g.strokeStyle = "#fff"; g.lineWidth = 7; g.lineCap = "round";
    g.beginPath(); g.moveTo(408, 262); g.lineTo(420, 292); g.lineTo(462, 292); g.lineTo(470, 266); g.stroke();
    g.fillStyle = "#fff"; g.beginPath(); g.arc(428, 304, 6, 0, 7); g.fill();
    g.beginPath(); g.arc(458, 304, 6, 0, 7); g.fill();
    g.fillStyle = "#d93b3b"; g.beginPath(); g.arc(474, 256, 21, 0, 7); g.fill();
    g.fillStyle = "#fff"; g.font = "900 26px sans-serif"; g.fillText("12", 474, 266);
    g.fillStyle = "#2c2440"; g.beginPath(); g.roundRect(106, 314, 300, 72, 20); g.fill();
    g.fillStyle = "#ffe14a"; g.font = "900 52px monospace"; g.fillText(countdown, 256, 366);
    // harga coret: Rp500rb struck through, jatuh ke Rp199rb
    g.fillStyle = "#fff"; g.beginPath(); g.roundRect(56, 394, 400, 46, 16); g.fill();
    g.font = "800 38px sans-serif"; g.fillStyle = "#9a8fa8"; g.textAlign = "left";
    g.fillText("Rp500rb", 84, 428);
    g.strokeStyle = "#d93b3b"; g.lineWidth = 6;
    g.beginPath(); g.moveTo(80, 416); g.lineTo(238, 406); g.stroke();
    g.fillStyle = "#d93b3b"; g.font = "900 48px sans-serif";
    g.fillText("Rp199rb", 262, 430);
    g.textAlign = "center";
    // product grid with readable painted product icons (charger, shoe, bag, headphones, bottle, watch)
    const cols = ["#bfe6e0", "#f7ddae", "#f3c3d2", "#c2dcf2", "#d6ecc0", "#f0d2ba"];
    const names = ["Charger", "Sepatu", "Tas", "Headset", "Botol", "Jam"];
    const prices = ["Rp12rb", "Rp49rb", "Rp59rb", "Rp79rb", "Rp19rb", "Rp99rb"];
    const icon = (i: number, cx: number, cy: number) => {
      g.save(); g.translate(cx, cy); g.lineWidth = 6; g.strokeStyle = "#3a3348"; g.lineCap = "round"; g.lineJoin = "round";
      if (i === 0) { // charger plug + coiled cable
        g.fillStyle = "#fff"; g.beginPath(); g.roundRect(-20, -26, 40, 36, 8); g.fill(); g.stroke();
        g.beginPath(); g.moveTo(-10, -26); g.lineTo(-10, -40); g.moveTo(10, -26); g.lineTo(10, -40); g.stroke();
        g.strokeStyle = "#e83e6b"; g.beginPath(); g.arc(16, 24, 17, 0, 7); g.stroke();
        g.beginPath(); g.arc(16, 24, 9, 0, 7); g.stroke();
      } else if (i === 1) { // sneaker
        g.fillStyle = "#e83e6b"; g.beginPath();
        g.moveTo(-44, 22); g.lineTo(-44, -8); g.quadraticCurveTo(-20, -20, -4, -2);
        g.quadraticCurveTo(22, 8, 46, 14); g.lineTo(46, 22); g.closePath(); g.fill(); g.stroke();
        g.fillStyle = "#fff"; g.fillRect(-46, 22, 94, 10); g.strokeRect(-46, 22, 94, 10);
        g.strokeStyle = "#fff"; g.lineWidth = 5;
        for (let k = 0; k < 3; k++) { g.beginPath(); g.moveTo(-26 + k * 14, -8 + k * 5); g.lineTo(-16 + k * 14, 2 + k * 5); g.stroke(); }
      } else if (i === 2) { // handbag
        g.fillStyle = "#c25a7a"; g.beginPath();
        g.moveTo(-34, -6); g.lineTo(34, -6); g.lineTo(42, 34); g.lineTo(-42, 34); g.closePath(); g.fill(); g.stroke();
        g.beginPath(); g.arc(0, -6, 22, Math.PI, 0); g.stroke();
        g.fillStyle = "#ffe14a"; g.beginPath(); g.arc(0, 12, 8, 0, 7); g.fill(); g.stroke();
      } else if (i === 3) { // headphones
        g.strokeStyle = "#3a3348"; g.lineWidth = 9;
        g.beginPath(); g.arc(0, 6, 34, Math.PI * 1.05, Math.PI * 1.95); g.stroke();
        g.fillStyle = "#5a8fc2";
        g.beginPath(); g.roundRect(-46, -2, 22, 38, 9); g.fill(); g.stroke();
        g.beginPath(); g.roundRect(24, -2, 22, 38, 9); g.fill(); g.stroke();
      } else if (i === 4) { // tumbler bottle
        g.fillStyle = "#2a9d8f"; g.beginPath(); g.roundRect(-19, -18, 38, 56, 10); g.fill(); g.stroke();
        g.fillStyle = "#fdf3e0"; g.fillRect(-19, -30, 38, 14); g.strokeRect(-19, -30, 38, 14);
        g.strokeStyle = "#ffe14a"; g.lineWidth = 6;
        g.beginPath(); g.moveTo(-19, 8); g.lineTo(19, 8); g.stroke();
      } else { // wristwatch
        g.fillStyle = "#7b5ac9"; g.fillRect(-11, -42, 22, 84);
        g.fillStyle = "#fff"; g.beginPath(); g.arc(0, 0, 27, 0, 7); g.fill(); g.stroke();
        g.strokeStyle = "#d93b3b"; g.lineWidth = 5;
        g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -16); g.moveTo(0, 0); g.lineTo(12, 6); g.stroke();
      }
      g.restore();
    };
    for (let i = 0; i < 6; i++) {
      const x = 36 + (i % 2) * 232, y = 442 + Math.floor(i / 2) * 152;
      g.fillStyle = "#fff"; g.beginPath(); g.roundRect(x, y, 208, 148, 16); g.fill();
      g.fillStyle = cols[i]; g.beginPath(); g.roundRect(x + 14, y + 12, 180, 74, 12); g.fill();
      icon(i, x + 104, y + 49);
      g.fillStyle = "#d93b3b"; g.beginPath(); g.roundRect(x + 14, y + 96, 92, 30, 8); g.fill();
      g.fillStyle = "#fff"; g.font = "900 24px sans-serif"; g.textAlign = "left";
      g.fillText("-90%", x + 26, y + 120);
      g.fillStyle = "#3a3348"; g.font = "700 22px sans-serif";
      g.fillText(prices[i], x + 118, y + 120);
      g.fillStyle = "#6b5f7d"; g.font = "700 19px sans-serif";
      g.fillText(names[i], x + 14, y + 142);
      g.textAlign = "center";
    }
    // stock bar
    g.fillStyle = "#e8ddcb"; g.beginPath(); g.roundRect(36, 916, 440, 34, 17); g.fill();
    g.fillStyle = "#d93b3b";
    g.beginPath(); g.roundRect(36, 916, Math.max(26, 440 * stock), 34, 17); g.fill();
    g.fillStyle = "#d93b3b"; g.font = "900 36px sans-serif";
    g.fillText(stock < 0.1 ? "STOK TERSISA 2!" : "STOK TERBATAS!", 256, 1006);
    void r;
  });

// ---------- bedroom (midnight + morning share the set) ----------
export type Bedroom = {
  group: THREE.Group; packages: THREE.Group; lampShade: THREE.Mesh;
  windowMat: THREE.MeshBasicMaterial; clockMat: THREE.MeshBasicMaterial; stringLights: THREE.Mesh[];
};
export function buildBedroom(): Bedroom {
  const g = new THREE.Group();
  const floor = plane(g, 9, 7, MT(planks()), 0, 0, 0.6, 0, -Math.PI / 2);
  floor.material = MT(planks());
  plane(g, 3.4, 2.5, MT(rugTex()), -0.2, 0.012, 0.9, 0, -Math.PI / 2);
  // walls
  const wall = MT(wallpaper());
  plane(g, 9, 3.6, wall, 0, 1.8, -2.2);
  plane(g, 7, 3.6, wall, -4.2, 1.8, 0.6, Math.PI / 2);
  plane(g, 7, 3.6, wall, 4.2, 1.8, 0.6, -Math.PI / 2);
  box(g, 9, 0.5, 0.06, M("#5d4e7d"), 0, 0.25, -2.16); // wainscot
  // window (left of back wall) with sky that swaps night/morning
  const windowMat = new THREE.MeshBasicMaterial({ map: nightSkyTex() });
  plane(g, 1.7, 2.0, windowMat, -2.7, 1.95, -2.18);
  const frame = M("#f2e7d5");
  box(g, 1.86, 0.09, 0.09, frame, -2.7, 2.99, -2.14); box(g, 1.86, 0.09, 0.09, frame, -2.7, 0.91, -2.14);
  box(g, 0.09, 2.16, 0.09, frame, -3.6, 1.95, -2.14); box(g, 0.09, 2.16, 0.09, frame, -1.8, 1.95, -2.14);
  box(g, 0.06, 2.0, 0.06, frame, -2.7, 1.95, -2.14); box(g, 1.7, 0.06, 0.06, frame, -2.7, 1.95, -2.14);
  const curtain = M("#c25a7a");
  box(g, 0.34, 2.3, 0.1, curtain, -3.78, 1.95, -2.05); box(g, 0.34, 2.3, 0.1, curtain, -1.62, 1.95, -2.05);
  cyl(g, 0.03, 0.03, 2.6, M("#8a6f4d"), -2.7, 3.16, -2.05).rotation.z = Math.PI / 2;
  // bed (right side), headboard against back wall; front edge at z=-0.55
  const wood = M("#8a5a3b"), woodD = M("#6e452c");
  box(g, 2.0, 0.28, 1.7, wood, 1.55, 0.32, -1.4);
  box(g, 2.0, 1.15, 0.12, woodD, 1.55, 0.85, -2.18);
  box(g, 1.9, 0.22, 1.6, M("#fdf3e0"), 1.55, 0.57, -1.4);
  box(g, 1.94, 0.1, 1.15, MT(blanketTex()), 1.55, 0.7, -1.12);
  box(g, 0.72, 0.16, 0.44, M("#fff8ec"), 1.15, 0.74, -1.92);
  box(g, 0.6, 0.14, 0.4, M("#f6c9d4"), 1.95, 0.73, -1.9);
  for (const [x, z] of [[0.62, -0.62], [2.48, -0.62], [0.62, -2.1], [2.48, -2.1]] as const)
    box(g, 0.11, 0.2, 0.11, woodD, x, 0.1, z);
  // bedside table + lamp
  box(g, 0.55, 0.55, 0.45, wood, 2.95, 0.28, -1.95);
  box(g, 0.45, 0.16, 0.04, woodD, 2.95, 0.42, -1.71);
  sph(g, 0.035, M("#e8c45a"), 2.95, 0.42, -1.68);
  cyl(g, 0.05, 0.09, 0.3, M("#4a4e69"), 2.95, 0.71, -1.95);
  const lampShade = cyl(g, 0.14, 0.2, 0.26, BASIC("#ffd97a", 1.5), 2.95, 0.98, -1.95);
  box(g, 0.3, 0.05, 0.22, M("#5a8fc2"), 2.9, 0.59, -1.78, 0.3); // book
  // desk + chair + laptop (left)
  box(g, 1.5, 0.07, 0.65, wood, -2.55, 0.78, -1.8);
  for (const [x, z] of [[-3.22, -2.05], [-1.88, -2.05], [-3.22, -1.55], [-1.88, -1.55]] as const)
    box(g, 0.07, 0.78, 0.07, woodD, x, 0.39, z);
  box(g, 0.52, 0.03, 0.36, M("#3a3f52"), -2.7, 0.84, -1.82);
  const lapScr = box(g, 0.52, 0.36, 0.025, BASIC("#9fd8ef", 1.15), -2.7, 1.02, -1.99);
  lapScr.rotation.x = -0.16;
  cyl(g, 0.05, 0.045, 0.11, M("#e86a92"), -2.25, 0.87, -1.7);
  box(g, 0.34, 0.05, 0.26, M("#d93b3b"), -3.05, 0.84, -1.68, -0.2);
  box(g, 0.3, 0.05, 0.24, M("#7fb5b0"), -3.04, 0.89, -1.68, 0.15);
  box(g, 0.46, 0.06, 0.44, M("#7d6ba8"), -2.55, 0.46, -1.15);
  box(g, 0.46, 0.55, 0.06, M("#7d6ba8"), -2.55, 0.78, -0.95);
  for (const [x, z] of [[-2.74, -1.32], [-2.36, -1.32], [-2.74, -0.98], [-2.36, -0.98]] as const)
    box(g, 0.05, 0.46, 0.05, woodD, x, 0.23, z);
  // shelf with books/boxes/plant (back wall centre-left)
  const shelf = new THREE.Group(); shelf.position.set(-0.55, 0, -2.02); g.add(shelf);
  box(shelf, 0.07, 2.1, 0.34, wood, -0.55, 1.05, 0); box(shelf, 0.07, 2.1, 0.34, wood, 0.55, 1.05, 0);
  const bookCols = ["#d93b3b", "#e8a13c", "#5a8fc2", "#8cbf5a", "#c25a7a", "#7fb5b0", "#e86a92", "#4a7d8c"];
  const r1 = rng(7);
  for (let lvl = 0; lvl < 4; lvl++) {
    const y = 0.12 + lvl * 0.52;
    box(shelf, 1.17, 0.06, 0.36, wood, 0, y, 0);
    let x = -0.48;
    while (x < 0.38) {
      const w = 0.05 + r1() * 0.045, h = 0.3 + r1() * 0.13;
      box(shelf, w, h, 0.24, M(bookCols[Math.floor(r1() * 8)]), x + w / 2, y + 0.03 + h / 2, 0);
      x += w + 0.012;
    }
  }
  cyl(shelf, 0.11, 0.085, 0.16, M("#b5653f"), 0.34, 2.22, 0);
  sph(shelf, 0.17, M("#5d8a4a"), 0.34, 2.44, 0); sph(shelf, 0.12, M("#6fa055"), 0.22, 2.56, 0.05);
  // wardrobe (right wall)
  box(g, 0.6, 2.3, 1.5, M("#7a5a8c"), 3.85, 1.15, -0.9);
  box(g, 0.04, 2.05, 0.68, M("#8c6ba0"), 3.53, 1.12, -1.26);
  box(g, 0.04, 2.05, 0.68, M("#8c6ba0"), 3.53, 1.12, -0.54);
  sph(g, 0.04, M("#e8c45a"), 3.5, 1.12, -0.98); sph(g, 0.04, M("#e8c45a"), 3.5, 1.12, -0.82);
  // wall decor: calendar, poster, clock
  plane(g, 0.62, 0.78, BASIC("#ffffff"), -1.15, 2.35, -2.17).material = new THREE.MeshBasicMaterial({ map: calendarTex() });
  plane(g, 0.72, 0.95, new THREE.MeshBasicMaterial({ map: posterTex() }), 0.62, 2.42, -2.17);
  cyl(g, 0.34, 0.34, 0.06, M("#d93b3b"), 1.7, 2.62, -2.14).rotation.x = Math.PI / 2;
  const clockMat = new THREE.MeshBasicMaterial({ map: clockTex(0, 0), transparent: true });
  plane(g, 0.62, 0.62, clockMat, 1.7, 2.62, -2.1);
  // the one charger Sinta woke up for: plug + coiled cable on the bedside table, softly glowing
  const charger = new THREE.Group(); charger.position.set(0.88, 0.76, -0.78); charger.rotation.y = -0.5; charger.scale.setScalar(1.7); g.add(charger);
  box(charger, 0.13, 0.09, 0.13, BASIC("#ffffff", 1.12), 0, 0.045, 0);
  box(charger, 0.025, 0.07, 0.04, M("#b8c4d4"), -0.035, 0.11, 0);
  box(charger, 0.025, 0.07, 0.04, M("#b8c4d4"), 0.035, 0.11, 0);
  const coil = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.022, 8, 24), BASIC("#f2f2f2", 1.05));
  coil.rotation.x = Math.PI / 2; coil.position.set(0.16, 0.025, 0.1); charger.add(coil);
  const coil2 = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.02, 8, 24), BASIC("#e2e2e2", 1.05));
  coil2.rotation.x = Math.PI / 2; coil2.position.set(0.16, 0.06, 0.1); charger.add(coil2);
  // string lights across back wall
  const stringLights: THREE.Mesh[] = [];
  const bulbCols = ["#ffd97a", "#ff9db0", "#9fe8d8", "#a8c8ff"];
  for (let i = 0; i <= 16; i++) {
    const x = -3.6 + i * 0.45, y = 3.28 - Math.sin((i / 16) * Math.PI) * 0.34;
    stringLights.push(sph(g, 0.045, BASIC(bulbCols[i % 4], 1.6), x, y, -2.05));
  }
  // floor props: laundry basket, slippers, plant, stack of books, tote bag
  cyl(g, 0.3, 0.24, 0.5, M("#7fb5b0"), 3.35, 0.25, 0.55);
  sph(g, 0.24, M("#f6c9d4"), 3.3, 0.52, 0.5); sph(g, 0.2, M("#a8c8e8"), 3.48, 0.5, 0.66);
  box(g, 0.1, 0.035, 0.27, M("#c25a7a"), 0.98, 0.02, -0.34, 0.2);
  box(g, 0.1, 0.035, 0.27, M("#c25a7a"), 1.16, 0.02, -0.3, -0.12);
  cyl(g, 0.2, 0.15, 0.34, M("#b5653f"), -3.7, 0.17, -0.6);
  sph(g, 0.34, M("#5d8a4a"), -3.7, 0.72, -0.6); sph(g, 0.24, M("#6fa055"), -3.5, 0.95, -0.5);
  sph(g, 0.2, M("#4e7a3e"), -3.92, 0.92, -0.72);
  box(g, 0.42, 0.36, 0.16, M("#e8a13c"), -3.55, 0.18, 0.75, 0.4);
  // --- beautify pass: wall dressing + cozy props (all on walls or room edges) ---
  // photo frames + glow stars on the back wall
  const photoCols = ["#f6c9d4", "#a8d8ea", "#ffe9a8"];
  photoCols.forEach((c, i) => {
    const x = -1.95 + i * 0.42, y = 2.78 - (i % 2) * 0.16;
    box(g, 0.34, 0.42, 0.04, M("#fdf3e0"), x, y, -2.15);
    plane(g, 0.26, 0.34, BASIC(c, 0.95), x, y, -2.12);
    sph(g, 0.055, M("#f5c9a0"), x, y + 0.05, -2.1);
    sph(g, 0.075, M("#2e1f16"), x, y + 0.12, -2.11);
  });
  const rStars2 = rng(41);
  for (let i = 0; i < 26; i++)
    sph(g, 0.028, BASIC("#ffeeb0", 1.5), -3.9 + rStars2() * 7.8, 2.2 + rStars2() * 1.25, -2.16);
  // bunting under the string lights
  const buntCols = ["#e86a92", "#ffe14a", "#7fb5b0", "#ff9a5c", "#a8c8ff"];
  for (let i = 0; i < 15; i++) {
    const x = -3.5 + i * 0.5, y = 3.34 - Math.sin((i / 14) * Math.PI) * 0.22;
    const f = box(g, 0.2, 0.26, 0.02, M(buntCols[i % 5]), x, y, -2.12);
    f.rotation.z = Math.cos((i / 12) * Math.PI) * 0.3;
  }
  // plush cat asleep on the bed + extra cushion
  const plush = new THREE.Group(); plush.position.set(2.15, 0.78, -1.35); plush.rotation.y = -0.5; g.add(plush);
  sph(plush, 0.17, M("#f2a7bb"), 0, 0.1, 0); sph(plush, 0.13, M("#f2a7bb"), 0.16, 0.2, 0.05);
  sph(plush, 0.05, M("#e86a92"), 0.1, 0.33, 0.02); sph(plush, 0.05, M("#e86a92"), 0.24, 0.33, 0.02);
  sph(plush, 0.035, M("#2c2440"), 0.26, 0.22, 0.12);
  box(g, 0.44, 0.13, 0.44, M("#7fb5b0"), 0.95, 0.74, -1.85, 0.3);
  // hanging plant by the window + vanity mirror on the left wall
  cyl(g, 0.02, 0.02, 0.7, M("#8a6f4d"), -3.85, 3.25, -1.9);
  cyl(g, 0.14, 0.1, 0.2, M("#c25a7a"), -3.85, 2.82, -1.9);
  sph(g, 0.2, M("#5d8a4a"), -3.85, 3.02, -1.9); sph(g, 0.14, M("#6fa055"), -3.72, 2.78, -1.82);
  sph(g, 0.12, M("#4e7a3e"), -3.98, 2.74, -1.98);
  cyl(g, 0.42, 0.42, 0.05, M("#e8c45a"), -4.14, 2.0, 0.4, 24).rotation.z = Math.PI / 2;
  cyl(g, 0.36, 0.36, 0.055, BASIC("#cfe8f2", 1.05), -4.13, 2.0, 0.4, 24).rotation.z = Math.PI / 2;
  // door on the right wall with a hanging tote + heart wreath
  box(g, 0.08, 2.25, 0.98, M("#8c6ba0"), 4.14, 1.12, 1.75);
  box(g, 0.05, 1.95, 0.78, M("#7a5a8c"), 4.1, 1.08, 1.75);
  sph(g, 0.045, M("#e8c45a"), 4.06, 1.05, 1.38);
  box(g, 0.12, 0.42, 0.36, M("#e8a13c"), 4.02, 1.32, 1.95);
  const wreath = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.045, 8, 22), M("#e86a92"));
  wreath.position.set(4.08, 1.78, 1.62); wreath.rotation.y = Math.PI / 2; g.add(wreath);
  // moonbeam slanting in from the window (translucent, depth-write off)
  const beam = plane(g, 1.7, 3.4, new THREE.MeshBasicMaterial({
    color: "#bcd4ff", transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide,
  }), -2.05, 1.45, -1.15);
  beam.rotation.set(0.5, 0.25, 0.55); beam.renderOrder = 2;
  // warm pool of lamplight on the floor by the bed
  const pool = plane(g, 2.3, 2.3, new THREE.MeshBasicMaterial({
    map: (() => { const c = document.createElement("canvas"); c.width = c.height = 128;
      const gg = c.getContext("2d")!; const gr = gg.createRadialGradient(64, 64, 4, 64, 64, 62);
      gr.addColorStop(0, "rgba(255,190,110,0.4)"); gr.addColorStop(1, "rgba(255,190,110,0)");
      gg.fillStyle = gr; gg.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); })(),
    transparent: true, depthWrite: false,
  }), 2.45, 0.02, -1.15, 0, -Math.PI / 2);
  pool.renderOrder = 1;
  // packages (morning shot; hidden at night) — stacked right of centre, clear of Sinta's spot
  const packages = new THREE.Group(); packages.visible = false; g.add(packages);
  const card = MT(cardboardTex());
  const pkg = (w: number, h: number, d: number, x: number, y: number, z: number, ry = 0) =>
    box(packages, w, h, d, card, x, y, z, ry);
  pkg(0.85, 0.55, 0.65, 2.15, 0.28, 0.75, 0.12);
  pkg(0.7, 0.48, 0.55, 2.05, 0.8, 0.72, -0.18);
  pkg(0.55, 0.42, 0.45, 2.2, 1.25, 0.78, 0.3);
  pkg(0.75, 0.5, 0.6, 3.05, 0.25, 0.25, -0.25);
  pkg(0.6, 0.45, 0.5, 1.25, 0.23, 1.25, 0.5);
  pkg(0.5, 0.38, 0.42, 3.0, 0.69, 0.3, 0.15);
  pkg(0.58, 0.44, 0.48, 1.15, 0.22, 0.35, -0.35);
  pkg(0.52, 0.4, 0.44, 3.35, 0.2, 1.15, 0.45);
  pkg(0.48, 0.36, 0.4, 2.95, 1.12, 0.32, -0.12);
  pkg(0.44, 0.34, 0.38, 1.3, 0.65, 1.22, 0.2);
  pkg(0.42, 0.32, 0.36, 2.18, 1.62, 0.8, -0.28);
  // one opened package with flaps, in front of the stack
  pkg(0.62, 0.4, 0.5, 2.35, 0.2, 1.65, -0.1);
  const flap = box(packages, 0.62, 0.03, 0.26, card, 2.35, 0.47, 1.42); flap.rotation.x = -0.9;
  const flap2 = box(packages, 0.62, 0.03, 0.26, card, 2.35, 0.47, 1.88); flap2.rotation.x = 0.9;
  sph(packages, 0.17, M("#f6c9d4"), 2.35, 0.46, 1.65); // tissue / item peeking out
  return { group: g, packages, lampShade, windowMat, clockMat, stringLights };
}

// ---------- giant shopping-app world ----------
export type PhoneWorld = {
  group: THREE.Group; screenMat: THREE.MeshBasicMaterial;
  vouchers: THREE.Group[]; stockBoxes: THREE.Mesh[]; coins: THREE.Mesh[];
  chatBubbles: THREE.Group[];
};
export const chatTex = (text: string, col: string) => ctex("chat" + text, 512, 200, (g) => {
  g.fillStyle = col; g.beginPath(); g.roundRect(8, 8, 496, 140, 42); g.fill();
  g.beginPath(); g.moveTo(120, 140); g.lineTo(90, 196); g.lineTo(190, 144); g.closePath(); g.fill();
  g.fillStyle = "#2c2440"; g.textAlign = "center"; g.font = `900 ${text.length > 14 ? 40 : 52}px sans-serif`;
  const words = text.split(" ");
  if (words.length > 2) {
    g.fillText(words.slice(0, 2).join(" "), 256, 72);
    g.fillText(words.slice(2).join(" "), 256, 128);
  } else g.fillText(text, 256, 98);
});
export function buildPhoneWorld(): PhoneWorld {
  const g = new THREE.Group();
  // backdrop: painted violet gradient with soft sale circles + faint 12.12 pattern
  const backdropTex = ctex("appbackdrop", 1024, 512, (c, r) => {
    const grad = c.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0, "#3a2766"); grad.addColorStop(0.55, "#2c1e52"); grad.addColorStop(1, "#1e143c");
    c.fillStyle = grad; c.fillRect(0, 0, 1024, 512);
    for (let i = 0; i < 26; i++) {
      c.fillStyle = `rgba(${["255,150,90", "232,62,107", "255,225,74", "120,200,255"][i % 4]},${0.05 + r() * 0.09})`;
      c.beginPath(); c.arc(r() * 1024, r() * 512, 30 + r() * 90, 0, 7); c.fill();
    }
    c.font = "900 64px sans-serif"; c.textAlign = "center";
    for (let x = 90; x < 1024; x += 210) for (let y = 80; y < 512; y += 150) {
      c.fillStyle = "rgba(255,235,200,0.07)"; c.fillText("12.12", x, y);
    }
    for (let i = 0; i < 240; i++) { c.fillStyle = `rgba(255,250,220,${0.25 + r() * 0.6})`; c.fillRect(r() * 1024, r() * 512, 2.6, 2.6); }
  });
  plane(g, 26, 14, new THREE.MeshBasicMaterial({ map: backdropTex }), 0, 5, -6);
  const rStars = rng(91);
  for (let i = 0; i < 90; i++)
    sph(g, 0.035 + rStars() * 0.05, BASIC(["#ffd97a", "#ff9db0", "#9fe8d8", "#a8c8ff"][i % 4], 1.35),
      -9 + rStars() * 18, 0.6 + rStars() * 7.5, -5.7 + rStars() * 0.4);
  const floorTex = ctex("appfloor", 512, 512, (c, r) => {
    c.fillStyle = "#2c2150"; c.fillRect(0, 0, 512, 512);
    c.strokeStyle = "rgba(255,150,90,0.5)"; c.lineWidth = 3;
    for (let i = 0; i <= 4; i++) {
      c.beginPath(); c.moveTo(i * 128, 0); c.lineTo(i * 128, 512); c.stroke();
      c.beginPath(); c.moveTo(0, i * 128); c.lineTo(512, i * 128); c.stroke();
    }
    for (let i = 0; i < 300; i++) { c.fillStyle = `rgba(255,255,255,${r() * 0.12})`; c.fillRect(r() * 512, r() * 512, 4, 4); }
  });
  floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping; floorTex.repeat.set(4, 3);
  plane(g, 26, 16, MT(floorTex), 0, 0, 1, 0, -Math.PI / 2);
  // giant phone slab
  const phone = new THREE.Group(); phone.position.set(-1.35, 0, -2.6); phone.rotation.y = 0.1; g.add(phone);
  box(phone, 2.5, 5.1, 0.22, M("#17122b"), 0, 2.55, 0);
  box(phone, 2.62, 5.22, 0.1, M("#3a2c66"), 0, 2.55, -0.09);
  const screenMat = new THREE.MeshBasicMaterial({ map: phoneScreenTex("01:59:59", 0.06) });
  screenMat.color.multiplyScalar(1.12);
  plane(phone, 2.3, 4.85, screenMat, 0, 2.55, 0.115);
  cyl(phone, 0.05, 0.05, 0.03, M("#0c0a18"), 0, 4.92, 0.12).rotation.x = Math.PI / 2;
  // side banner poles with sale flags
  for (const sx of [-4.6, 4.35]) {
    cyl(g, 0.05, 0.05, 4.6, M("#8a6f4d"), sx, 2.3, -3.4);
    plane(g, 1.15, 0.72, new THREE.MeshBasicMaterial({ map: signTex("12.12", "#d93b6b"), side: THREE.DoubleSide }), sx + (sx < 0 ? 0.6 : -0.6), 4.15, -3.4);
    sph(g, 0.09, BASIC("#ffd97a", 1.7), sx, 4.68, -3.4);
  }
  // floating voucher cards (animated in scene.ts)
  const vouchers: THREE.Group[] = [];
  const vdefs: [string, string, number, number, number][] = [
    ["GRATIS ONGKIR", "#e83e6b", -3.7, 4.15, -2.3],
    ["DISKON 90%", "#ff7a3c", 1.3, 4.3, -2.6],
    ["CASHBACK", "#7b5ac9", 3.15, 5.15, -2.9],
    ["VOUCHER", "#2a9d8f", -4.15, 2.7, -2.1],
    ["FLASH SALE", "#d93b3b", 1.8, 3.15, -3.0],
  ];
  for (const [label, col, x, y, z] of vdefs) {
    const v = new THREE.Group(); v.position.set(x, y, z);
    const card = plane(v, 1.5, 0.75, new THREE.MeshBasicMaterial({ map: voucherTex(label, col), side: THREE.DoubleSide }), 0, 0, 0);
    (card.material as THREE.MeshBasicMaterial).color.multiplyScalar(1.08);
    g.add(v); vouchers.push(v);
  }
  // stock shelf (right): many boxes that dwindle to 3
  const stockBoxes: THREE.Mesh[] = [];
  const shelfG = new THREE.Group(); shelfG.position.set(3.35, 0, -2.95); shelfG.rotation.y = -0.3; g.add(shelfG);
  const frameM = M("#4a3a75");
  box(shelfG, 0.09, 3.3, 0.7, frameM, -1.15, 1.65, 0); box(shelfG, 0.09, 3.3, 0.7, frameM, 1.15, 1.65, 0);
  const card = MT(cardboardTex());
  const r2 = rng(21);
  for (let lvl = 0; lvl < 4; lvl++) {
    const y = 0.35 + lvl * 0.82;
    box(shelfG, 2.4, 0.08, 0.75, frameM, 0, y, 0);
    for (let i = 0; i < 4; i++) {
      const b = box(shelfG, 0.48, 0.52, 0.5, card, -0.82 + i * 0.55, y + 0.3, (r2() - 0.5) * 0.1, (r2() - 0.5) * 0.24);
      stockBoxes.push(b);
    }
  }
  plane(shelfG, 1.7, 0.5, new THREE.MeshBasicMaterial({ map: signTex("STOK", "#d93b3b") }), 0, 3.55, 0.2);
  // scattered coins / sparkles on the floor (animated bob)
  const coins: THREE.Mesh[] = [];
  const r3 = rng(33);
  for (let i = 0; i < 22; i++) {
    const c = cyl(g, 0.075, 0.075, 0.03, BASIC("#ffcf4a", 1.25), -4.8 + r3() * 9.6, 0.2 + r3() * 1.7, -3.2 + r3() * 2.2, 18);
    c.rotation.set(r3() * 3, r3() * 3, 0);
    coins.push(c);
  }
  // gift boxes flanking the phone
  const gift = (x: number, z: number, s: number, col: string, ry: number) => {
    const gr = new THREE.Group(); gr.position.set(x, 0, z); gr.rotation.y = ry; g.add(gr);
    box(gr, s, s * 0.8, s, M(col), 0, s * 0.4, 0);
    box(gr, s * 1.06, s * 0.16, s * 1.06, M("#fdf3e0"), 0, s * 0.88, 0);
    box(gr, s * 0.18, s * 0.84, s * 1.02, M("#ffe14a"), 0, s * 0.42, 0);
    box(gr, s * 1.02, s * 0.84, s * 0.18, M("#ffe14a"), 0, s * 0.42, 0);
  };
  gift(-3.1, -0.9, 0.85, "#e83e6b", 0.4);
  gift(-2.4, -0.35, 0.6, "#2a9d8f", -0.3);
  gift(1.55, -1.0, 0.72, "#7b5ac9", 0.25);
  // --- beautify pass: fill the right side so no frame edge is empty dark ---
  // gift tower + price-tag arch + mini phone + string lights + confetti
  gift(2.25, -0.75, 0.95, "#ff7a3c", -0.2);
  const tower = new THREE.Group(); tower.position.set(2.22, 0.82, -0.75); tower.rotation.y = 0.35; g.add(tower);
  box(tower, 0.72, 0.58, 0.72, M("#2a9d8f"), 0, 0.29, 0);
  box(tower, 0.76, 0.12, 0.76, M("#fdf3e0"), 0, 0.64, 0);
  box(tower, 0.52, 0.44, 0.52, M("#e83e6b"), 0.04, 0.92, 0.02);
  box(tower, 0.14, 0.5, 0.56, M("#ffe14a"), 0.04, 0.92, 0.02);
  sph(tower, 0.11, BASIC("#ffd97a", 1.6), 0.04, 1.28, 0.02);
  for (const sx of [-0.7, 4.6]) cyl(g, 0.055, 0.055, 4.9, M("#8a6f4d"), sx, 2.45, -3.55);
  const archSign = plane(g, 3.1, 0.85, new THREE.MeshBasicMaterial({ map: signTex("12.12 SALE!", "#e83e6b"), side: THREE.DoubleSide }), 1.95, 4.85, -3.55);
  (archSign.material as THREE.MeshBasicMaterial).color.multiplyScalar(1.1);
  const mini = new THREE.Group(); mini.position.set(4.05, 0, -1.7); mini.rotation.y = -0.42; g.add(mini);
  box(mini, 1.05, 2.15, 0.14, M("#17122b"), 0, 1.08, 0);
  const miniScr = plane(mini, 0.94, 2.0, new THREE.MeshBasicMaterial({ map: phoneScreenTex("00:00:12", 0.05) }), 0, 1.08, 0.08);
  (miniScr.material as THREE.MeshBasicMaterial).color.multiplyScalar(1.1);
  const bulbCols2 = ["#ffd97a", "#ff9db0", "#9fe8d8", "#a8c8ff"];
  for (let i = 0; i <= 20; i++) {
    const x = -5.2 + i * 0.52, y = 5.9 - Math.sin((i / 20) * Math.PI) * 0.55;
    sph(g, 0.055, BASIC(bulbCols2[i % 4], 1.7), x, y, -3.3);
  }
  const rConf = rng(77);
  for (let i = 0; i < 60; i++) {
    const cf = box(g, 0.09, 0.13, 0.015, BASIC(bulbCols2[i % 4], 1.15),
      -5 + rConf() * 10.5, 0.5 + rConf() * 4.6, -3.6 + rConf() * 2.4);
    cf.rotation.set(rConf() * 3, rConf() * 3, rConf() * 3);
  }
  // magenta runner rug under Sinta's spot so the floor is not bare grid
  const runner = plane(g, 3.4, 5.2, MT(rugTex()), 0.9, 0.015, 0.4, 0, -Math.PI / 2);
  runner.renderOrder = 1;
  // group-chat bubbles that pop in during the countdown beat
  const chatBubbles: THREE.Group[] = [];
  const chats: [string, string, number, number, number][] = [
    ["CEPAT!!", "#c8f2c0", 0.95, 3.1, -1.7],
    ["VOUCHER MAU HANGUS!", "#ffe9a8", -2.25, 2.6, -1.9],
    ["CHECKOUT SEKARANG", "#ffc9d6", 1.0, 1.95, -1.5],
  ];
  for (const [text, col, x, y, z] of chats) {
    const b = new THREE.Group(); b.position.set(x, y, z); b.visible = false;
    const m = plane(b, 1.45, 0.57, new THREE.MeshBasicMaterial({ map: chatTex(text, col), transparent: true, alphaTest: 0.5, side: THREE.DoubleSide }), 0, 0, 0);
    (m.material as THREE.MeshBasicMaterial).color.multiplyScalar(1.06);
    g.add(b); chatBubbles.push(b);
  }
  return { group: g, screenMat, vouchers, stockBoxes, coins, chatBubbles };
}

// ---------- giant shopping cart (bedroom, untung/sial beat) ----------
export type Cart = { group: THREE.Group; items: THREE.Group[]; promo: THREE.Group };
export function buildCart(): Cart {
  const g = new THREE.Group();
  const metal = M("#b8c4d4"), orange = M("#ff7a3c");
  // open basket: floor + 4 slanted wire-look walls (frames + bars), rim at y=1.05
  box(g, 1.5, 0.06, 0.95, metal, 0, 0.42, 0);
  const wall = (w: number, x: number, z: number, ry: number, tilt: number) => {
    const wg = new THREE.Group(); wg.position.set(x, 0.45, z); wg.rotation.y = ry; g.add(wg);
    const inner = new THREE.Group(); inner.rotation.x = tilt; wg.add(inner);
    for (let i = 0; i <= 6; i++) box(inner, 0.035, 0.62, 0.035, metal, -w / 2 + (i * w) / 6, 0.31, 0);
    box(inner, w, 0.045, 0.045, metal, 0, 0.16, 0);
    box(inner, w, 0.045, 0.045, metal, 0, 0.42, 0);
    box(inner, w + 0.06, 0.07, 0.07, orange, 0, 0.64, 0);
  };
  wall(1.62, 0, 0.52, 0, 0.16);          // front
  wall(1.62, 0, -0.52, Math.PI, 0.16);   // back
  wall(1.02, -0.8, 0, Math.PI / 2, 0.16);
  wall(1.02, 0.8, 0, -Math.PI / 2, 0.16);
  // handle + legs + wheels
  const handle = cyl(g, 0.035, 0.035, 1.3, orange, 0, 1.18, -0.78);
  handle.rotation.z = Math.PI / 2;
  for (const sx of [-0.62, 0.62]) {
    const leg = cyl(g, 0.03, 0.03, 0.55, metal, sx, 0.62, -0.66); leg.rotation.x = 0.35;
    const legF = cyl(g, 0.03, 0.03, 0.45, metal, sx, 0.22, 0.42); legF.rotation.x = -0.2;
    const legB = cyl(g, 0.03, 0.03, 0.45, metal, sx, 0.22, -0.42); legB.rotation.x = 0.2;
    for (const sz of [0.46, -0.46]) {
      const wheel = cyl(g, 0.11, 0.11, 0.06, M("#2c2440"), sx, 0.11, sz, 16);
      wheel.rotation.z = Math.PI / 2;
    }
  }
  // items that drop in one by one (animated); landing spots inside the basket with margin
  const items: THREE.Group[] = [];
  const mkItem = (build: (gr: THREE.Group) => void) => {
    const gr = new THREE.Group(); build(gr); gr.visible = false; g.add(gr); items.push(gr);
  };
  mkItem((gr) => { // item 1: the charger she actually woke up for, glowing in its box
    box(gr, 0.44, 0.26, 0.32, M("#2a9d8f"), 0, 0.13, 0);
    box(gr, 0.46, 0.06, 0.34, BASIC("#ffe14a", 1.25), 0, 0.29, 0);
    box(gr, 0.14, 0.1, 0.14, BASIC("#ffffff", 1.3), 0, 0.37, 0);
    const coil = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.02, 8, 22), BASIC("#f2f2f2", 1.15));
    coil.rotation.x = Math.PI / 2; coil.position.set(0.17, 0.34, 0.05); gr.add(coil);
  });
  mkItem((gr) => { cyl(gr, 0.14, 0.14, 0.42, M("#e86a92"), 0, 0.21, 0); cyl(gr, 0.15, 0.15, 0.08, M("#fdf3e0"), 0, 0.46, 0); }); // tumbler
  mkItem((gr) => { box(gr, 0.4, 0.34, 0.3, MT(cardboardTex()), 0, 0.17, 0); }); // mystery box
  mkItem((gr) => { sph(gr, 0.21, M("#8cbf5a"), 0, 0.21, 0); cyl(gr, 0.05, 0.07, 0.16, M("#5d8a4a"), 0, 0.46, 0); }); // plant
  mkItem((gr) => { box(gr, 0.46, 0.2, 0.34, M("#c25a7a"), 0, 0.1, 0); box(gr, 0.48, 0.06, 0.36, M("#fdf3e0"), 0, 0.23, 0); }); // skincare set
  // items 6-12: the eleven extras that followed the charger in
  mkItem((gr) => { box(gr, 0.38, 0.3, 0.3, M("#5a8fc2"), 0, 0.15, 0); box(gr, 0.4, 0.06, 0.32, M("#fdf3e0"), 0, 0.33, 0); });
  mkItem((gr) => { cyl(gr, 0.13, 0.16, 0.4, M("#e8a13c"), 0, 0.2, 0); });
  mkItem((gr) => { box(gr, 0.42, 0.24, 0.3, MT(cardboardTex()), 0, 0.12, 0); });
  mkItem((gr) => { sph(gr, 0.19, M("#c25a7a"), 0, 0.19, 0); sph(gr, 0.13, M("#e86a92"), 0.12, 0.34, 0.05); });
  mkItem((gr) => { box(gr, 0.36, 0.36, 0.28, M("#7b5ac9"), 0, 0.18, 0); box(gr, 0.38, 0.06, 0.3, BASIC("#ffe14a", 1.1), 0, 0.39, 0); });
  mkItem((gr) => { cyl(gr, 0.15, 0.12, 0.34, M("#2a9d8f"), 0, 0.17, 0); cyl(gr, 0.16, 0.16, 0.07, M("#fdf3e0"), 0, 0.38, 0); });
  mkItem((gr) => { box(gr, 0.48, 0.22, 0.34, M("#d93b6b"), 0, 0.11, 0); box(gr, 0.5, 0.06, 0.36, M("#fdf3e0"), 0, 0.25, 0); });
  // promo props for the ongkir beat: free-shipping progress bar + buy-2-get-1 sign
  const promo = new THREE.Group(); promo.visible = false; g.add(promo);
  const ongkirTex = ctex("ongkirbar", 640, 150, (c) => {
    c.fillStyle = "#fdf6e3"; c.beginPath(); c.roundRect(4, 4, 632, 142, 30); c.fill();
    c.fillStyle = "#2c2440"; c.textAlign = "center"; c.font = "900 37px sans-serif";
    c.fillText("GRATIS ONGKIR: KURANG SEDIKIT!", 320, 62);
    c.fillStyle = "#e8ddcb"; c.beginPath(); c.roundRect(40, 84, 560, 34, 17); c.fill();
    c.fillStyle = "#2a9d8f"; c.beginPath(); c.roundRect(40, 84, 492, 34, 17); c.fill();
  });
  const bar = plane(promo, 1.6, 0.37, new THREE.MeshBasicMaterial({ map: ongkirTex, transparent: true, alphaTest: 0.5, side: THREE.DoubleSide }), 0.35, 2.02, -0.3);
  (bar.material as THREE.MeshBasicMaterial).color.multiplyScalar(1.07);
  const b2 = plane(promo, 1.3, 0.4, new THREE.MeshBasicMaterial({ map: signTex("BELI 2 GRATIS 1", "#e83e6b"), side: THREE.DoubleSide }), 0.4, 1.56, -0.6);
  (b2.material as THREE.MeshBasicMaterial).color.multiplyScalar(1.07);
  return { group: g, items, promo };
}

// ---------- traditional market (analogy beat) ----------
export function buildMarket(): THREE.Group {
  const g = new THREE.Group();
  const groundTex = cobble(); groundTex.wrapS = groundTex.wrapT = THREE.RepeatWrapping; groundTex.repeat.set(6, 4);
  plane(g, 30, 18, MT(groundTex), 0, 0, 0, 0, -Math.PI / 2);
  // backdrop houses + sky handled by scene background; row of simple shophouses
  const houseCols = ["#e8b04a", "#d97b5a", "#7fb5b0", "#c9a0c8", "#e8d8a0", "#a8c686"];
  const r = rng(55);
  for (let i = 0; i < 7; i++) {
    const x = -13.5 + i * 4.5, h = 4.2 + r() * 1.6;
    box(g, 4.3, h, 2.5, MT(brick()), x, h / 2, -8.5);
    box(g, 4.3, h, 0.1, M(houseCols[i % 6]), x, h / 2, -7.22);
    const roof = box(g, 4.7, 0.16, 3.1, M("#8c4a3a"), x, h + 0.35, -8.5); roof.rotation.x = 0.28;
    for (let wnd = 0; wnd < 3; wnd++)
      box(g, 0.7, 1.0, 0.06, BASIC("#ffe9b0", 1.05), x - 1.3 + wnd * 1.3, h - 1.1, -7.15);
    const awn = box(g, 3.6, 0.07, 1.1, MT(canopyTex(houseCols[(i + 2) % 6], "#fdf3e0")), x, 2.55, -6.75);
    awn.rotation.x = 0.32;
    box(g, 1.1, 1.9, 0.08, M("#5d4632"), x - 1.1, 0.95, -7.16);
    box(g, 1.5, 1.25, 0.08, BASIC("#ffe9b0", 0.95), x + 0.85, 1.35, -7.16);
  }
  // main stall (centre) + two side stalls
  const stall = (x: number, z: number, ry: number, canopyA: string, canopyB: string, sign?: string) => {
    const s = new THREE.Group(); s.position.set(x, 0, z); s.rotation.y = ry; g.add(s);
    const wood = M("#8a5a3b");
    box(s, 3.4, 0.12, 1.5, wood, 0, 0.95, 0);                 // counter top
    box(s, 3.3, 0.85, 1.35, M("#a06a42"), 0, 0.45, 0);        // counter body
    for (const [px, pz] of [[-1.65, 0.7], [1.65, 0.7], [-1.65, -0.7], [1.65, -0.7]] as const)
      cyl(s, 0.05, 0.05, 2.9, wood, px, 1.45, pz);
    const can = box(s, 3.9, 0.07, 2.3, MT(canopyTex(canopyA, canopyB)), 0, 2.95, 0);
    can.rotation.x = 0.14;
    // produce crates on the counter
    const produce: [string, number][] = [["#ff8c3a", 0.11], ["#d93b3b", 0.09], ["#8cbf5a", 0.13], ["#ffe14a", 0.1], ["#c25a7a", 0.1]];
    const rr = rng(x * 10 + 3);
    for (let c = 0; c < 4; c++) {
      const cx = -1.28 + c * 0.85;
      box(s, 0.78, 0.24, 0.62, M("#b5653f"), cx, 1.13, 0.28);
      const [col, rad] = produce[c % produce.length];
      for (let i = 0; i < 9; i++)
        sph(s, rad, M(col), cx - 0.26 + (i % 3) * 0.26 + (rr() - 0.5) * 0.05,
          1.3 + Math.floor(i / 6) * 0.14, 0.14 + Math.floor((i % 6) / 3) * 0.26);
      // hanging scale / bags at the back
      box(s, 0.5, 0.36, 0.4, M(produce[(c + 2) % 5][0]), cx, 1.2, -0.42);
    }
    // sacks + baskets on the ground beside the stall
    sph(s, 0.42, M("#d8c49a"), -2.05, 0.34, 0.5); sph(s, 0.36, M("#c9b183"), 2.05, 0.3, 0.35);
    cyl(s, 0.34, 0.26, 0.4, M("#a06a42"), 2.0, 0.2, 1.05);
    sph(s, 0.3, M("#ff8c3a"), 2.0, 0.48, 1.05);
    if (sign) {
      plane(s, 2.2, 0.68, new THREE.MeshBasicMaterial({ map: signTex(sign, "#d93b3b"), side: THREE.DoubleSide }), 0, 2.42, 0.86);
    }
    // hanging lamp
    cyl(s, 0.02, 0.02, 0.4, M("#3a3348"), 0, 2.68, 0.3);
    sph(s, 0.11, BASIC("#ffd97a", 1.6), 0, 2.42, 0.3);
    return s;
  };
  // fruit stalls pushed to the sides/back so the bakso gerobak stands alone in
  // the middle and no sign hides behind another roof
  stall(-5.6, -3.8, 0.3, "#2a9d8f", "#fdf3e0", "BUAH SEGAR");
  stall(5.8, -3.8, -0.3, "#e8a13c", "#fdf3e0", "SAYURAN");
  stall(-10.2, -1.8, 0.65, "#7b5ac9", "#fdf3e0");
  stall(10.4, -1.8, -0.65, "#5a8fc2", "#fdf3e0");
  // dusk-market dressing: benches + stools at the sides (clear of queue lanes),
  // parasol, buckets, gas canister, string bulbs, steam over the pot
  const bench = (x: number, z: number, ry: number) => {
    const b = new THREE.Group(); b.position.set(x, 0, z); b.rotation.y = ry; g.add(b);
    box(b, 1.7, 0.09, 0.45, M("#a06a42"), 0, 0.46, 0);
    box(b, 1.7, 0.4, 0.07, M("#8a5a3b"), 0, 0.78, -0.2);
    for (const sx of [-0.72, 0.72]) box(b, 0.09, 0.46, 0.4, M("#6e452c"), sx, 0.23, 0);
    cyl(b, 0.13, 0.1, 0.09, M("#fdf6e3"), -0.45, 0.55, 0, 14);
    cyl(b, 0.13, 0.1, 0.09, M("#fdf6e3"), 0.3, 0.55, 0.05, 14);
  };
  bench(4.6, 0.9, -0.5); bench(-5.0, 1.6, 0.55);
  for (const [x, z, c] of [[3.7, 1.9, "#d93b3b"], [4.15, 2.25, "#2a9d8f"], [-4.1, 2.5, "#e8a13c"]] as const)
    cyl(g, 0.21, 0.17, 0.34, M(c), x, 0.17, z, 14);
  cyl(g, 0.05, 0.05, 2.7, M("#8a6f4d"), 5.1, 1.35, -0.4);
  const parasol = cyl(g, 0.08, 1.55, 0.55, MT(canopyTex("#e83e6b", "#fdf3e0")), 5.1, 2.85, -0.4, 18);
  void parasol;
  cyl(g, 0.3, 0.24, 0.55, M("#4a7d8c"), 2.35, 0.28, -1.5);
  cyl(g, 0.19, 0.19, 0.62, M("#3f7d5a"), 1.95, 0.31, -2.35);
  const bulbCols3 = ["#ffd97a", "#ff9db0", "#9fe8d8", "#ffe14a"];
  for (let i = 0; i <= 22; i++) {
    const x = -8.2 + i * 0.75, y = 5.15 - Math.sin((i / 22) * Math.PI) * 0.8;
    sph(g, 0.06, BASIC(bulbCols3[i % 4], 1.65), x, y, -2.6);
  }
  // bakso gerobak in front of the main stall: glass case, steaming pot, bowls, wheels
  const gerobak = new THREE.Group(); gerobak.position.set(0.15, 0, -1.85); gerobak.rotation.y = -0.06; g.add(gerobak);
  box(gerobak, 2.3, 0.95, 0.95, M("#2a7d8c"), 0, 0.78, 0);
  box(gerobak, 2.4, 0.08, 1.05, M("#8a5a3b"), 0, 1.3, 0);
  // glass display case with bakso piles
  const glass = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.72, 0.8),
    new THREE.MeshBasicMaterial({ color: "#bfe8f2", transparent: true, opacity: 0.16 }));
  glass.position.set(-0.5, 1.7, 0); gerobak.add(glass);
  box(gerobak, 1.2, 0.06, 0.85, M("#8a5a3b"), -0.5, 2.09, 0);
  const rBakso = rng(17);
  for (let i = 0; i < 16; i++)
    sph(gerobak, 0.085, M(i % 3 ? "#a8763e" : "#8c5a2e"),
      -0.92 + (i % 4) * 0.27 + (rBakso() - 0.5) * 0.05, 1.44 + Math.floor(i / 8) * 0.15, -0.18 + Math.floor((i % 8) / 4) * 0.34);
  // big steaming pot
  cyl(gerobak, 0.42, 0.38, 0.5, M("#b8c4d4"), 0.68, 1.6, 0, 20);
  cyl(gerobak, 0.4, 0.4, 0.05, M("#e8d8a0"), 0.68, 1.87, 0, 20);
  for (let i = 0; i < 5; i++)
    sph(gerobak, 0.075, M("#a8763e"), 0.68 + Math.cos(i * 1.7) * 0.2, 1.92, Math.sin(i * 1.7) * 0.2);
  // bowls stack + sauce bottles + hanging lamp
  for (let i = 0; i < 4; i++) cyl(gerobak, 0.14, 0.09, 0.09, M("#fdf6e3"), 0.18, 1.39 + i * 0.085, 0.34, 14);
  cyl(gerobak, 0.05, 0.05, 0.24, M("#d93b3b"), 1.02, 1.46, 0.36);
  cyl(gerobak, 0.05, 0.05, 0.24, M("#3a2a1a"), 0.88, 1.46, 0.4);
  cyl(gerobak, 0.04, 0.04, 1.15, M("#8a5a3b"), -1.05, 1.9, 0.42);
  cyl(gerobak, 0.04, 0.04, 1.15, M("#8a5a3b"), 1.05, 1.9, 0.42);
  const gCanopy = box(gerobak, 2.6, 0.06, 1.5, MT(canopyTex("#2a9d8f", "#fdf3e0")), 0, 2.52, 0.1);
  gCanopy.rotation.x = 0.12;
  sph(gerobak, 0.1, BASIC("#ffd97a", 1.7), 0, 2.28, 0.42);
  plane(gerobak, 1.9, 0.58, new THREE.MeshBasicMaterial({ map: signTex("BAKSO", "#d93b3b"), side: THREE.DoubleSide }), 0, 1.02, 0.5);
  // "MAU TUTUP!" hangs on the gerobak's left post, fully inside the frame
  const tutup = plane(gerobak, 1.15, 0.38, new THREE.MeshBasicMaterial({ map: signTex("MAU TUTUP!", "#2c2440", "#ffe14a"), side: THREE.DoubleSide }), -0.62, 2.22, 0.5);
  tutup.rotation.z = -0.07;
  // soft steam wisps curling off the pot
  const steamMat = new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.16, depthWrite: false });
  for (let i = 0; i < 6; i++) {
    const st = sph(gerobak, 0.09 + i * 0.025, steamMat, 0.68 + Math.sin(i * 1.4) * 0.14, 2.05 + i * 0.24, Math.cos(i * 1.1) * 0.08);
    st.renderOrder = 3;
  }
  for (const sx of [-0.85, 0.85]) {
    const wheel = cyl(gerobak, 0.34, 0.34, 0.07, M("#2c2440"), sx, 0.34, 0.1, 18);
    wheel.rotation.z = Math.PI / 2;
    cyl(gerobak, 0.035, 0.035, 0.5, M("#8a5a3b"), sx * 1.25, 0.85, -0.2).rotation.x = 0.5;
  }
  // trees + pennant strings
  for (const [x, z] of [[-7.5, -6], [7.8, -6.2], [-12, -4], [12.2, -4]] as const) {
    cyl(g, 0.16, 0.24, 2.6, M("#6e452c"), x, 1.3, z);
    sph(g, 1.25, M("#5d8a4a"), x, 3.6, z); sph(g, 0.9, M("#6fa055"), x + 0.8, 3.1, z + 0.3);
    sph(g, 0.8, M("#4e7a3e"), x - 0.8, 3.2, z - 0.2);
  }
  const flagCols = ["#d93b3b", "#ffe14a", "#2a9d8f", "#ff7a3c", "#5a8fc2"];
  for (let i = 0; i <= 24; i++) {
    const x = -9 + i * 0.75, y = 4.6 - Math.sin((i / 24) * Math.PI) * 0.7;
    const f = box(g, 0.34, 0.44, 0.02, M(flagCols[i % 5]), x, y, -1.2);
    f.rotation.z = Math.cos((i / 24) * Math.PI) * 0.35;
  }
  // scattered crates/barrels foreground sides (kept clear of the crowd lanes)
  box(g, 0.8, 0.6, 0.8, M("#b5653f"), -5.3, 0.3, 3.1, 0.4);
  box(g, 0.65, 0.5, 0.65, MT(cardboardTex()), -5.2, 0.85, 3.05, -0.2);
  cyl(g, 0.42, 0.42, 0.95, M("#4a7d8c"), 4.7, 0.48, 2.4);
  cyl(g, 0.38, 0.38, 0.8, M("#d97b5a"), 5.5, 0.4, 2.9);
  return g;
}
