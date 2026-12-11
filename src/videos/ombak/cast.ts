// Our cast as lit flat sprites in the 3D world (template cast machinery: canvas pool, yaw-only billboards
// shaded by cardShade(), contact blobs, NOINK layer). Roles for Ombak Bono: nelayan (fisherman), warga
// Teluk Meranti, ibu di dapur, peselancar. All bean-head cards drawn by toon.ts bodyFront/bodySide.
import * as THREE from "three";
import {
  Pen, bodyFront, bodySide, fxBurst, fxSplash, fxStars, fxRing, fxShadow, fxContact,
  Outfit, Expr, FrontOpts, SideOpts, SKINS,
} from "./toon";
import { FPS, D0, SHOTS, V3, smooth, clamp01, boatAt, surferAt, bonoAt } from "./story";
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


// ---------------- Ombak Bono cast ----------------
const SKIN_ID = ["#c99067", "#b57e56", "#d9a877", "#a06a42"];
const NELAYAN: Outfit = { jacket: "#e86a2c", pants: "#2f5f6a", boots: "#4a3426", hat: "cap", cap: "#c0353a", skin: SKIN_ID[0], moustache: "#2a201a" };
const SURFER: Outfit = { jacket: "#1f9aaa", pants: "#274156", boots: "#f4f1ea", hat: "hair", hair: "#241a12", skin: SKIN_ID[2] };
const IBU: Outfit = { jacket: "#c25a7a", pants: "#5a3b6a", boots: "#4a3426", hat: "hair", hair: "#241a12", dress: "#d94f70", skin: SKIN_ID[1] };
const ANAK: Outfit = { jacket: "#f2c230", pants: "#3b5b9a", boots: "#f4f1ea", hat: "cap", cap: "#2f8a4f", build: "kid", skin: SKIN_ID[2] };
const WARGA: Outfit[] = [
  { jacket: "#3f6fb5", pants: "#3b3f52", boots: "#4a3426", hat: "hair", hair: "#241a12", skin: SKIN_ID[0] },
  { jacket: "#d94f70", pants: "#5a3b6a", boots: "#4a3426", hat: "hair", hair: "#241a12", dress: "#e88bb0", skin: SKIN_ID[1] },
  { jacket: "#5d9a3a", pants: "#6a4a2c", boots: "#4a3426", hat: "cap", cap: "#274156", skin: SKIN_ID[3], moustache: "#2a201a" },
  { jacket: "#b5653f", pants: "#3b3f52", boots: "#4a3426", hat: "hair", hair: "#3a2618", skin: SKIN_ID[2] },
  { jacket: "#7b5ac9", pants: "#2f3a5a", boots: "#f4f1ea", hat: "cap", cap: "#f2c230", build: "kid", skin: SKIN_ID[1] },
  { jacket: "#2f8a8a", pants: "#4a3b2c", boots: "#4a3426", hat: "hair", hair: "#241a12", dress: "#3aa6a0", skin: SKIN_ID[0] },
];
const who = (i: number, o: Outfit, k: string): Who => ({ i, o, okey: k });

