// Our cast as lit flat sprites in the 3D world (template cast machinery: canvas pool, yaw-only billboards
// shaded by cardShade(), contact blobs, NOINK layer). Roles for Payung Lipat: Sinta (hero, coral jacket +
// pink dress + mustard selempang bag drawn over the card), ibu warung, warga emperan, anak jas hujan.
// All bean-head cards drawn by toon.ts bodyFront/bodySide; the bag/shopping/wet patches are extra Pen
// strokes in the same 600x1000 design space so they can never detach or clip through the card.
import * as THREE from "three";
import {
  Pen, bodyFront, bodySide, fxBurst, fxStars, fxRing, fxShadow, fxContact,
  Outfit, Expr, FrontOpts, SideOpts,
} from "./toon";
import { FPS, SHOTS, smooth, clamp01 } from "./story";
import { NOINK } from "./ink";
import { cardShade, blobMaterial, CARD_K } from "./cardshade";

// ---------------- canvas pool ----------------
type Entry = { cv: HTMLCanvasElement; tex: THREE.CanvasTexture; w: number; h: number };
export type Req = { key: string; w: number; h: number; k: number; draw: (p: Pen) => void; tex?: THREE.CanvasTexture };
const makeEntry = (w: number, h: number): Entry => {
  const cv = document.createElement("canvas");
  cv.width = w; cv.height = h;
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  return { cv, tex, w, h };
};
export class Pool {
  private live = new Map<string, Entry>();
  private free: Entry[] = [];
  private reqs: Req[] = [];
  req(key: string, w: number, h: number, k: number, draw: (p: Pen) => void) {
    const r: Req = { key: `${w}x${h}|${key}`, w, h, k, draw };
    this.reqs.push(r);
    return r;
  }
  flush() {
    const want = new Map<string, Req[]>();
    for (const r of this.reqs) { const l = want.get(r.key); if (l) l.push(r); else want.set(r.key, [r]); }
    for (const [key, e] of this.live) if (!want.has(key)) { this.live.delete(key); this.free.push(e); }
    for (const [key, rs] of want) {
      let e = this.live.get(key);
      if (!e) {
        const r = rs[0], i = this.free.findIndex((x) => x.w === r.w && x.h === r.h);
        e = i >= 0 ? this.free.splice(i, 1)[0] : makeEntry(r.w, r.h);
        const g = e.cv.getContext("2d")!;
        g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, e.w, e.h); g.setTransform(r.k, 0, 0, r.k, 0, 0);
        r.draw(new Pen(g));
        e.tex.needsUpdate = true;
        this.live.set(key, e);
      }
      for (const r of rs) r.tex = e.tex;
    }
    this.reqs = [];
  }
}

// ---------------- sprite meshes ----------------
const blank = (() => { const c = document.createElement("canvas"); c.width = c.height = 2; return new THREE.CanvasTexture(c); })();
export const SU = 0.00216; // metres per design unit: 1000 units = 2.16 m
export const SU_SWING = 2.3 / 1830; // swing canvas: rope of 1830 units = 2.3 m
const BODY = (() => { const g = new THREE.PlaneGeometry(600 * SU, 1000 * SU); g.translate(0, (975 - 500) * SU, 0); return g; })();
const CARD = new THREE.PlaneGeometry(1, 1);
/** world roots that hold actors (to find the scene's sun when world.ts does not pass it) */
const ROOTS = new Set<THREE.Object3D>();

/** lit flat character: cardShade() material, receives shadows (dims to the bright floor only), casts its silhouette
 *  when world.ts says so (golden). Drawn after the contact blobs (renderOrder 1). */
