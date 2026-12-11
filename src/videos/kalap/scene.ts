// Shot plan + per-frame posing for the 12.12 short (final approved script, 176 words).
// Retimed 2026-12-11 to real Bram VO (74.84 s) + SRT; SHOTS anchored to sentence starts.
import * as THREE from "three";
import { buildBedroom, buildPhoneWorld, buildMarket, buildCart, phoneScreenTex, morningSkyTex, nightSkyTex, clockTex, BASIC } from "./sets";
import { Card, blobShadow, SINTA, SINTA_PAJAMA, IBU, PENJUAL } from "./cast";
import { Expr } from "./toon";

export const FPS = 30;
export const TOTAL = Math.round(75.8 * FPS); // VO 74.84s + tail

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
export const smooth = (x: number) => { const u = clamp01(x); return u * u * (3 - 2 * u); };
const glide = (u: number) => { const x = clamp01(u); return x * x * x * (x * (6 * x - 15) + 10); };
const lerp = (a: number, b: number, u: number) => a + (b - a) * u;
const blinkAt = (t: number, seed: number) => {
  const ph = (t * 0.31 + seed * 0.37) % 1;
  return ph > 0.965 ? Math.sin(((ph - 0.965) / 0.035) * Math.PI) : 0;
};

// cart landing spots (local): basket floor half-extents 0.75 x 0.475, rim half 0.81 x 0.56;
// every spot keeps the item's half-size inside the floor, layers rest on the layer below
export const CART_SPOTS: [number, number, number][] = [
  [-0.42, 0.45, -0.16], [-0.05, 0.45, 0.18], [0.34, 0.45, -0.14], [0.42, 0.45, 0.2],
  [-0.45, 0.45, 0.2], [0.02, 0.45, -0.2],
  [-0.4, 0.82, 0.02], [-0.02, 0.8, -0.05], [0.38, 0.84, 0.05],
  [-0.22, 0.84, 0.24], [0.2, 0.82, -0.24], [0.0, 1.12, 0.08],
];

type V3 = [number, number, number];
type CamKey = { t: number; pos: V3; look: V3; fov: number; roll: number };
export type Shot = {
  id: number; a: number; b: number; line: string;
  light: "day" | "golden"; cInf: number; cams: CamKey[];
  bg: string; fog: [number, number];
};
const K = (t: number, pos: V3, look: V3, fov = 42, roll = 0): CamKey => ({ t, pos, look, fov, roll });

