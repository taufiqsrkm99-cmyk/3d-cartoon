// Our cast as lit flat sprites in the 3D world (template cast machinery: canvas pool, yaw-only billboards
// shaded by cardShade(), contact blobs, NOINK layer). Roles for Ombak Bono: nelayan (fisherman), warga
// Teluk Meranti, ibu di dapur, peselancar. All bean-head cards drawn by toon.ts bodyFront/bodySide.
import * as THREE from "three";
import {
  Pen, bodyFront, bodySide, fxBurst, fxSplash, fxStars, fxRing, fxShadow, fxContact,
  Outfit, Expr, FrontOpts, SideOpts, SKINS,
} from "./toon";
import { FPS, D0, SHOTS, V3, smooth, clamp01, oyenAt, blackAt } from "./story";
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
const person = (cam: CamInfo, who: Who, x: number, y: number, z: number, view: { side: boolean; mirror: boolean }, fo: FrontOpts, so: SideOpts, scale = 1): Place & { tierKey: string } => {
  const d = cam.pos.distanceTo(tmp.set(x, y + 1.2, z)) / scale;
  const [w, h, k] = tier(d);
  const mirror = view.side && view.mirror, light = light2D(cam, mirror), seed = seedOf(who.i);
  const f2: FrontOpts = { ...fo, light, seed }, s2: SideOpts = { ...so, light, seed };
  const key = view.side ? `S|${who.okey}|${fkey(s2)}` : `F|${who.okey}|${fkey(f2)}`;
  return {
    key, x, y, z, scale, mirror, tierKey: `${w}`,
    draw: (p) => (view.side ? bodySide(p, who.o, s2) : bodyFront(p, who.o, f2)),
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



// ---------------- Kucing Oren cast ----------------
const SKIN_ID = ["#c99067", "#b57e56", "#d9a877", "#a06a42"];
const BU_SARI: Outfit = { jacket: "#c25a7a", pants: "#5a3b6a", boots: "#4a3426", hat: "hair", hair: "#241a12", dress: "#d94f70", skin: SKIN_ID[1] };
const WARGA: Outfit[] = [
  { jacket: "#3f6fb5", pants: "#3b3f52", boots: "#4a3426", hat: "hair", hair: "#241a12", skin: SKIN_ID[0] },
  { jacket: "#d94f70", pants: "#5a3b6a", boots: "#4a3426", hat: "hair", hair: "#241a12", dress: "#e88bb0", skin: SKIN_ID[1] },
  { jacket: "#5d9a3a", pants: "#6a4a2c", boots: "#4a3426", hat: "cap", cap: "#274156", skin: SKIN_ID[3], moustache: "#2a201a" },
  { jacket: "#b5653f", pants: "#3b3f52", boots: "#4a3426", hat: "hair", hair: "#3a2618", skin: SKIN_ID[2] },
  { jacket: "#7b5ac9", pants: "#2f3a5a", boots: "#f4f1ea", hat: "cap", cap: "#f2c230", build: "kid", skin: SKIN_ID[1] },
  { jacket: "#2f8a8a", pants: "#4a3b2c", boots: "#4a3426", hat: "hair", hair: "#241a12", dress: "#3aa6a0", skin: SKIN_ID[0] },
];
const who = (i: number, o: Outfit, k: string): Who => ({ i, o, okey: k });

// ---- cat card (600x600 design, bean head, sitting front) ----
export type CatOpts = { fur: string; belly: string; stripe: string; expr: "polos" | "kaget" | "tidur" | "sombong" | "sedih"; vest?: boolean; fish?: boolean; blink?: number; tail?: number };
export const drawCat = (p: Pen, o: CatOpts) => {
  p.ol = 13;
  const tail = o.tail ?? 0;
  // tail curling up the right side
  p.line([[430, 520], [520, 470 + tail * 30], [545, 350 + tail * 40], [505, 265 + tail * 30]], o.fur, 46);
  p.line([[512, 320 + tail * 36], [505, 272 + tail * 30]], o.stripe, 20, false);
  // body: sitting pear
  p.ell(300, 440, 165, 150, o.fur);
  p.ell(300, 475, 92, 105, o.belly, 0);
  // stripes on body sides
  for (const sx of [168, 432]) for (let i = 0; i < 3; i++)
    p.stroke([[sx, 395 + i * 52], [sx + (sx < 300 ? 42 : -42), 408 + i * 52]], 15, o.stripe);
  // front legs + paws
  p.line([[248, 500], [248, 572]], o.fur, 52); p.line([[352, 500], [352, 572]], o.fur, 52);
  p.ell(248, 578, 42, 20, o.belly); p.ell(352, 578, 42, 20, o.belly);
  if (o.vest) { // rompi petugas parkir: hi-vis vest with silver stripes
    p.poly([[205, 355], [395, 355], [425, 545], [175, 545]], "#ff7a1a");
    p.poly([[188, 448], [412, 448], [418, 492], [182, 492]], "#e8edf2", 0);
    p.poly([[292, 355], [308, 355], [312, 545], [288, 545]], "#241726", 0);
    p.ell(300, 405, 30, 30, "#ffd84a");
  }
  // ears
  p.poly([[168, 185], [185, 55], [268, 128]], o.fur);
  p.poly([[432, 185], [415, 55], [332, 128]], o.fur);
  p.poly([[192, 158], [200, 92], [244, 130]], "#ffb3a0", 0);
  p.poly([[408, 158], [400, 92], [356, 130]], "#ffb3a0", 0);
  // bean head
  p.ell(300, 235, 168, 148, o.fur);
  p.ell(300, 300, 96, 66, o.belly, 0);
  // forehead stripes
  for (const dx of [-52, 0, 52]) p.stroke([[300 + dx, 102], [300 + dx * 0.8, 148]], 16, o.stripe);
  // eyes
  const blink = o.blink ?? 0;
  if (o.expr === "tidur" || blink > 0.5) {
    p.arc(232, 238, 30, 16, 15, 165, 11); p.arc(368, 238, 30, 16, 15, 165, 11);
  } else if (o.expr === "kaget") {
    p.ell(232, 238, 30, 36, "#ffffff"); p.ell(368, 238, 30, 36, "#ffffff");
    p.dot(232, 244, 13); p.dot(368, 244, 13);
  } else {
    p.ell(232, 238, 27, 33, "#ffffff"); p.ell(368, 238, 27, 33, "#ffffff");
    p.dot(238, 242, 12); p.dot(374, 242, 12);
    if (o.expr === "sombong") { p.stroke([[198, 214], [266, 206]], 13); p.stroke([[334, 206], [402, 214]], 13); }
    if (o.expr === "sedih") { p.stroke([[202, 202], [264, 222]], 12); p.stroke([[398, 202], [336, 222]], 12); }
  }
  // nose + mouth
  p.poly([[284, 292], [316, 292], [300, 310]], "#e2607a", 8);
  if (o.expr === "kaget") p.ell(300, 338, 17, 22, "#7a2e3a");
  else if (o.expr === "sedih") p.arc(300, 352, 26, 14, 200, 340, 10);
  else { p.arc(282, 314, 19, 13, 10, 150, 9); p.arc(318, 314, 19, 13, 30, 170, 9); }
  // cheek blush (reads warm/expressive at thumbnail size)
  p.ell(178, 308, 34, 19, "rgba(255,120,110,0.55)", 0);
  p.ell(422, 308, 34, 19, "rgba(255,120,110,0.55)", 0);
  // expression accents
  if (o.expr === "kaget") { // sweat drops flying off
    for (const [dx, dy, r] of [[-196, -96, 17], [196, -96, 17], [-168, -150, 12], [168, -150, 12]] as const)
      p.ell(300 + dx, 235 + dy, r * 0.72, r, "#7fd4f2", 7);
  }
  if (o.expr === "sombong") p.poly([[322, 330], [340, 330], [331, 356]], "#ffffff", 6); // smug fang
  if (o.expr === "sedih") p.ell(408, 300, 11, 17, "#7fd4f2", 6); // tear
  if (o.expr === "tidur") { // Zzz
    p.g.fillStyle = "#3b4a8a"; p.g.font = "900 64px 'Baloo 2', sans-serif"; p.g.textAlign = "center";
    p.g.fillText("z", 478, 150); p.g.font = "900 88px 'Baloo 2', sans-serif"; p.g.fillText("Z", 528, 92);
  }
  // whiskers
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++)
    p.stroke([[300 + s * 88, 296 + i * 17], [300 + s * 178, 282 + i * 24]], 7, "#241726");
  if (o.fish) { // ikan asin in mouth-side paw
    p.poly([[408, 520], [492, 478], [492, 548]], "#b9c8d4");
    p.ell(448, 514, 52, 30, "#d7e4ec");
    p.dot(425, 505, 7);
  }
};
const OYEN: Omit<CatOpts, "expr"> = { fur: "#f28c28", belly: "#ffe3c2", stripe: "#c95f10" };
const HITAM: Omit<CatOpts, "expr"> = { fur: "#33313e", belly: "#55525f", stripe: "#1d1b26" };
const cat = (out: Stage, o: CatOpts, x: number, y: number, z: number, w = 1.05) => {
  const key = `cat|${o.fur}|${o.expr}|${o.vest ? 1 : 0}|${o.fish ? 1 : 0}|${q(o.blink ?? 0, 4)}|${q(o.tail ?? 0, 8)}`;
  out.fx.push({ key, cw: 600, ch: 600, draw: (p) => drawCat(p, o), x, y: y + w / 2, z, w, h: w });
  blob(out, x, y, z, w * 0.95, 0.9);
};
const oyen = (out: Stage, id: number, t: number, expr: CatOpts["expr"], vest = false, w = 1.05) => {
  const o = oyenAt(id, t);
  cat(out, { ...OYEN, expr, vest, blink: lidAt(t, 3), tail: q(Math.sin(t * 2.4), 8) }, o.x, o.y, o.z, w);
};
const warga = (cam: CamInfo, t: number, out: Stage, spots: [number, number][], expr: (i: number) => Expr, point = false) => {
  spots.forEach(([x, z], i) => {
    const kid = WARGA[i % 6].build === "kid";
    const fo: FrontOpts = { mode: "stand", expr: expr(i), blink: lidAt(t, i + 40), look: 0,
      wave: point ? q(0.85 + 0.12 * Math.sin(t * 6 + i), 30) : undefined };
    out.places.push(person(cam, who(i + 200, WARGA[i % 6], `w${i % 6}`), x, 0, z, { side: false, mirror: false }, fo, {}, kid ? 0.74 : 1));
    blob(out, x, 0, z, kid ? 0.74 : 1);
  });
};
const burst = (out: Stage, t: number, t0: number, x: number, y: number, z: number, s = 1) => {
  const u = (t - t0) / 1.2;
  if (u > 0 && u < 1) out.fx.push({ key: `burst${q(u, 30)}`, cw: 500, ch: 500, draw: (p) => fxBurst(p, q(u, 30)), x, y, z, w: 1.15 * s, h: 1.15 * s });
};
const stars = (out: Stage, t: number, x: number, y: number, z: number) => {
  const u = (t * 0.9) % 1;
  out.fx.push({ key: `stars${q(u, 24)}`, cw: 500, ch: 500, draw: (p) => fxStars(p, q(u, 24)), x, y, z, w: 1.5, h: 1.5 });
};

export const stage = (id: number, t: number, cam: CamInfo): Stage => {
  const out: Stage = { places: [], fx: [] };
  LNAME = SHOTS[id - 1].light;
  findSun(cam, SUN);
  const L = LEAD;
  if (id === 1) {
    out.places.push(person(cam, who(5, BU_SARI, "sari"), -0.9, 0, -0.55, { side: false, mirror: false },
      { mode: "stand", expr: t < 3.29 - L ? "nervous" : "shock", blink: lidAt(t, 5), look: 1,
        wave: t > 3.29 ? q(0.85 + 0.12 * Math.sin(t * 7), 30) : undefined }, {}));
    blob(out, -0.9, 0, -0.55);
    oyen(out, id, t, t < 3.29 ? "polos" : "kaget", false, 1.0);
    warga(cam, t, out, [[-3.4, 0.6], [3.9, 0.4]], (i) => (t < 3.29 ? "neutral" : i ? "shock" : "nervous"), t > 3.29);
  }
  if (id === 2) {
    oyen(out, id, t, t < 6.7 ? "polos" : "kaget");
    burst(out, t, 6.7, -3.3, 0.85, 1.7);
    warga(cam, t, out, [[-5.2, 0.2], [0.8, -0.6]], () => (t < 6.7 ? "neutral" : "shock"), t > 6.91);
    const b = blackAt(id, t); cat(out, { ...HITAM, expr: "polos" }, b.x, b.y, b.z, 0.9);
  }
  if (id === 3) {
    oyen(out, id, t, t < 16.4 ? "sombong" : t < 19.7 ? "tidur" : "polos", false, 1.0);
    if (t >= 16.4 && t < 19.7) stars(out, t, 2.9, 2.6, -0.5);
    warga(cam, t, out, [[-4.6, 0.8], [0.6, 2.6], [7.6, 0.6]], (i) => (i % 2 ? "nervous" : "neutral"));
  }
  if (id === 4 || id === 5) {
    oyen(out, id, t, id === 4 ? "kaget" : "polos", false, 1.15);
    if (id === 5) { // mother cat silhouette beside smaller X handled in world; kitten oren
      cat(out, { ...OYEN, expr: "polos" }, 199.0, 0, 1.1, 0.72);
    }
  }
  if (id === 6) {
    // ten cats: 8 orange (jantan) + 2 non-orange, Oyen first
    const cols: [Omit<CatOpts, "expr">, number][] = [
      [OYEN, 1.05], [OYEN, 0.95], [OYEN, 1.0], [{ fur: "#8a8f98", belly: "#e8eaee", stripe: "#5d6169" }, 0.92],
      [OYEN, 0.98], [OYEN, 1.02], [OYEN, 0.94], [{ fur: "#f2ede4", belly: "#ffffff", stripe: "#cfc4ae" }, 0.9],
      [OYEN, 0.99], [OYEN, 1.0],
    ];
    cols.forEach(([c, w], i) => {
      const row = i < 5 ? 0 : 1, col = i % 5;
      const x = -1.9 + col * 0.95 + row * 0.45, hop = Math.max(0, Math.sin(t * 3.2 + i * 1.1)) * 0.05;
      const z = 1.55 - row * 0.85;
      cat(out, { ...c, expr: i === 0 ? "sombong" : "polos", blink: lidAt(t, i + 10), tail: q(Math.sin(t * 2 + i), 8) }, x, hop, z, w);
      // gender badge above each cat: blue ♂ for the 8 orange males, pink ♀ for the 2 others
      const male = c.fur === OYEN.fur;
      out.fx.push({ key: `badge|${male ? "m" : "f"}`, cw: 200, ch: 200,
        draw: (p) => { p.ell(100, 100, 78, 78, male ? "#2f7fd0" : "#e2609a"); p.g.fillStyle = "#ffffff";
          p.g.font = "900 104px 'Baloo 2', sans-serif"; p.g.textAlign = "center"; p.g.textBaseline = "middle";
          p.g.fillText(male ? "♂" : "♀", 100, 108); },
        x, y: hop + w + 0.2, z, w: 0.27, h: 0.27 });
    });
  }
  if (id === 7) {
    oyen(out, id, t, "sombong", false, 1.0);
    warga(cam, t, out, [[-5.5, -0.4], [1.5, -0.8], [6.5, 0.2]], () => "neutral");
  }
  if (id === 8) {
    oyen(out, id, t, t < 59.69 ? "sombong" : "polos", t >= 59.69, 1.35);
    if (t >= 59.69) burst(out, t, 59.75, 0.4, 1.7, 1.8, 1.3);
  }
  if (id === 9) {
    oyen(out, id, t, t < 63.55 ? "polos" : "kaget");
    burst(out, t, 63.55, -3.3, 0.85, 1.7);
    warga(cam, t, out, [[-5.4, 0.0], [0.2, -0.8], [2.6, 0.4]], () => "shock", t > 63.55);
  }
  if (id === 10) {
    oyen(out, id, t, "sedih", false, 1.1);
    const b = blackAt(id, t);
    cat(out, { ...HITAM, expr: "sombong", fish: true, tail: q(Math.sin(t * 3), 8) }, b.x, b.y, b.z, 0.95);
    warga(cam, t, out, [[-2.6, 0.2], [3.2, -0.9]], (i) => (i ? "nervous" : "shock"), true);
  }
  if (id === 11) {
    oyen(out, id, t, "polos", false, 1.15);
    warga(cam, t, out, [[-2.8, 0.0], [3.0, -0.6]], (i) => (i ? "relief" : "smile"));
  }
  if (id === 12) {
    oyen(out, id, t, t < 85.17 ? "polos" : "sombong", false, 1.45);
    burst(out, t, 85.2, 0.2, 1.9, 2.0, 1.4);
  }
  return out;
};
export { FPS };