export class Actor {
  mesh: THREE.Mesh; mat: THREE.MeshLambertMaterial; dmat: THREE.MeshDepthMaterial; r: Req | null = null;
  constructor(parent: THREE.Object3D, geo: THREE.BufferGeometry = BODY) {
    this.mat = cardShade(new THREE.MeshLambertMaterial({ map: blank, alphaTest: 0.5, side: THREE.DoubleSide }));
    this.mat.alphaToCoverage = false; // A2C + MSAA left 1 px sky-depth seams on blurred far cards (POST)
    this.dmat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: blank, alphaTest: 0.5, side: THREE.DoubleSide });
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.customDepthMaterial = this.dmat;
    // rim width is in output pixels: tell the card shader the render height (1920 = 1080 x 1920 frame)
    this.mesh.onBeforeRender = (r) => { const rt = r.getRenderTarget(); CARD_K.uPx.value = (rt ? rt.height : r.domElement.height) / 1920; };
    this.mesh.castShadow = false; this.mesh.receiveShadow = true; this.mesh.visible = false;
    this.mesh.rotation.order = "YXZ"; this.mesh.renderOrder = 1; this.mesh.layers.set(NOINK);
    parent.add(this.mesh);
    ROOTS.add(parent);
  }
  bind() { const t = this.r?.tex; if (t) { this.mat.map = t; this.dmat.map = t; } }
}
/** unlit effect card: hard cut-out (ink drawings), soft see-through (dust, mist) or a multiply ground blob */
export class Fx {
  mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; soft: THREE.MeshBasicMaterial; blob: THREE.MeshBasicMaterial; r: Req | null = null;
  constructor(parent: THREE.Object3D) {
    this.mat = new THREE.MeshBasicMaterial({ map: blank, alphaTest: 0.5, side: THREE.DoubleSide });
    this.mat.alphaToCoverage = false; // A2C + MSAA left 1 px sky-depth seams on blurred far cards (POST)
    this.soft = new THREE.MeshBasicMaterial({ map: blank, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    this.blob = blobMaterial(blank);
    this.mesh = new THREE.Mesh(CARD, this.mat);
    this.mesh.visible = false; this.mesh.layers.set(NOINK);
    parent.add(this.mesh);
  }
  use(soft: boolean) { this.mesh.material = soft ? this.soft : this.mat; }
  bind() {
    const t = this.r?.tex;
    if (!t) return;
    if (this.r!.key.includes("|blob|")) {
      // no mipmaps: at grazing views the mip chain averages the blob with its white surround and it fades out
      if (t.generateMipmaps) { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.needsUpdate = true; }
      this.blob.map = t; this.mesh.material = this.blob; this.mesh.renderOrder = 0.5;
    }
    else { this.mat.map = t; this.soft.map = t; this.mesh.renderOrder = 0; }
  }
}

// ---------------- placements ----------------
export type Place = {
  key: string; draw: (p: Pen) => void; x: number; y: number; z: number;
  scale?: number; mirror?: boolean; yaw?: number; geo?: "body" | "swing"; roll?: number; size?: [number, number, number];
};
export type FxPlace = { key: string; cw: number; ch: number; draw: (p: Pen) => void; x: number; y: number; z: number; w: number; h: number; flat?: boolean; rot?: number; soft?: boolean };
/** sun = world direction TOWARD the sun (optional: when absent the scene's shadow-casting light is used) */
export type CamInfo = { pos: THREE.Vector3; right: THREE.Vector3; sun?: THREE.Vector3 };

const hh = (i: number, s = 0) => { const v = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return v - Math.floor(v); };
const q = (v: number, n = 120) => Math.round(v * n) / n;
const vOf = (i: number) => (i * 7 + (i >> 2)) % 4;
/** head-shape seed: 7 shapes, so marching soldiers in step still share canvases */
const seedOf = (i: number) => ((i * 5 + 3) % 7) + 1;
/** drawing resolution by distance: [canvas w, h, scale from the 600 x 1000 design]; sized for the 1440 x 2560 final */
const tier = (d: number): [number, number, number] =>
  d < 3.2 ? [1800, 3000, 3.0] : d < 6.5 ? [1080, 1800, 1.8] : d < 16 ? [480, 800, 0.8] : [240, 400, 0.4];

// ---------------- light ----------------
const SUN = new THREE.Vector3(0.5, 0.75, -0.4).normalize();
const tmp = new THREE.Vector3();
let LNAME: "day" | "golden" = "day";
const sunOf = (root: THREE.Object3D) => {
  let s: THREE.DirectionalLight | null = null;
  root.traverse((o) => { if (!s && o instanceof THREE.DirectionalLight && o.castShadow) s = o; });
  return s as THREE.DirectionalLight | null;
};
/** the sun of the world that is calling: the attached root whose sun target sits on this camera's view axis */
const findSun = (cam: CamInfo, out: THREE.Vector3) => {
  if (cam.sun) return out.copy(cam.sun).normalize();
  let best: THREE.DirectionalLight | null = null, err = Infinity;
  for (const r of ROOTS) {
    if (!r.parent) continue;
    const s = sunOf(r);
    if (!s) continue;
    const d = tmp.copy(s.target.position).sub(cam.pos), e = Math.abs(d.dot(cam.right)) / (d.length() || 1);
    if (e < err) { err = e; best = s; }
  }
  return best ? out.copy(best.position).sub(best.target.position).normalize() : out;
};
/** canvas angle the sun comes FROM on an upright card facing the camera, in 45-degree steps (small texture cache) */
const light2D = (cam: CamInfo, mirror: boolean) => {
  const sx = SUN.dot(cam.right) * (mirror ? -1 : 1), sy = -SUN.y;
  return Math.round(Math.atan2(sy, sx) / (Math.PI / 4)) * (Math.PI / 4);
};

/** front / side view and mirroring for someone at (x, z) walking along (dx, dz); fs = foreshortening of the walk */
const viewOf = (cam: CamInfo, x: number, z: number, dx: number, dz: number) => {
  const tx = cam.pos.x - x, tz = cam.pos.z - z, tl = Math.hypot(tx, tz) || 1;
  const c = (tx * dx + tz * dz) / tl;
  return { side: c < 0.57, mirror: dx * cam.right.x + dz * cam.right.z < 0, fs: Math.round(Math.sqrt(Math.max(0, 1 - c * c)) * 20) / 20 };
};

// ---------------- life: blinks and reaction timing ----------------
/** reference expression and action changes land 0-3 f before the word onset */
const LEAD = 2 / FPS;
/** eyelid 0 open .. 1 shut. Reference: gaps 0.5-2.3 s, 4-frame blink half / shut / shut / half, plus a blink across
 *  every expression swap (the shut frames hide the swap) */
const LID = [0.5, 1, 1, 0.5];
const lidAt = (t: number, i: number, swaps: number[] = []) => {
  const f = Math.round(t * FPS);
  for (const ts of swaps) { const k = f - Math.round((ts - LEAD) * FPS) + 1; if (k >= 0 && k < 4) return LID[k]; }
  let s = Math.round(-60 * hh(i, 9));
  for (let n = 0; s <= f && n < 400; n++) {
    const k = f - s;
    if (k >= 0 && k < 4) return LID[k];
    s += Math.round(15 + 54 * hh(i * 31 + n, 13)); // next blink 0.5-2.3 s later
  }
  return 0;
};
const fkey = (o: object) => JSON.stringify(o, (_k, v) => (typeof v === "number" ? q(v) : v));

type Who = { i: number; o: Outfit; okey: string };
/** one character drawing in the 600 x 1000 design space, sized by distance, lit from the scene's sun */
const person = (cam: CamInfo, who: Who, x: number, y: number, z: number, view: { side: boolean; mirror: boolean }, fo: FrontOpts, so: SideOpts, scale = 1, overlay?: (p: Pen) => void): Place & { tierKey: string } => {
  const d = cam.pos.distanceTo(tmp.set(x, y + 1.2, z)) / scale;
  const [w, h, k] = tier(d);
  const mirror = view.side && view.mirror, light = light2D(cam, mirror), seed = seedOf(who.i);
  const f2: FrontOpts = { ...fo, light, seed }, s2: SideOpts = { ...so, light, seed };
  const key = view.side ? `S|${who.okey}|${fkey(s2)}` : `F|${who.okey}|${fkey(f2)}`;
  return {
    key, x, y, z, scale, mirror, tierKey: `${w}`,
    draw: (p) => { if (view.side) bodySide(p, who.o, s2); else bodyFront(p, who.o, f2); overlay?.(p); },
    size: [w, h, k],
  };
};

/** ground shadow under a standing / sitting card (review rounds 2-4), multiply, blue-violet: a TIGHT contact pool right under
 *  the feet (~.5 on screen at the core) so nobody floats, plus by day (cards cast no real shadow) a lighter soft tail
 *  stretched AWAY from the sun, length ~1.6 m / tan(sun elevation), capped. Golden: world.ts casts real card shadows. */
const CONTACT: Record<"day" | "golden", [number, number, number]> = { day: [0.2, 0.21, 0.33], golden: [0.24, 0.2, 0.33] };
const TAIL: [number, number, number] = [0.42, 0.44, 0.62];
const toSrgb = (v: number) => { const c = clamp01(v); return c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055; };
const hexOf = (c: [number, number, number], k: number) => "#" + c.map((v) => Math.round(255 * toSrgb(1 - (1 - v) * k)).toString(16).padStart(2, "0")).join("");
const blob = (out: Stage, x: number, y: number, z: number, sc = 1, k = 1) => {
  const hl = Math.hypot(SUN.x, SUN.z) || 1, ox = -SUN.x / hl, oz = -SUN.z / hl, rot = Math.atan2(-ox, -oz);
  if (LNAME === "day") {
    const el = Math.asin(Math.min(0.99, Math.max(0.1, SUN.y)));
    const len = Math.min(2.4, Math.max(0.5, 1.6 / Math.tan(el))) * sc, h = len + 0.55 * sc, c = 0.3 * h; // feet at v = .2 of the card
    const tc = hexOf(TAIL, k);
    out.fx.push({ key: `blob|shadow|${tc}`, cw: 128, ch: 256, draw: (p) => fxShadow(p, tc), x: x + ox * c, y: y + 0.018, z: z + oz * c,
      w: 0.72 * sc, h, flat: true, rot });
  }
  const cc = hexOf(CONTACT[LNAME], k);
  out.fx.push({ key: `blob|contact|${cc}`, cw: 128, ch: 128, draw: (p) => fxContact(p, cc), x: x + ox * 0.03 * sc, y: y + 0.022, z: z + oz * 0.03 * sc,
    w: 0.52 * sc, h: 0.4 * sc, flat: true, rot });
};

// ---------------- crowd by shot ----------------
export type Stage = { places: Place[]; fx: FxPlace[] };

// ---------------- Payung Lipat cast ----------------

// ---------------- Noda cast (v4: acting overlay) ----------------
// Bima bean-head card + overlay lengan/tangan/prop dalam design space 600x1000 yang sama,
// jadi prop selalu dipegang tangan dan tidak pernah clipping menembus badan/meja/baskom.
// Lengan gantung bawaan bodyFront dihapus sebagian (destination-out pada forearm) lalu
// digambar ulang sebagai lengan beraksi; pose lengan terangkat yang sama sepanjang video hilang.
import { nodaAt, ACT, seg, lerp } from "./story";
const SKIN_ID = ["#c99067", "#b57e56", "#d9a877", "#a06a42"];
const BIMA: Outfit = { jacket: "#fbf7ec", pants: "#2f3a5a", boots: "#2c2430", hat: "hair", hair: "#1d1410", skin: SKIN_ID[1] };
const UNDER: Outfit = { ...BIMA, jacket: "#2f8a8a" }; // kaus dalam saat kemeja direndam/dibilas
const who = (i: number, o: Outfit, k: string): Who => ({ i, o, okey: k });
type P2 = [number, number];
const l2 = (a: P2, b: P2, u: number): P2 => [lerp(a[0], b[0], u), lerp(a[1], b[1], u)];
const RED = "#c1271b", INKC = "#241726";

/** sambal splat di dada; k 0..1,6 (melebar saat dikucek, memudar+mengecil saat dibilas) */
const stain = (k: number) => (p: Pen) => {
  if (k <= 0.03) return;
  const r = 15 + k * 33, a = Math.min(1, 0.35 + k * 0.65);
  const c1 = `rgba(193,39,27,${a.toFixed(2)})`, c2 = `rgba(163,31,20,${a.toFixed(2)})`;
  p.ell(300, 560, r, r * 0.78, c1, 0);
  p.ell(300 - r * 0.82, 543, r * 0.34, r * 0.3, c1, 0);
  p.ell(300 + r * 0.78, 588, r * 0.3, r * 0.26, c2, 0);
  p.ell(316, 518, r * 0.22, r * 0.2, c1, 0);
  p.stroke([[292, 588], [288, 588 + k * 34]], 11, c1);
};
/** hapus forearm gantung bawaan (siku->tangan) supaya lengan overlay terbaca satu lengan */
const eraseForearms = (p: Pen) => {
  const g = p.g; g.save(); g.globalCompositeOperation = "destination-out";
  g.lineCap = "round"; g.lineWidth = 46; g.strokeStyle = "#000";
  for (const s of [-1, 1]) { g.beginPath(); g.moveTo(300 + s * 112, 552); g.lineTo(300 + s * 117, 656); g.stroke(); }
  g.restore();
};
/** lengan beraksi: bahu -> siku keluar -> tangan (skin) di titik kontak prop */
const arm = (p: Pen, side: -1 | 1, hand: P2, sleeve: string) => {
  p.ol = 4.5;
  const sh: P2 = [300 + side * 70, 455];
  const el: P2 = [(sh[0] + hand[0]) / 2 + side * 62, Math.max(sh[1], hand[1]) + 26];
  p.line([sh, el, hand], sleeve, 27);
  p.ell(hand[0], hand[1], 21, 17, SKIN_ID[1], 5);
};
const fingers = (p: Pen, x: number, y: number, dx = 0) => {
  for (let i = -1; i <= 1; i++) p.stroke([[x + i * 13, y - 6], [x + i * 15 + dx, y - 24]], 9, SKIN_ID[1]);
};
const sparkle = (p: Pen, x: number, y: number, s: number, col = "#ffd84a") => {
  p.poly([[x, y - s], [x + s * 0.28, y - s * 0.28], [x + s, y], [x + s * 0.28, y + s * 0.28],
    [x, y + s], [x - s * 0.28, y + s * 0.28], [x - s, y], [x - s * 0.28, y - s * 0.28]], col, 4);
};
/** mangkuk sambal merah di tangan; spoonHead = posisi kepala sendok (design space) */
const bowl = (p: Pen, cx: number, cy: number, r: number, tilt: number, spoonHead?: P2, spoonHand?: P2, drip = 0) => {
  const g = p.g; g.save(); g.translate(cx, cy); g.rotate(tilt); p.ol = 6;
  p.ell(0, 8, r, r * 0.74, "#2f8a8a", 6, 0, 180);            // badan mangkuk
  p.ell(0, r * 0.34, r * 0.82, r * 0.2, "#ffd84a", 0, 15, 165); // garis hias
  p.ell(0, 0, r, r * 0.32, "#ffffff", 6);                     // bibir mangkuk
  p.ell(0, -3, r * 0.86, r * 0.26, RED, 0);                   // sambal penuh nyaris tumpah
  p.ell(-r * 0.34, -r * 0.1, r * 0.3, r * 0.1, "#e0483a", 0);
  p.ell(r * 0.3, r * 0.02, r * 0.2, r * 0.08, "#8f1d12", 0);
  for (let i = 0; i < 5; i++) p.dot(-r * 0.55 + i * r * 0.27, -r * 0.08 + (i % 2) * r * 0.1, r * 0.045, "#ffd84a");
  if (drip > 0.05) { p.ell(r * 0.97, r * 0.16 + drip * 16, 9, 13 + drip * 10, RED, 3); } // tetes di bibir
  g.restore();
  if (spoonHead && spoonHand) {
    p.ol = 4; p.line([spoonHand, spoonHead], "#c9ccd2", 11);
    p.ell(spoonHead[0], spoonHead[1], 24, 15, "#e8ecf0", 4);
    p.ell(spoonHead[0], spoonHead[1] - 4, 18, 10, RED, 0);   // sambal di sendok
  }
};
/** cipratan meluncur dari mangkuk/sendok ke dada */
const splash = (p: Pen, from: P2, to: P2, u: number) => {
  for (let i = 0; i < 7; i++) {
    const k = clamp01(u * 1.25 - i * 0.055); if (k <= 0) continue;
    const x = lerp(from[0], to[0], k) + (i - 3) * 13 * k;
    const y = lerp(from[1], to[1], k) - Math.sin(k * Math.PI) * 52 + (i % 3 - 1) * 15 * k;
    p.ell(x, y, 13 - i, 10 - i * 0.7, i % 2 ? RED : "#e0483a", 3);
  }
};
/** kemasan Loxus dengan label kontras penuh terbaca: LOXUS / FABRIC / CLEANER */
const bottle = (p: Pen, cx: number, cy: number, s: number, tilt: number, cap = true) => {
  const g = p.g; g.save(); g.translate(cx, cy); g.rotate(tilt); g.scale(s, s);
  const rr = (x: number, y: number, w: number, h: number, r: number, fill: string, ol = 6) => {
    g.beginPath(); g.roundRect(x, y, w, h, r); g.fillStyle = fill; g.fill();
    if (ol) { g.lineWidth = ol; g.strokeStyle = INKC; g.stroke(); }
  };
  rr(-62, -92, 124, 212, 26, "#0e7c86");                       // badan botol teal
  rr(-62, -92, 34, 212, 16, "rgba(255,255,255,0.20)", 0);     // highlight
  rr(-26, -128, 52, 42, 8, "#0e7c86");                         // leher
  if (cap) rr(-32, -162, 64, 40, 9, "#ffd84a");                // tutup kuning
  rr(-54, -66, 108, 158, 12, "#ffffff", 5);                    // label putih
  g.textAlign = "center"; g.fillStyle = "#0e7c86";
  g.font = "800 37px 'Baloo 2', Arial, sans-serif"; g.fillText("LOXUS", 0, -24);
  g.fillStyle = "#ffd84a"; g.fillRect(-54, -12, 108, 10);
  g.fillStyle = INKC; g.font = "800 31px 'Baloo 2', Arial, sans-serif";
  g.fillText("FABRIC", 0, 34); g.fillText("CLEANER", 0, 72);
  g.restore();
};
/** gelas takar transparan + level cairan */
const cup = (p: Pen, cx: number, cy: number, tilt: number, fillK: number) => {
  const g = p.g; g.save(); g.translate(cx, cy); g.rotate(tilt);
  g.beginPath(); g.moveTo(-46, -52); g.lineTo(46, -52); g.lineTo(36, 54); g.lineTo(-36, 54); g.closePath();
  g.fillStyle = "rgba(168,216,240,0.55)"; g.fill(); g.lineWidth = 6; g.strokeStyle = INKC; g.stroke();
  if (fillK > 0.03) { const y = 48 - fillK * 88; g.beginPath();
    g.moveTo(-40 + fillK * 4, y); g.lineTo(40 - fillK * 4, y); g.lineTo(36, 50); g.lineTo(-36, 50); g.closePath();
    g.fillStyle = "rgba(20,160,170,0.85)"; g.fill(); }
  g.strokeStyle = INKC; g.lineWidth = 4;
  for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(18, -28 + i * 26); g.lineTo(38 - i * 2, -28 + i * 26); g.stroke(); }
  g.restore();
};
/** aliran cairan tuang (botol->gelas, gelas->baskom, gayung->kemeja) */
const stream = (p: Pen, a: P2, b: P2, w = 13, col = "rgba(20,160,170,0.9)") => {
  const mid: P2 = [(a[0] + b[0]) / 2 + 6, (a[1] + b[1]) / 2];
  p.stroke([a, mid, b], w, col); p.stroke([a, mid, b], w * 0.38, "rgba(255,255,255,0.85)");
  p.ell(b[0], b[1], w * 1.5, w * 0.55, col, 0);
};
/** kemeja putih diangkat dua tangan; stainK memudar bertahap, wet = kilap basah + tetes */
const shirtHeld = (p: Pen, cx: number, cy: number, w: number, stainK: number, wet = true) => {
  const h = w * 1.18; p.ol = 6;
  p.poly([[cx - w / 2, cy - h / 2 + 26], [cx - w / 2 - 52, cy - h / 2 + 96], [cx - w / 2 + 6, cy - h / 2 + 128],
    [cx - w / 2 + 6, cy + h / 2], [cx + w / 2 - 6, cy + h / 2], [cx + w / 2 - 6, cy - h / 2 + 128],
    [cx + w / 2 + 52, cy - h / 2 + 96], [cx + w / 2, cy - h / 2 + 26], [cx + 42, cy - h / 2], [cx - 42, cy - h / 2]], "#fbf7ec", 6);
  p.poly([[cx - 42, cy - h / 2], [cx, cy - h / 2 + 44], [cx + 42, cy - h / 2]], "#efe6d2", 5); // kerah
  for (let i = 0; i < 4; i++) p.dot(cx, cy - h / 2 + 78 + i * 52, 6, "#8a7f86");
  if (stainK > 0.03) {
    const r = 10 + stainK * 40, a = Math.min(0.85, 0.22 + stainK * 0.95);
    p.ell(cx, cy + 6, r, r * 0.78, `rgba(193,39,27,${a.toFixed(2)})`, 0);
    p.ell(cx - r * 0.8, cy - 12, r * 0.32, r * 0.28, `rgba(193,39,27,${a.toFixed(2)})`, 0);
    p.ell(cx + r * 0.75, cy + 26, r * 0.28, r * 0.24, `rgba(163,31,20,${a.toFixed(2)})`, 0);
  }
  if (wet) for (let i = 0; i < 6; i++)
    p.ell(cx - w / 2 + 30 + i * (w - 50) / 5, cy + h / 2 + 14 + (i % 3) * 16, 7, 11, "rgba(127,212,232,0.9)", 3);
};
const miniShirt = (p: Pen, cx: number, cy: number, s: number, col = "#fbf7ec") => {
  p.ol = 5; const w = 92 * s, h = 104 * s;
  p.poly([[cx - w / 2, cy - h / 2 + 14], [cx - w / 2 - 26 * s, cy - h / 2 + 48 * s], [cx - w / 2 + 4, cy - h / 2 + 62 * s],
    [cx - w / 2 + 4, cy + h / 2], [cx + w / 2 - 4, cy + h / 2], [cx + w / 2 - 4, cy - h / 2 + 62 * s],
    [cx + w / 2 + 26 * s, cy - h / 2 + 48 * s], [cx + w / 2, cy - h / 2 + 14], [cx + 20 * s, cy - h / 2], [cx - 20 * s, cy - h / 2]], col, 5);
};
const bag = (p: Pen) => { // tas selempang berangkat
  p.ol = 5; p.line([[238, 452], [392, 668]], "#8a5a34", 17);
  p.poly([[352, 648], [452, 648], [462, 742], [362, 742]], "#2f5f9a", 6);
  p.poly([[352, 648], [452, 648], [456, 690], [356, 690]], "#ffd84a", 5);
};
const smell = (p: Pen, x: number, y: number, t: number) => {
  for (let i = 0; i < 3; i++) {
    const pts: P2[] = [];
    for (let k = 0; k <= 8; k++) pts.push([x + i * 34 + Math.sin(t * 3 + k * 0.9 + i) * 9, y - k * 17]);
    p.stroke(pts, 8, "rgba(93,154,58,0.75)");
  }
};

export const stage = (id: number, t: number, cam: CamInfo): Stage => {
  const out: Stage = { places: [], fx: [] };
  LNAME = SHOTS[id - 1].light;
  findSun(cam, SUN);
  const f = Math.round(t * FPS);
  const nd = nodaAt(id, f);
  const bucket = Math.floor(f / 3); // kunci canvas overlay: aksi berubah tiap 3 frame
  const bima = (fo: FrontOpts, x: number, z: number, outfit: Outfit, overlay: (p: Pen) => void) => {
    out.places.push(person(cam, who(4, outfit, `bima${id}|${bucket}|${outfit.jacket}`), x, 0, z,
      { side: false, mirror: false },
      { blink: lidAt(t, 4, [340 / FPS, 620 / FPS, 898 / FPS, 1196 / FPS]), look: 0, ...fo }, {}, 1.0,
      (p) => { stain(outfit === BIMA ? nd.stain : 0)(p); overlay(p); }));
    blob(out, x, 0, z, 1.0);
  };
  const W = BIMA.jacket, U = UNDER.jacket;

  if (id === 1) {
    // hook: bangga kemeja bersih, mangkuk sambal penuh di tangan kiri foreground, sendok mengaduk;
    // lalu mangkuk turun ke pinggang, melangkah keluar (sepatu mengkilap), tas berangkat.
    const down = seg(f, ACT.bowlDown[0], ACT.bowlDown[1]);
    const x = lerp(0.45, 1.48, seg(f, 150, 208)), z = lerp(1.04, 0.62, seg(f, 192, 220));
    const wob = 0.05 * Math.sin(t * 2.4) + seg(f, 105, 140) * 0.07 * Math.sin(t * 13) + seg(f, 240, 280) * 0.09 * Math.sin(t * 15);
    const bc = l2([182, 520], [168, 600], down); bc[1] += 4 * Math.sin(t * 2.2);
    const spoonHand: P2 = f < 150 ? [356 + 16 * Math.cos(t * 3.1), 474 + 11 * Math.sin(t * 3.1)] : [442, 468 + 6 * Math.sin(t * 4)];
    const spoonHead: P2 = [bc[0] + 58 + 20 * Math.cos(t * 3.1), bc[1] - 18 + 8 * Math.sin(t * 3.1)];
    bima({ mode: f >= 150 && f < 208 ? "stroll" : "stand", phase: ((f - 150) / 34) % 1,
      expr: f < 96 ? "smile" : "grin", look: f < 140 ? -1 : 1, tilt: q(-1.5 + down * 1.5, 2) }, x, z, BIMA, (p) => {
      eraseForearms(p);
      arm(p, -1, [bc[0] + 6, bc[1] + 52], W);
      if (f >= 228) bag(p);
      arm(p, 1, spoonHand, W);
      bowl(p, bc[0], bc[1], lerp(99, 84, down), wob, f < 150 ? spoonHead : undefined, f < 150 ? spoonHand : undefined,
        seg(f, 100, 140) * 0.8 + seg(f, 245, 280));
      fingers(p, bc[0] - 34, bc[1] + 34);
      if (f >= 150) { sparkle(p, 238, 948, 26); sparkle(p, 368, 940, 20); } // sepatu mengkilap
      if (f >= 222) sparkle(p, 300, 500, 22, "#ffffff");                     // kemeja bersih berkilau
    });
  }
  if (id === 2) {
    const scoop = seg(f, ACT.scoop[0], ACT.scoop[1]);
    const spl = seg(f, ACT.splash[0], ACT.splash[1]);
    const kucek = f >= ACT.kucek[0];
    const bc: P2 = kucek ? [168, 620] : l2([186, 530], [170, 605], seg(f, ACT.react[0], ACT.react[1]));
    const spoonHead: P2 = spl > 0 ? l2([318, 362], [398, 452], spl)
      : l2([bc[0] + 56, bc[1] - 20], [318, 362], scoop);
    const spoonHand: P2 = spl > 0 ? l2([388, 420], [448, 428], spl)
      : l2([360, 476], [388, 420], scoop);
    bima({ mode: "stand", expr: f < 330 ? "lick" : f < 374 ? "shock" : kucek ? "pained" : "nervous",
      look: f < 340 ? -1 : 0, tilt: q(f < 340 ? 0 : f < 398 ? -3.5 : 2.5, 2), headTilt: q(kucek ? 5 : 0, 2) },
      0.35, 1.04, BIMA, (p) => {
      eraseForearms(p);
      if (kucek) {
        // dua tangan mengucek noda berlawanan arah; bercak basah melebar, tetes air beterbangan
        p.ell(300, 562, 62 + 26 * seg(f, 405, 470), 52 + 20 * seg(f, 405, 470), "rgba(127,212,232,0.35)", 0);
        const a1 = t * 9, a2 = t * 9 + Math.PI;
        arm(p, -1, [300 + 36 * Math.cos(a1), 560 + 28 * Math.sin(a1)], W);
        arm(p, 1, [300 + 36 * Math.cos(a2), 560 + 28 * Math.sin(a2)], W);
        for (let i = 0; i < 6; i++) p.ell(300 + Math.cos(t * 7 + i * 1.05) * 88, 560 + Math.sin(t * 7 + i * 1.05) * 62, 8, 11, "rgba(127,212,232,0.9)", 3);
      } else {
        arm(p, -1, [bc[0] + 6, bc[1] + 50], W);
        arm(p, 1, f >= ACT.react[0] ? [398, 516 + 8 * Math.sin(t * 6)] : spoonHand, W);
        bowl(p, bc[0], bc[1], 96, spl > 0 && f < 374 ? -0.16 * Math.sin(Math.min(1, spl) * Math.PI) : 0.04 * Math.sin(t * 2.4),
          f < ACT.react[0] ? spoonHead : undefined, f < ACT.react[0] ? spoonHand : undefined, 1);
        fingers(p, bc[0] - 34, bc[1] + 32);
        if (spl > 0 && f < 362) splash(p, [268, 516], [300, 558], spl);
        if (f >= ACT.react[0]) fingers(p, 398, 500); // tangan kaget melayang di atas noda
      }
    });
  }
  if (id === 3) {
    const pull = seg(f, 552, 592);
    bima({ mode: "stand", expr: f < 552 ? "pained" : "nervous", look: 1, tilt: q(-2 + pull * 2, 2) },
      -1.35, 1.35, BIMA, (p) => {
      eraseForearms(p);
      smell(p, 452, 540, t); smell(p, 505, 490, t + 2); // bau apek dari sisi lemari
      if (f < 552) {
        arm(p, -1, [296, 340], W);                                   // mencubit hidung
        arm(p, 1, [428, 502 + 24 * Math.sin(t * 8)], W);             // mengipas bau dari lemari
        fingers(p, 428, 476 + 24 * Math.sin(t * 8));
      } else {
        arm(p, -1, [204, 606], W);                                   // tangan di pinggang, menoleh ke lemari
        arm(p, 1, [458, 408], W);                                    // memegang hanger baju berbintik, terangkat
        p.stroke([[458, 408], [458, 438]], 8, INKC);
        p.stroke([[458, 438], [404, 472]], 7, INKC); p.stroke([[458, 438], [512, 472]], 7, INKC);
        miniShirt(p, 458, 546, 1.3, "#7fb2d9");
        for (let i = 0; i < 7; i++) p.dot(424 + (i % 3) * 34, 512 + Math.floor(i / 3) * 36, 7, "#3a3a44");
      }
    });
  }
  if (id === 4) {
    const hero = f < ACT.pourCup[0], pour1 = f >= ACT.pourCup[0] && f < ACT.pourBasin[0];
    const pour2 = f >= ACT.pourBasin[0] && f < ACT.soakHands[0];
    bima({ mode: "stand", expr: hero ? "relief" : "smile", look: hero ? 1 : -1, tilt: q(hero ? -1 : 2, 2) },
      0.5, 1.04, hero ? BIMA : UNDER, (p) => {
      eraseForearms(p);
      if (hero) {
        const bob = 5 * Math.sin(t * 2.6);
        arm(p, 1, [392, 506 + bob], W);                              // menggenggam kemasan
        arm(p, -1, [212, 522], W);                                   // jempol ke produk
        bottle(p, 452, 438 + bob, 1.0, 0.05 * Math.sin(t * 2.6));
        fingers(p, 392, 482 + bob);
        sparkle(p, 540, 300 + bob, 24); sparkle(p, 356, 318 + bob, 17, "#ffffff");
      } else if (pour1) {
        const u = seg(f, ACT.pourCup[0], ACT.pourCup[0] + 18);
        arm(p, 1, [458, 488], U);                                    // tangan menuang botol
        arm(p, -1, [255, 642], U);                                   // tangan memegang gelas takar
        bottle(p, 432, 402, 0.92, -0.88 * u, false);
        if (u > 0.55) stream(p, [326, 332], [302, 556]);
        cup(p, 300, 606, 0, seg(f, ACT.pourCup[0] + 14, ACT.pourCup[1]));
        fingers(p, 255, 618);
      } else if (pour2) {
        const u = seg(f, ACT.pourBasin[0], ACT.pourBasin[0] + 16);
        arm(p, -1, [262, 632], U);
        arm(p, 1, [398, 656 + 8 * Math.sin(t * 5)], U);
        cup(p, 308, 588, 0.92 * u, 1 - seg(f, ACT.pourBasin[0] + 10, ACT.pourBasin[1]));
        if (u > 0.5) stream(p, [372, 600], [330, 736], 15);
        fingers(p, 262, 608);
      } else {
        // tangan menekan kemeja di baskom bergelembung (baskom 3D di depan menutup ujung lengan)
        const bob = 10 * Math.sin(t * 5.2);
        arm(p, -1, [256, 700 + bob], U);
        arm(p, 1, [348, 700 - bob], U);
        for (let i = 0; i < 9; i++)
          p.ell(232 + i * 17, 716 + Math.sin(t * 6 + i * 1.7) * 9, 13 + (i % 3) * 4, 10 + (i % 3) * 3, "rgba(255,255,255,0.92)", 3);
      }
    });
  }
  if (id === 5) {
    const clean = f >= ACT.cleanWear[0];
    bima({ mode: "stand", expr: clean ? (f < 928 ? "grin" : "laugh") : "relief", look: 0,
      tilt: q(clean ? -2 : 1.5, 2) }, 0.45, 1.02, clean ? BIMA : UNDER, (p) => {
      eraseForearms(p);
      if (!clean) {
        const shake = f > 868 ? 7 * Math.sin(t * 16) : 0;
        arm(p, -1, [188, 388], U); arm(p, 1, [412, 388], U);         // dua tangan mengangkat bahu kemeja
        shirtHeld(p, 300 + shake, 492, 242, nd.stain, true);         // terangkat di atas meja, noda memudar bertahap
        fingers(p, 188, 364); fingers(p, 412, 364);
        if (f < 868) {                                               // gayung di tangan kanan, menuang dari samping
          const g = p.g; g.save(); g.translate(498, 322); g.rotate(0.95);
          p.ol = 6; p.ell(0, 0, 54, 42, "#2f8a8a", 6, 0, 180); p.ell(0, 0, 54, 18, "#7fd4e8", 5);
          p.stroke([[40, -6], [92, -30]], 13, INKC); g.restore();
          p.stroke([[412, 388], [462, 352]], 12, INKC);              // gagang gayung sampai ke tangan kanan
          stream(p, [458, 368], [368, 468], 15, "rgba(127,212,232,0.95)");
        }
        if (nd.stain < 0.22) { sparkle(p, 196, 520, 22); sparkle(p, 412, 560, 18, "#ffffff"); }
      } else {
        if (f >= 928) bag(p);
        arm(p, -1, [212, 634], W);                                   // tangan di pinggang bangga
        arm(p, 1, [446, 462 + 7 * Math.sin(t * 4.5)], W);            // jempol naik
        sparkle(p, 300, 512, 24, "#ffffff"); sparkle(p, 402, 430, 17);
      }
    });
  }
  if (id === 6) {
    const test = f >= ACT.testDab[0] && f < ACT.walkOut[0];
    const walk = f >= ACT.walkOut[0] && f < ACT.question[0];
    const ques = f >= ACT.question[0];
    const x = walk || ques ? lerp(0.5, 2.28, seg(f, ACT.walkOut[0], ACT.question[0])) : 0.5;
    const z = walk || ques ? lerp(1.02, 0.66, seg(f, 1160, ACT.question[0])) : 1.02;
    bima({ mode: walk ? "stroll" : "stand", phase: ((f - ACT.walkOut[0]) / 34) % 1,
      expr: test ? (f < 1092 ? "nervous" : "relief") : ques && f >= 1232 ? "laugh" : "grin",
      look: walk ? 1 : 0, tilt: q(ques ? 2 * Math.sin(t * 2.2) : 0, 2) }, x, z, BIMA, (p) => {
      if (walk) { bag(p); return; }                                  // lengan ayun alami saat jalan
      eraseForearms(p);
      if (ques) {
        const bob = 10 * Math.sin(t * 3.4);
        bag(p);
        arm(p, -1, [168, 478 + bob], W); arm(p, 1, [430, 478 - bob], W);
        miniShirt(p, 168, 372 + bob, 1.28);                          // tim ganti baju (kemeja bersih besar)
        bottle(p, 452, 366 - bob, 0.92, 0.06 * Math.sin(t * 3.4));   // tim bersihkan nodanya, label LOXUS terbaca
        fingers(p, 168, 452 + bob); fingers(p, 430, 452 - bob);
      } else if (test) {
        // tes sedikit di bagian dalam baju: hem dilipat, cotton bud menotol pelan
        bottle(p, 134, 592, 0.8, 0);
        p.ol = 6;
        p.poly([[222, 612], [378, 612], [392, 724], [208, 724]], "#fbf7ec", 6);       // hem kemeja
        p.poly([[222, 612], [378, 612], [362, 664], [238, 664]], "#e8dcc4", 5);       // bagian dalam
        const dab: P2 = [326 + 15 * Math.cos(t * 5.5), 636 + 10 * Math.sin(t * 5.5)];
        arm(p, -1, [232, 648], W);
        arm(p, 1, [398, 592], W);
        p.line([[398, 592], dab], "#ffffff", 9);
        p.ell(dab[0], dab[1], 13, 10, "#ffffff", 4);
        p.ell(300, 640, 17, 12, "rgba(20,160,170,0.35)", 0);         // titik tes kecil
        if (f >= 1092) sparkle(p, 398, 540, 24, "#7fe3d4");          // warna tetap aman
      } else {
        arm(p, -1, [206, 614], W); arm(p, 1, [404, 538], W);         // memegang lipatan baju, menunjuk hem
        miniShirt(p, 192, 656, 1.22);
        fingers(p, 404, 514);
      }
    });
  }
  return out;
};
export { FPS };