// set offsets: bedroom x=0, phone world x=60, market x=120
export const SHOTS: Shot[] = [
  { id: 1, a: 0, b: 5.39, line: "Sinta cuma mau beli satu charger, tapi tengah malam keranjangnya penuh dua belas barang",
    light: "golden", cInf: 12, bg: "#1c1836", fog: [9, 26], cams: [
      K(0.00, [-0.9, 1.8, 4.9], [1.0, 1.15, -0.6], 46, -2),
      K(2.62, [0.1, 1.55, 3.9], [1.3, 1.1, -0.45], 42, 2),
      K(5.39, [-0.5, 1.7, 4.7], [0.5, 1.05, -0.1], 44, -2),
    ] },
  { id: 2, a: 5.39, b: 17.03, line: "Jam 23.59 dia sudah siap: satu barang, anggaran rapi, janji lihat-lihat / aplikasi siap perang",
    light: "golden", cInf: 10, bg: "#1c1836", fog: [10, 28], cams: [
      K(5.39, [-3.1, 1.85, 4.8], [-0.2, 1.05, -0.6], 46, 2),
      K(11.20, [-1.0, 1.6, 4.2], [0.0, 1.05, -0.2], 43, -2),
      K(15.13, [0.9, 1.5, 3.7], [0.45, 1.1, 0.0], 41, 2),
      K(17.03, [1.5, 1.45, 3.1], [0.6, 1.12, 0.1], 39, -2),
    ] },
  { id: 3, a: 17.03, b: 28.13, line: "Hitung mundur berdetak / stok tersisa dua / harga coret 500rb jadi 199rb / grup: voucher mau hangus",
    light: "golden", cInf: 8, bg: "#241a3f", fog: [12, 34], cams: [
      K(17.03, [58.2, 1.15, 7.8], [59.8, 2.3, -2.0], 47, -3),
      K(21.31, [59.1, 1.6, 6.3], [59.9, 2.15, -1.8], 43, 2),
      K(24.69, [60.3, 1.5, 5.6], [60.6, 1.9, -1.6], 41, -2),
      K(28.13, [59.6, 1.55, 6.0], [59.9, 2.0, -1.7], 42, 2),
    ] },
  { id: 4, a: 28.13, b: 44.21, line: "Gratis ongkir kurang sedikit / menambah barang lebih mahal / beli dua gratis satu / jari lebih cepat dari otak",
    light: "golden", cInf: 10, bg: "#1c1836", fog: [10, 28], cams: [
      K(28.13, [-3.0, 2.05, 6.6], [-0.2, 1.1, 0.4], 46, 2),
      K(34.21, [-1.9, 1.85, 6.1], [-0.2, 1.12, 0.5], 43, -2),
      K(39.41, [-0.9, 1.75, 5.9], [-0.2, 1.15, 0.55], 41, 2),
      K(44.21, [0.2, 1.65, 5.6], [-0.1, 1.18, 0.6], 40, -2),
    ] },
  { id: 5, a: 44.21, b: 54.41, line: "Tunggu. Kenapa barang kemarin biasa saja terasa wajib dibeli malam ini juga? Takut kehilangan kesempatan",
    light: "golden", cInf: 14, bg: "#1c1836", fog: [9, 26], cams: [
      K(44.21, [0.5, 1.45, 3.3], [1.45, 1.15, -0.45], 40, 2),
      K(48.95, [0.15, 1.55, 3.9], [1.35, 1.1, -0.5], 42, -2),
      K(54.41, [-0.35, 1.75, 4.7], [1.2, 1.05, -0.6], 44, 0),
    ] },
  { id: 6, a: 54.41, b: 62.45, line: "Pernah antre bakso cuma karena gerobaknya mau tutup? Antrean terasa seperti perlombaan",
    light: "golden", cInf: 8, bg: "#f2b880", fog: [16, 55], cams: [
      K(54.41, [114.5, 2.9, 10.4], [119.2, 1.3, -1.2], 46, -2),
      K(58.29, [116.3, 2.4, 9.2], [119.4, 1.3, -1.1], 42, 2),
      K(62.45, [118.2, 2.1, 8.4], [119.5, 1.25, -0.9], 40, -2),
    ] },
  { id: 7, a: 62.45, b: 69.63, line: "Paginya, Sinta menatap tumpukan paket…",
    light: "day", cInf: 10, bg: "#cdeef7", fog: [11, 30], cams: [
      K(62.45, [-2.4, 1.9, 5.4], [1.1, 0.95, 0.3], 46, -2),
      K(66.14, [-1.0, 1.7, 4.9], [1.25, 1.0, 0.5], 43, 2),
      K(69.63, [0.15, 1.55, 4.5], [1.4, 1.05, 0.7], 41, -2),
    ] },
  { id: 8, a: 69.63, b: 75.8, line: "Yang dijual tengah malam itu bukan diskon. Yang dijual adalah rasa buru-buru",
    light: "golden", cInf: 14, bg: "#1c1836", fog: [9, 26], cams: [
      K(69.63, [0.2, 1.5, 3.1], [1.5, 1.15, -0.45], 40, 2),
      K(72.62, [-0.2, 1.65, 4.2], [1.4, 1.1, -0.5], 42, -2),
      K(75.80, [-0.9, 2.0, 5.4], [1.15, 1.05, -0.6], 45, 0),
    ] },
];
export const shotAt = (t: number) => SHOTS.find((s) => t >= s.a && t < s.b) ?? SHOTS[SHOTS.length - 1];

export function camAt(shot: Shot, t: number): { pos: V3; look: V3; fov: number; roll: number } {
  const ks = shot.cams;
  let i = 0;
  while (i < ks.length - 2 && t > ks[i + 1].t) i++;
  const A = ks[i], B = ks[Math.min(i + 1, ks.length - 1)];
  const u = glide((t - A.t) / Math.max(0.001, B.t - A.t));
  const mix3 = (a: V3, b: V3): V3 => [lerp(a[0], b[0], u), lerp(a[1], b[1], u), lerp(a[2], b[2], u)];
  return { pos: mix3(A.pos, B.pos), look: mix3(A.look, B.look), fov: lerp(A.fov, B.fov, u), roll: lerp(A.roll, B.roll, u) };
}