/** villagers on the dermaga + bank path; expr by beat */
const villagers = (cam: CamInfo, t: number, out: Stage, expr: (i: number) => Expr, cheer = false) => {
  const spots: [number, number, number][] = [
    [-9.6, D0 + 0.15, -5.5], [-8.6, D0 + 0.15, -3.2], [-10.2, D0 + 0.15, -0.8], [-8.8, D0 + 0.15, 1.4],
    [-11.8, D0, -7.5], [-12.4, D0, -2.5], [-11.6, D0, 2.8], [-13.2, D0, -10.5], [-9.2, D0 + 0.15, -8.2],
    [-12.8, D0, 6.5], [-10.6, D0 + 0.15, 4.2], [-14.0, D0, -5.0],
  ];
  spots.forEach(([x, y, z], i) => {
    const kid = WARGA[i % 6].build === "kid";
    const hop = cheer ? Math.max(0, Math.sin(t * 7 + i * 1.3)) * 0.16 : 0;
    const fo: FrontOpts = { mode: "stand", expr: expr(i), blink: lidAt(t, i + 40), look: 1,
      wave: cheer && i % 3 !== 2 ? q(Math.sin(t * 9 + i * 1.3), 30) : undefined };
    out.places.push(person(cam, who(i + 200, WARGA[i % 6], `w${i % 6}`), x, y + hop, z, { side: false, mirror: false }, fo, {}, kid ? 0.74 : 1));
    blob(out, x, y, z, kid ? 0.74 : 1, hop > 0 ? 0.6 : 1);
  });
};
/** startled birds bursting from the bakau when the rumble arrives */
const birds = (t: number, t0: number, out: Stage, cx = -13, cz = 6) => {
  const u = (t - t0) / 3.2;
  if (u < 0 || u > 1) return;
  for (let i = 0; i < 9; i++) {
    const a = hh(i, 21) * 1.6 - 0.8, sp = 6 + hh(i, 22) * 5;
    const x = cx + Math.sin(a) * sp * u * 2.2, y = 5 + u * (7 + hh(i, 23) * 5), z = cz + Math.cos(a) * sp * u * 1.4;
    const flap = Math.sin(t * 14 + i * 2.1) * 0.5;
    out.fx.push({ key: `bird${q(flap, 6)}`, cw: 160, ch: 90, x, y, z, w: 0.85, h: 0.48,
      draw: (p) => { const f = q(flap, 6); p.stroke([[8, 55 - f * 38], [52, 30], [80, 52], [108, 30], [152, 55 - f * 38]], 9, "#241726"); } });
  }
};
/** seven ghost silhouettes riding the golden crest (legend shot) */
const ghosts = (t: number, out: Stage) => {
  const w = bonoAt(3, t);
  for (let i = 0; i < 7; i++) {
    const x = -9 + i * 3, bob = 0.35 * Math.sin(t * 1.8 + i * 1.1);
    out.fx.push({ key: `ghost${i % 3}`, cw: 300, ch: 380, x, y: w.h + 1.15 + bob, z: w.z + 0.4, w: 2.5, h: 3.15, soft: true,
      draw: (p) => {
        const c = "rgba(46,32,74,0.62)";
        p.poly([[40, 360], [40, 150], [70, 60], [150, 18], [230, 60], [260, 150], [260, 360], [215, 315], [175, 360], [130, 315], [88, 360]], c, 0);
        p.ell(112, 150, 17, 24, "rgba(255,214,140,0.95)", 0); p.ell(188, 150, 17, 24, "rgba(255,214,140,0.95)", 0);
        p.ell(150, 225, 20, 30, "rgba(20,12,34,0.8)", 0);
      } });
  }
};
const splashAt = (t: number, t0: number, x: number, z: number, s: number, out: Stage) => {
  const u = (t - t0) / 1.1;
  if (u < 0 || u >= 1) return;
  out.fx.push({ key: `splash${q(u, 30)}`, cw: 800, ch: 800, draw: (p) => fxSplash(p, q(u, 30)), x, y: 2.4 * s, z, w: 6.5 * s, h: 6.5 * s });
  out.fx.push({ key: `ring${q(u, 30)}`, cw: 600, ch: 600, draw: (p) => fxRing(p, q(u, 30)), x, y: 0.04, z, w: 5 * s, h: 5 * s, flat: true });
};