export class Scene {
  root = new THREE.Group();
  private bedroom = buildBedroom();
  private phone = buildPhoneWorld();
  private market = buildMarket();
  private cart = buildCart();
  private sinta = new Card(1.62);
  private sintaShadow = blobShadow(0.46);
  private penjual = new Card(1.66);
  private ibu: Card[] = [];
  private ibuShadows: THREE.Mesh[] = [];
  private amb = new THREE.AmbientLight(0xffffff, 0.55);
  private sun = new THREE.DirectionalLight(0xffffff, 1.6);
  private lamp = new THREE.PointLight(0xffc98a, 14, 9, 1.8);
  private phoneGlow = new THREE.PointLight(0xffa070, 8, 7, 1.8);
  private lastSecond = -1;

  constructor() {
    this.phone.group.position.x = 60;
    this.market.position.x = 120;
    this.cart.group.position.set(-0.95, 0, 0.85);
    this.cart.group.rotation.y = 0.18;
    this.cart.group.visible = false;
    this.root.add(this.bedroom.group, this.phone.group, this.market, this.cart.group);
    this.root.add(this.sinta.mesh, this.sintaShadow, this.penjual.mesh);
    for (let i = 0; i < 7; i++) {
      const c = new Card(1.58 + (i % 3) * 0.05);
      const sh = blobShadow(0.44);
      this.ibu.push(c); this.ibuShadows.push(sh);
      this.root.add(c.mesh, sh);
    }
    this.sun.position.set(6, 10, 7);
    this.lamp.position.set(2.95, 1.15, -1.7);
    this.root.add(this.amb, this.sun, this.lamp, this.phoneGlow);
  }

  private setLight(mode: "night" | "app" | "market" | "morning", clock: [number, number] = [0, 0]) {
    if (mode === "night") {
      this.lamp.position.set(2.95, 1.15, -1.7);
      this.amb.color.set("#4a4f8e"); this.amb.intensity = 0.42;
      this.sun.color.set("#8fa8e8"); this.sun.intensity = 0.4; this.sun.position.set(-6, 8, 4);
      this.lamp.intensity = 22; this.phoneGlow.intensity = 11;
      this.bedroom.windowMat.map = nightSkyTex();
      this.bedroom.clockMat.map = clockTex(clock[0], clock[1]);
      this.bedroom.lampShade.material = BASIC("#ffd97a", 1.5);
      this.bedroom.packages.visible = false;
    } else if (mode === "morning") {
      this.amb.color.set("#ffe8c8"); this.amb.intensity = 0.95;
      this.sun.color.set("#ffd9a0"); this.sun.intensity = 2.1; this.sun.position.set(-7, 9, 6);
      this.lamp.intensity = 0; this.phoneGlow.intensity = 0;
      this.bedroom.windowMat.map = morningSkyTex();
      this.bedroom.clockMat.map = clockTex(7, 5);
      this.bedroom.lampShade.material = BASIC("#e8ddcb", 0.85);
      this.bedroom.packages.visible = true;
    } else if (mode === "app") {
      this.amb.color.set("#7a6cc4"); this.amb.intensity = 0.72;
      this.sun.color.set("#ffb36b"); this.sun.intensity = 1.7; this.sun.position.set(66, 10, 8);
      this.lamp.intensity = 0; this.phoneGlow.intensity = 34;
      this.phoneGlow.position.set(59.1, 2.6, 0.4);
    } else {
      this.lamp.position.set(120.15, 2.5, -1.2);
      this.amb.color.set("#ffd9b0"); this.amb.intensity = 0.82;
      this.sun.color.set("#ffb36b"); this.sun.intensity = 2.0; this.sun.position.set(110, 7, 10);
      this.lamp.intensity = 16; this.phoneGlow.intensity = 0;
    }
    this.bedroom.windowMat.needsUpdate = true;
    this.bedroom.clockMat.needsUpdate = true;
  }