/** everything with a face in shot `id` at time t */
export const stage = (id: number, t: number, cam: CamInfo): Stage => {
  const out: Stage = { places: [], fx: [] };
  LNAME = SHOTS[id - 1].light;
  findSun(cam, SUN);
  const L = LEAD;
  if (id === 1 || id === 3) {
    const b = boatAt(id, t);
    const expr: Expr = id === 1 ? (t < 2.2 ? "shock" : "nervous") : "nervous";
    out.places.push(person(cam, who(1, NELAYAN, "nel"), b.x, 0.64, b.z + 0.15, { side: false, mirror: false },
      { mode: "stand", expr, blink: lidAt(t, 1), look: 0, tilt: q(b.roll * 22, 30),
        wave: id === 1 ? q(0.7 + 0.25 * Math.sin(t * 7), 30) : undefined }, {}, 1.06));
    if (id === 3) ghosts(t, out);
  }
  if (id === 2) {
    villagers(cam, t, out, (i) => (t < 8.2 - L ? (i % 3 ? "neutral" : "smile") : i % 3 ? "nervous" : "shock"));
    birds(t, 8.4, out);
  }
  if (id === 6) {
    // hero fisherman on the dermaga: shock at the mystery beat, then watches the flip
    const expr: Expr = t < 32.7 - L ? "shock" : t < 34.6 ? "nervous" : "shock";
    out.places.push(person(cam, who(1, NELAYAN, "nel"), -9.4, D0 + 0.15, -3.4, { side: false, mirror: false },
      { mode: "stand", expr, blink: lidAt(t, 1), look: 1, wave: t > 34.6 && t < 35.6 ? q(Math.sin(t * 16), 30) : undefined }, {}));
    blob(out, -9.4, D0 + 0.15, -3.4);
    villagers(cam, t, out, (i) => (i % 3 ? "nervous" : "shock"));
    splashAt(t, 33.9, 1.5, -1.2, 1.15, out);
  }
  if (id === 7) {
    villagers(cam, t, out, (i) => (t < 42.05 - L ? (i % 3 ? "relief" : "smile") : i % 3 ? "nervous" : "shock"));
    birds(t, 43.6, out, -12, 10);
  }
  if (id === 8) {
    const pour = t > 49.1 && t < 54.5;
    // staging: table top spans x 198.5..201.6, z -0.75..0.95, y 1.0..1.12. Camera looks from
    // (+x,-z), so larger x reads screen-left. Ibu stands BESIDE the table end (x 202.45, card
    // spans 201.8..203.1, clear of the table edge) next to the funnel (x 201.0), full body
    // visible; anak stands in front (z -1.85, clear of the front edge), full body visible.
    // Neither card intersects the tabletop plane.
    out.places.push(person(cam, who(5, IBU, "ibu"), 202.45, 0, 0.1, { side: false, mirror: false },
      { mode: "stand", expr: t < 50.9 - L ? "smile" : t < 53.8 ? "nervous" : "shock", blink: lidAt(t, 5), look: 1,
        wave: pour ? q(0.55 + 0.1 * Math.sin(t * 3), 30) : undefined }, {}));
    blob(out, 202.45, 0, 0.1);
    out.places.push(person(cam, who(6, ANAK, "anak"), 200.5, 0, -1.95, { side: false, mirror: false },
      { mode: "stand", expr: t < 53.8 ? "grin" : "shock", blink: lidAt(t, 6), look: 1 }, {}, 0.78));
    blob(out, 200.5, 0, -1.95, 0.78);
    splashAt(t, 53.25, 201.0, 0.15, 0.32, out);
  }
  if (id === 10 || id === 11) {
    const s = surferAt(id, t);
    out.places.push(person(cam, who(9, SURFER, "surf"), s.x, s.y, s.z, { side: false, mirror: false },
      { mode: "stand", expr: id === 11 && t > 79.5 ? "laugh" : "grin", blink: lidAt(t, 9), look: 0,
        tilt: q(s.lean * 30, 30), wave: q(Math.sin(t * 2.2), 30) }, {}));
    if (id === 11) villagers(cam, t, out, () => "laugh", t > 79.4);
    // spray off the board
    const u = (t * 1.6) % 1;
    out.fx.push({ key: `spray${q(u, 24)}`, cw: 800, ch: 800, draw: (p) => fxSplash(p, q(u, 24) * 0.7), x: s.x, y: s.y + 0.4, z: s.z + 1.2, w: 3.2, h: 3.2 });
  }
  if (id === 12) {
    villagers(cam, t, out, (i) => (i % 3 ? "smile" : "relief"));
    const u = (t - 84.5) / 1.4;
    if (u > 0 && u < 1) out.fx.push({ key: `burst${q(u, 30)}`, cw: 500, ch: 500, draw: (p) => fxBurst(p, q(u, 30)), x: -9.5, y: D0 + 3.1, z: -3, w: 1.1, h: 1.1 });
  }
  if (id === 9) villagers(cam, t, out, (i) => (i % 3 ? "nervous" : "shock"));
  return out;
};
export { FPS };