  private placeSinta(x: number, y: number, z: number, camPos: THREE.Vector3, scale = 1) {
    this.sinta.place(x, y, z, camPos, scale);
    this.sintaShadow.position.set(x, 0.015, z);
    this.sintaShadow.visible = y < 0.05;
  }

  /** Pose everything for time t (seconds); returns the camera look target. */
  update(t: number, cam: THREE.PerspectiveCamera, scene: THREE.Scene): THREE.Vector3 {
    const shot = shotAt(t);
    const c = camAt(shot, t);
    cam.position.set(...c.pos);
    cam.fov = c.fov;
    const look = new THREE.Vector3(...c.look);
    cam.lookAt(look);
    cam.rotation.z += (c.roll * Math.PI) / 180;
    cam.updateProjectionMatrix();
    scene.background = new THREE.Color(shot.bg);
    scene.fog = new THREE.Fog(new THREE.Color(shot.bg), shot.fog[0], shot.fog[1]);

    const lt = t - shot.a;
    const blink = blinkAt(t, 3);
    this.penjual.visible = false;
    this.ibu.forEach((c2) => (c2.visible = false));
    this.ibuShadows.forEach((s) => (s.visible = false));
    this.cart.group.visible = shot.id === 4 || (shot.id === 1 && lt > 2.0);
    this.cart.promo.visible = shot.id === 4 && lt > 1.2;
    this.phone.chatBubbles.forEach((b) => (b.visible = false));

    if (shot.id === 1 || shot.id === 5 || shot.id === 8) {
      this.setLight("night", [0, 0]);
      // seated on the bed edge: card raised so hips meet the mattress (top y=0.68),
      // plane z=-0.40, bed front face z=-0.55 (0.15 m clear), feet dangle above the rug
      let expr: Expr = "neutral";
      if (shot.id === 1) expr = lt < 2.0 ? "nervous" : "shock";
      else if (shot.id === 5) expr = lt < 1.0 ? "shock" : lt < 5.4 ? "nervous" : "dazed";
      else expr = lt < 2.6 ? "dazed" : "neutral";
      const frozen = shot.id === 5 && lt < 1.0; // "Tunggu." — everything holds
      this.sinta.pose({ outfit: SINTA_PAJAMA, expr, mode: "sit", phone: true, look: 0,
        blink: frozen ? 0 : blink, headTilt: shot.id === 5 ? 3 : 7,
        tilt: frozen ? 0 : Math.sin(t * 1.4) * 1.6, seed: 5 });
      this.placeSinta(1.55, 0.46, -0.4, cam.position);
      this.phoneGlow.position.set(1.55, 1.05, 0.35);
      if (shot.id === 1 && lt > 2.0) {
        // "keranjangnya penuh dua belas barang": cart rolls in already full
        const roll = smooth((lt - 2.0) / 1.1);
        this.cart.group.position.set(lerp(-3.2, -0.45, roll), 0, 0.35);
        this.cart.items.forEach((item, i) => {
          item.visible = true;
          item.position.set(CART_SPOTS[i][0], CART_SPOTS[i][1], CART_SPOTS[i][2]);
          item.rotation.y = i * 0.7;
        });
      }
      const flicker = shot.id === 8 ? Math.max(0, 1 - smooth((lt - 2.9) / 2.6)) : 1;
      this.phoneGlow.intensity = 11 * flicker * (0.9 + 0.1 * Math.sin(t * 23));
      this.bedroom.stringLights.forEach((b, i) => {
        const m = b.material as THREE.MeshBasicMaterial;
        m.color.setHSL((i % 4) / 4, 0.75, 0.62 + 0.1 * Math.sin(t * 3 + i * 1.7));
        m.color.multiplyScalar(1.5);
      });
    } else if (shot.id === 2) {
      this.setLight("night", [23, 59]);
      // 23.59, ready and calm: slow stroll across the rug while scrolling;
      // z=0.55 keeps her clear of desk/chair/shelf
      const u = smooth(lt / (shot.b - shot.a));
      const x = lerp(-1.15, 0.5, u);
      const walking = lt > 1.0 && lt < 9.6;
      const expr: Expr = lt < 6.4 ? "smile" : lt < 8.7 ? "grin" : "nervous";
      this.sinta.pose({ outfit: SINTA_PAJAMA, expr,
        mode: walking ? "stroll" : "stand", phase: t * 0.85, phone: true, blink,
        headTilt: 6, look: Math.sin(t * 0.8) * 0.7, seed: 5 });
      this.placeSinta(x, 0, 0.55, cam.position);
      this.phoneGlow.position.set(x, 1.05, 1.0);
      this.phoneGlow.intensity = lt > 8.7 ? 15 + Math.sin(t * 18) * 3 : 11;
    } else if (shot.id === 3) {
      this.setLight("app");
      // countdown ticking down fast; stock bar nearly empty (tersisa dua)
      const sec = Math.floor(t * 2);
      if (sec !== this.lastSecond) {
        this.lastSecond = sec;
        const remain = Math.max(0, 3599 - Math.floor(lt * 210));
        const hh = String(Math.floor(remain / 3600)).padStart(2, "0");
        const mm = String(Math.floor((remain % 3600) / 60)).padStart(2, "0");
        const ss = String(remain % 60).padStart(2, "0");
        this.phone.screenMat.map = phoneScreenTex(`${hh}:${mm}:${ss}`, lerp(0.3, 0.045, clamp01(lt / 6)));
        this.phone.screenMat.needsUpdate = true;
      }
      // stock shelf dwindles to 2 boxes
      const keep = new Set([5, 6]);
      this.phone.stockBoxes.forEach((b, i) => {
        if (keep.has(i)) { b.scale.setScalar(1 + 0.05 * Math.sin(t * 6)); b.visible = true; return; }
        const at = 0.4 + (i % 14) * 0.3;
        const s = 1 - smooth((lt - at) / 0.45);
        b.scale.setScalar(Math.max(0.001, s));
        b.visible = s > 0.01;
      });
      // group-chat bubbles pop in one by one ("cepat, vouchernya mau hangus!")
      this.phone.chatBubbles.forEach((b, i) => {
        const at = 6.2 + i * 1.05;
        const pop = smooth((lt - at) / 0.35);
        b.visible = pop > 0.02;
        b.scale.setScalar(Math.max(0.01, pop * (1 + 0.06 * Math.sin(t * 5 + i * 2))));
        b.rotation.y = Math.sin(t * 1.1 + i * 2.1) * 0.14;
      });
      this.phone.vouchers.forEach((v, i) => {
        v.position.y += Math.sin(t * 1.7 + i * 1.9) * 0.0016;
        v.rotation.y = Math.sin(t * 0.9 + i * 2.2) * 0.35;
        v.rotation.z = Math.sin(t * 1.3 + i) * 0.07;
      });
      this.phone.coins.forEach((coin, i) => {
        coin.rotation.y = t * (1.4 + (i % 5) * 0.3) + i;
        coin.position.y += Math.sin(t * 2.1 + i * 2.7) * 0.0012;
      });
      const expr: Expr = lt < 1.6 ? "nervous" : lt < 9.4 ? "shock" : "nervous";
      this.sinta.pose({ outfit: SINTA, expr, mode: "stand", phone: false, blink,
        headTilt: -6, tilt: Math.sin(t * 2.2) * 2.2,
        wave: lt > 9.4 ? (Math.sin(t * 7) + 1) / 2 : undefined, seed: 5 });
      this.placeSinta(60.25, 0, 1.5, cam.position, 1.12);
    } else if (shot.id === 4) {
      this.setLight("night", [0, 2]);
      this.cart.group.position.set(-0.75, 0, 0.85);
      // charger lands first, then eleven extras rain in faster and faster
      // (vertical falls only, landing spots inside the rim — no wall intersections)
      const dropAt = [0.9, 3.9, 5.0, 6.1, 7.2, 8.3, 9.3, 10.2, 11.1, 11.9, 12.7, 13.5];
      this.cart.items.forEach((item, i) => {
        const dt = lt - dropAt[i];
        if (dt < 0) { item.visible = false; return; }
        item.visible = true;
        const fall = clamp01(dt / 0.5);
        const y = lerp(2.75, CART_SPOTS[i][1], fall * fall) +
          (fall >= 1 ? Math.abs(Math.sin((dt - 0.5) * 14)) * 0.05 * Math.exp(-(dt - 0.5) * 6) : 0);
        item.position.set(CART_SPOTS[i][0], y, CART_SPOTS[i][2]);
        item.rotation.y = i * 0.7 + (1 - fall) * 1.2;
      });
      // promo props bob gently above the cart (clear of falling items' columns)
      this.cart.promo.position.y = Math.sin(t * 1.8) * 0.045;
      this.cart.promo.rotation.y = Math.sin(t * 0.8) * 0.08;
      const expr: Expr = lt < 3.9 ? "grin" : lt < 9.6 ? "nervous" : "dazed";
      this.sinta.pose({ outfit: SINTA_PAJAMA, expr, mode: "stand", phone: true, blink,
        headTilt: 6, tilt: Math.sin(t * (lt > 12.5 ? 5.5 : 1.6)) * 1.8, seed: 5 });
      this.placeSinta(0.62, 0, 1.15, cam.position);
      this.phoneGlow.position.set(0.62, 1.05, 1.6);
    } else if (shot.id === 6) {
      this.setLight("market");
      // bakso seller behind the gerobak (gerobak back face z=-2.18; card z=-2.6, clear)
      this.penjual.visible = true;
      this.penjual.pose({ outfit: PENJUAL, expr: "grin", mode: "stand",
        wave: (Math.sin(t * 5.2) + 1) / 2, blink: blinkAt(t, 8), seed: 9 });
      this.penjual.place(122.45, 0, -0.95, cam.position, 1.05);
      // queue for the bakso cart: a diagonal line shuffling forward, lanes kept
      // apart in x/z so cards never pass through each other or the gerobak
      // (gerobak front face z=-1.22; head of queue z=-0.55, 0.67 m clear)
      const queue: [number, number][] = [
        [-0.75, -0.45], [-1.65, 0.3], [-2.55, 1.05], [-3.45, 1.8],
        [0.45, -0.25], [1.55, 0.6], [2.65, 1.45],
      ];
      this.ibu.forEach((card, i) => {
        const [qx, qz] = queue[i];
        const shuffle = Math.sin(t * 2.6 + i * 1.4) * 0.05;
        const creep = smooth(lt / (shot.b - shot.a)) * 0.34; // whole queue inches forward
        const x = 120 + qx + creep * 0.55;
        const z = qz - creep + shuffle * 0.4;
        card.visible = true;
        card.pose({ outfit: IBU(i + 1), expr: i % 3 === 0 ? "nervous" : "smile",
          mode: "stroll", phase: t * 0.9 + i * 0.35,
          wave: i === 0 ? (Math.sin(t * 6.5) + 1) / 2 : undefined,
          blink: blinkAt(t, i + 2), seed: i + 3, basket: i % 2 === 0 });
        card.place(x, 0, z, cam.position, 0.94);
        const sh = this.ibuShadows[i];
        sh.visible = true; sh.position.set(x, 0.015, z);
      });
      // Sinta joins the back of the queue, basket in hand
      const su = smooth(lt / 2.9);
      const sx = 120 + lerp(-3.8, -2.4, su);
      const sz = lerp(4.0, 2.6, su);
      this.sinta.pose({ outfit: SINTA, expr: lt < 2.5 ? "nervous" : "dazed",
        mode: su < 0.97 ? "march" : "stroll", phase: t * 1.15, basket: true, blink,
        tilt: Math.sin(t * 3.1) * 2.2, seed: 5 });
      this.placeSinta(sx, 0, sz, cam.position, 1.07);
    } else if (shot.id === 7) {
      this.setLight("morning");
      const expr: Expr = lt < 3.4 ? "dazed" : lt < 6.2 ? "nervous" : "neutral";
      this.sinta.pose({ outfit: SINTA_PAJAMA, expr, mode: "stand", blink, look: 0.8,
        headTilt: 9, tilt: Math.sin(t * 0.9) * 1.2,
        wave: lt > 3.4 && lt < 6.2 ? 0.85 : undefined, seed: 5 });
      // packages stack starts at x=0.92 (leftmost box edge); Sinta card half-width ~0.49 at x=0.35
      this.placeSinta(0.35, 0, 1.1, cam.position);
    }
    return look;
  }
}
