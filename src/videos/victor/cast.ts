// Victor Lustig cast: bean-head cards (toon.ts verbatim) in period suits/hats,
// expressive poses per shot, held props drawn into the same card so hands never float.
import * as THREE from "three";
import {
  Pen, bodyFront, bodySide, fxBurst, fxPuff, fxStars, fxShadow, fxContact,
  Outfit, Expr, FrontOpts, SideOpts, SKINS,
} from "./toon";
import { FPS, SHOTS, smooth, clamp01, trainAt } from "./story";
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
const person = (cam: CamInfo, who: Who, x: number, y: number, z: number, view: { side: boolean; mirror: boolean }, fo: FrontOpts, so: SideOpts, scale = 1, extra?: (p: Pen) => void, extraKey = ""): Place & { tierKey: string } => {
  const d = cam.pos.distanceTo(tmp.set(x, y + 1.2, z)) / scale;
  const [w, h, k] = tier(d);
  const mirror = view.side && view.mirror, light = light2D(cam, mirror), seed = seedOf(who.i);
  const f2: FrontOpts = { ...fo, light, seed }, s2: SideOpts = { ...so, light, seed };
  const key = (view.side ? `S|${who.okey}|${fkey(s2)}` : `F|${who.okey}|${fkey(f2)}`) + extraKey;
  return {
    key, x, y, z, scale, mirror, tierKey: `${w}`,
    draw: (p) => { if (view.side) bodySide(p, who.o, s2); else bodyFront(p, who.o, f2); if (extra) extra(p); },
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


// ---------------- Victor Lustig cast ----------------
const VICTOR: Outfit = { jacket: "#26222f", pants: "#332e40", boots: "#17131c", hat: "tophat", buttons: "#e8c45a", moustache: "#2a1c12", skin: "#f5c9a0" };
const ANDRE: Outfit = { jacket: "#6a4a2c", pants: "#4a3b2c", boots: "#33241a", hat: "cap", cap: "#3a2e22", build: "stout", buttons: "#c9a86a", moustache: "#4a3421", skin: "#ecd0b6" };
const ISTRI: Outfit = { jacket: "#5e2c48", pants: "#5a3b6a", boots: "#33241a", hat: "bonnet", dress: "#8a3a63", skin: "#ffe2c2" };
const POLISI: Outfit = { jacket: "#24365e", pants: "#1d2a48", boots: "#17131c", hat: "shako", buttons: "#d9dde0", moustache: "#2a201a", skin: "#f5c9a0" };
const PEDAGANG: Outfit[] = [
  { jacket: "#2f6a6a", pants: "#3b3f52", boots: "#33241a", hat: "cap", cap: "#274156", build: "stout", moustache: "#2a201a", skin: "#ecd0b6" },
  { jacket: "#8a4a2c", pants: "#4a3b2c", boots: "#33241a", hat: "hair", hair: "#3a2618", skin: "#f5c9a0" },
  { jacket: "#4a5e2c", pants: "#3b3f52", boots: "#33241a", hat: "tophat", buttons: "#c9a86a", moustache: "#241a12", skin: "#ffe2c2" },
  { jacket: "#5e3a6a", pants: "#2f3a5a", boots: "#33241a", hat: "cap", cap: "#4a2c3a", build: "stout", skin: "#c99067" },
];
const WARGA: Outfit[] = [
  { jacket: "#3f6fb5", pants: "#3b3f52", boots: "#33241a", hat: "cap", cap: "#274156", skin: "#f5c9a0" },
  { jacket: "#a03a4a", pants: "#5a3b6a", boots: "#33241a", hat: "bonnet", dress: "#c25a7a", skin: "#ffe2c2" },
  { jacket: "#5d7a3a", pants: "#4a3b2c", boots: "#33241a", hat: "hair", hair: "#241a12", moustache: "#2a201a", skin: "#ecd0b6" },
  { jacket: "#7b5ac9", pants: "#2f3a5a", boots: "#33241a", hat: "bonnet", dress: "#9a7ad0", skin: "#f5c9a0" },
  { jacket: "#b5653f", pants: "#3b3f52", boots: "#33241a", hat: "cap", cap: "#5a3a1a", build: "stout", skin: "#c99067" },
];
const who = (i: number, o: Outfit, k: string): Who => ({ i, o, okey: k });
const W_VICTOR = who(11, VICTOR, "victor"), W_ANDRE = who(23, ANDRE, "andre"), W_ISTRI = who(37, ISTRI, "istri"), W_POLISI = who(41, POLISI, "polisi");

// held props, drawn in the 600x1000 design space over the body; hang hands ~(192,651)/(408,651), wave hand ~(443,314)
const propKoran = (p: Pen) => {
  p.poly([[164, 498], [440, 474], [452, 676], [176, 700]], "#f7efdc", 10);
  p.poly([[300, 486], [440, 474], [452, 676], [306, 688]], "#efe3c8", 0);
  p.g.fillStyle = "#241726"; p.g.font = "900 54px 'Baloo 2', sans-serif"; p.g.textAlign = "center";
  p.g.fillText("PARIS", 308, 548);
  for (let i = 0; i < 4; i++) { p.stroke([[196, 580 + i * 26], [282, 574 + i * 26]], 7, "#8a7a5e"); p.stroke([[336, 570 + i * 26], [424, 564 + i * 26]], 7, "#8a7a5e"); }
  p.stroke([[308, 560], [272, 668]], 8, "#5a4632"); p.stroke([[308, 560], [344, 668]], 8, "#5a4632"); p.stroke([[284, 626], [332, 626]], 7, "#5a4632");
  p.dot(186, 646, 14); p.dot(430, 636, 14);
};
const propKoper = (p: Pen) => {
  for (let i = 0; i < 3; i++) p.poly([[392 + i * 34, 668], [424 + i * 34, 660], [430 + i * 34, 696], [398 + i * 34, 704]], "#7ab648", 6);
  p.poly([[348, 692], [528, 692], [528, 826], [348, 826]], "#7a4b2a", 11);
  p.poly([[348, 692], [528, 692], [528, 742], [348, 742]], "#8a5a34", 0);
  for (const sx of [392, 470]) p.poly([[sx, 692], [sx + 22, 692], [sx + 22, 826], [sx, 826]], "#4a2e1a", 0);
  p.ell(438, 758, 24, 18, "#e8c45a", 7);
  p.stroke([[398, 692], [398, 656], [478, 656], [478, 692]], 13, "#4a2e1a");
  p.dot(438, 652, 15);
};
const propKoperKiri = (p: Pen) => { // suitcase in the left hang hand, mirrored geometry
  for (let i = 0; i < 3; i++) p.poly([[176 - i * 34, 668], [144 - i * 34, 660], [138 - i * 34, 696], [170 - i * 34, 704]], "#7ab648", 6);
  p.poly([[72, 692], [252, 692], [252, 826], [72, 826]], "#7a4b2a", 11);
  p.poly([[72, 692], [252, 692], [252, 742], [72, 742]], "#8a5a34", 0);
  for (const sx of [106, 184]) p.poly([[sx, 692], [sx + 22, 692], [sx + 22, 826], [sx, 826]], "#4a2e1a", 0);
  p.ell(162, 758, 24, 18, "#e8c45a", 7);
  p.stroke([[122, 692], [122, 656], [202, 656], [202, 692]], 13, "#4a2e1a");
  p.dot(162, 652, 15);
};

const propKoperTerbukaKiri = (p: Pen) => { // open suitcase full of money, left hand (hook)
  p.poly([[78, 700], [86, 540], [238, 528], [252, 700]], "#8a5a34", 11); // open lid
  p.poly([[98, 688], [104, 562], [222, 552], [232, 688]], "#a06a3c", 0);
  for (let r = 0; r < 3; r++) for (let i = 0; i < 3; i++)
    p.poly([[92 + i * 52, 668 - r * 34], [140 + i * 52, 660 - r * 34], [144 + i * 52, 690 - r * 34], [96 + i * 52, 698 - r * 34]], r % 2 ? "#8ac45a" : "#6aa83e", 6);
  p.g.fillStyle = "#2e5a1e"; p.g.font = "900 44px 'Baloo 2', sans-serif"; p.g.textAlign = "center";
  p.g.fillText("$", 118, 648); p.g.fillText("$", 170, 640); p.g.fillText("$", 222, 648);
  p.poly([[66, 700], [258, 700], [258, 838], [66, 838]], "#7a4b2a", 11);
  p.poly([[66, 700], [258, 700], [258, 748], [66, 748]], "#8a5a34", 0);
  for (const sx of [100, 196]) p.poly([[sx, 700], [sx + 22, 700], [sx + 22, 838], [sx, 838]], "#4a2e1a", 0);
  p.ell(162, 772, 24, 18, "#e8c45a", 7);
  p.stroke([[122, 700], [122, 664], [202, 664], [202, 700]], 13, "#4a2e1a");
  p.dot(162, 660, 15);
};
const propSurat = (p: Pen) => { // held below the chin so the face stays visible (rater fix)
  p.poly([[206, 562], [402, 546], [414, 724], [218, 740]], "#fff8ea", 10);
  p.ell(310, 612, 34, 34, "#c23b2e", 7);
  p.g.fillStyle = "#fff8ea"; p.g.font = "900 40px 'Baloo 2', sans-serif"; p.g.textAlign = "center"; p.g.fillText("V", 310, 626);
  for (let i = 0; i < 3; i++) p.stroke([[240, 666 + i * 24], [382, 658 + i * 24]], 7, "#8a7a5e");
  p.dot(222, 726, 14); p.dot(400, 714, 14);
};
const propUangWave = (p: Pen) => { // fan of bills in the raised (wave) hand
  for (let i = -2; i <= 2; i++) {
    const a = i * 0.34, cx = 443 + Math.sin(a) * 74, cy = 314 - Math.cos(a) * 74;
    p.poly([[443, 314], [cx - 30, cy - 16], [cx + 30, cy - 16]], i % 2 ? "#8ac45a" : "#6aa83e", 6);
  }
  p.dot(443, 314, 15);
};
const propTongkat = (p: Pen) => { p.stroke([[192, 640], [176, 962]], 13, "#4a2e1a"); p.ell(194, 632, 17, 17, "#e8c45a", 6); p.dot(192, 648, 14); };
const PROPS: Record<string, (p: Pen) => void> = { koran: propKoran, koper: propKoper, koperKiri: propKoperKiri, koperTerbuka: propKoperTerbukaKiri, surat: propSurat, uang: propUangWave, tongkat: propTongkat };

type Opts = { expr?: Expr; wave?: number; tilt?: number; headTilt?: number; look?: number; facing?: -1 | 0 | 1; mode?: FrontOpts["mode"]; prop?: string; scale?: number; y?: number; noBlob?: boolean };
const put = (cam: CamInfo, t: number, out: Stage, w: Who, x: number, z: number, o: Opts = {}) => {
  const fo: FrontOpts = { mode: o.mode ?? "stand", expr: o.expr ?? "neutral", blink: lidAt(t, w.i), look: o.look ?? 0,
    wave: o.wave, tilt: o.tilt ?? 0, headTilt: o.headTilt ?? 0, facing: o.facing ?? 0 };
  out.places.push(person(cam, w, x, o.y ?? 0, z, { side: false, mirror: false }, fo, {}, o.scale ?? 1,
    o.prop ? PROPS[o.prop] : undefined, o.prop ? "|" + o.prop : ""));
  if (!o.noBlob && (o.y ?? 0) < 0.05) blob(out, x, 0, z, o.scale ?? 1);
};
const putSide = (cam: CamInfo, t: number, out: Stage, w: Who, x: number, z: number, dir: 1 | -1, o: Opts & { phase?: number; stride?: number } = {}) => {
  const so: SideOpts = { mode: "march", expr: o.expr ?? "neutral", blink: lidAt(t, w.i), phase: o.phase ?? (t * 1.9) % 1, stride: o.stride ?? 1 };
  out.places.push(person(cam, w, x, o.y ?? 0, z, { side: true, mirror: dir < 0 }, {}, so, o.scale ?? 1));
  if (!o.noBlob) blob(out, x, 0, z, o.scale ?? 1);
};
const burst = (out: Stage, t: number, t0: number, x: number, y: number, z: number, s = 1) => {
  const u = (t - t0) / 1.1;
  if (u > 0 && u < 1) out.fx.push({ key: `burst${q(u, 20)}`, cw: 500, ch: 500, draw: (p) => fxBurst(p, q(u, 20)), x, y, z, w: 1.2 * s, h: 1.2 * s });
};
const stars = (out: Stage, t: number, x: number, y: number, z: number, s = 1) => {
  const u = (t * 0.85) % 1;
  out.fx.push({ key: `stars${q(u, 12)}`, cw: 500, ch: 500, draw: (p) => fxStars(p, q(u, 12)), x, y, z, w: 1.35 * s, h: 1.35 * s });
};
const glyph = (out: Stage, ch: string, col: string, x: number, y: number, z: number, s = 0.42) => {
  out.fx.push({ key: `glyph|${ch}|${col}`, cw: 240, ch: 240, draw: (p) => {
    p.g.font = "900 190px 'Baloo 2', sans-serif"; p.g.textAlign = "center"; p.g.textBaseline = "middle";
    p.g.lineWidth = 26; p.g.strokeStyle = "#241726"; p.g.strokeText(ch, 120, 128);
    p.g.fillStyle = col; p.g.fillText(ch, 120, 128);
  }, x, y, z, w: s, h: s });
};
const sweat = (out: Stage, t: number, x: number, y: number, z: number) => {
  const u = q((t * 1.4) % 1, 20);
  out.fx.push({ key: `sweat${u}`, cw: 400, ch: 300, draw: (p) => {
    for (const [dx, dy, r] of [[-140, -60, 26], [140, -60, 26], [-105, -120, 18], [105, -120, 18]] as const)
      p.ell(200 + dx * (0.8 + u * 0.35), 170 + dy - u * 36, r * 0.72, r, "#7fd4f2", 7);
  }, x, y, z, w: 1.15, h: 0.86 });
};
const bills = (out: Stage, t: number, x: number, y: number, z: number) => { // falling counterfeit bills
  const u = q((t * 0.55) % 1, 24);
  out.fx.push({ key: `bills${u}`, cw: 600, ch: 600, draw: (p) => {
    for (let i = 0; i < 9; i++) {
      const bx = 70 + ((i * 173) % 460), by = ((i * 211 + u * 620) % 620) - 40, a = Math.sin(i * 2.3 + u * 9) * 0.5;
      p.rot = [a, bx, by];
      p.poly([[bx - 52, by - 24], [bx + 52, by - 24], [bx + 52, by + 24], [bx - 52, by + 24]], i % 2 ? "#8ac45a" : "#a8d47a", 6);
      p.ell(bx, by, 17, 17, "#e8f2d0", 4);
      p.rot = null;
    }
  }, x, y, z, w: 2.3, h: 2.3 });
};

export const stage = (id: number, t: number, cam: CamInfo): Stage => {
  const out: Stage = { places: [], fx: [] };
  LNAME = SHOTS[id - 1].light;
  findSun(cam, SUN);
  const wave = (s = 0.88) => q(s + 0.1 * Math.sin(t * 6.2), 12);
  if (id === 1) { // hook: Victor dekat kamera, koper uang terbuka, Eiffel besar memenuhi latar
    put(cam, t, out, W_VICTOR, -0.8, -6.7, { expr: t < 4.65 ? "grin" : "laugh", prop: "koperTerbuka", look: 1, facing: 1, headTilt: -2, scale: 1.14 });
    put(cam, t, out, W_ANDRE, 1.25, -8.3, { expr: "relief", wave: wave(0.7), prop: "uang", look: -1, facing: -1, scale: 1.05 });
    stars(out, t, -0.4, 1.9, -7.0, 1.0);
  }
  if (id === 2) { // koran Paris
    const expr: Expr = t < 8.25 ? "neutral" : t < 12.0 ? "shock" : "grin";
    put(cam, t, out, W_VICTOR, -0.55, 0.45, { expr, prop: "koran", headTilt: t < 12 ? 4 : -3 });
    put(cam, t, out, who(51, WARGA[0], "w0"), -3.1, 0.9, { expr: "neutral" });
    put(cam, t, out, who(53, WARGA[1], "w1"), 2.75, 0.7, { expr: "smile" });
    putSide(cam, t, out, who(55, WARGA[2], "w2"), -6.5 + ((t * 1.05) % 13), 2.15, 1, { expr: "neutral", scale: 0.96 });
    if (t > 12.0) stars(out, t, -0.55, 1.95, 0.8, 0.95);
  }
  if (id === 3) { // menara sementara
    put(cam, t, out, W_VICTOR, 2.0, 0.5, { expr: t < 21.55 ? "grin" : "laugh", wave: wave(0.95), look: -1, headTilt: -4 });
    put(cam, t, out, who(51, WARGA[0], "w0"), -1.85, 0.75, { expr: "shock", headTilt: -6, tilt: -3 });
    put(cam, t, out, who(57, WARGA[4], "w4"), 2.7, 0.15, { expr: "nervous", headTilt: -6, tilt: -3 });
    burst(out, t, 21.6, 2.0, 1.8, 0.85, 1.1);
  }
  if (id === 4) { // kop surat palsu di meja
    put(cam, t, out, W_VICTOR, 96.9, -1.78, { expr: t < 25.4 ? "smile" : "grin", prop: "surat", mode: "sit", y: 0.52, noBlob: true, headTilt: 3 });
    burst(out, t, 25.45, 96.9, 1.75, -1.15, 0.9);
    stars(out, t, 96.9, 1.95, -1.2, 0.75);
  }
  if (id === 5) { // presentasi rahasia
    put(cam, t, out, W_VICTOR, 99.3, -0.15, { expr: "smile", wave: wave(0.45), tilt: 5, look: 1, facing: 1 });
    put(cam, t, out, who(61, PEDAGANG[0], "p0"), 100.65, -0.35, { expr: "shock", tilt: -4, look: -1 });
    put(cam, t, out, who(63, PEDAGANG[1], "p1"), 101.6, 0.45, { expr: "nervous", tilt: -3, look: -1 });
    put(cam, t, out, who(65, PEDAGANG[2], "p2"), 98.05, 0.55, { expr: "shock", tilt: 4, look: 1 });
    glyph(out, "…", "#ffd84a", 100.0, 2.25, 0.2, 0.5);
  }
  if (id === 6) { // tur melihat menara
    put(cam, t, out, W_VICTOR, 1.95, 0.3, { expr: "grin", wave: wave(0.98), look: -1, headTilt: -5 });
    put(cam, t, out, who(61, PEDAGANG[0], "p0"), -0.55, 0.55, { expr: "shock", headTilt: -7, tilt: -4 });
    put(cam, t, out, who(63, PEDAGANG[1], "p1"), -1.75, 0.95, { expr: "relief", headTilt: -7, tilt: -4 });
    put(cam, t, out, W_ANDRE, 0.5, 1.05, { expr: "shock", headTilt: -7, tilt: -4 });
  }
  if (id === 7) { // Andre ingin naik kelas (berdiri di peti)
    put(cam, t, out, W_ANDRE, 0.95, 0.25, { expr: t < 40.2 ? "grin" : "laugh", wave: wave(0.9), y: 0.38, noBlob: true, headTilt: -5 });
    blob(out, 0.95, 0.38, 0.25, 1);
    put(cam, t, out, who(61, PEDAGANG[0], "p0"), -2.15, -0.55, { expr: "neutral", scale: 0.94 });
    put(cam, t, out, who(65, PEDAGANG[2], "p2"), -3.25, -0.1, { expr: "smile", scale: 0.94 });
    put(cam, t, out, W_VICTOR, 2.85, -0.45, { expr: "smile", prop: "tongkat", look: -1, facing: -1 });
    stars(out, t, 0.95, 2.45, 0.6, 1);
  }
  if (id === 8) {
    if (t < 45.07) { // istri curiga
      put(cam, t, out, W_ISTRI, 149.1, 0.15, { expr: "stern", wave: wave(0.8), look: 1, facing: 1, tilt: 3 });
      put(cam, t, out, W_ANDRE, 150.8, 0.22, { expr: "nervous", look: -1, facing: -1, tilt: -3 });
      glyph(out, "?", "#ffd84a", 149.1, 2.3, 0.5);
      sweat(out, t, 150.8, 1.85, 0.55);
    } else if (t < 49.89) { // pengakuan gaji kecil
      put(cam, t, out, W_VICTOR, 99.2, 0.15, { expr: "nervous", wave: wave(0.4), tilt: 6, look: 1, facing: 1, headTilt: 5 });
      put(cam, t, out, W_ANDRE, 100.7, 0.22, { expr: t < 48.15 ? "nervous" : "relief", tilt: -4, look: -1, facing: -1 });
      if (t >= 48.15) glyph(out, "!", "#ffd84a", 100.7, 2.3, 0.55);
    } else { // serah uang + suap
      put(cam, t, out, W_VICTOR, 99.25, 0.18, { expr: "laugh", prop: "koper", look: 1, facing: 1 });
      put(cam, t, out, W_ANDRE, 100.85, 0.25, { expr: "relief", wave: wave(0.75), prop: "uang", look: -1, facing: -1 });
      stars(out, t, 100.05, 1.7, 0.6, 1);
      burst(out, t, 49.95, 100.05, 1.55, 0.65, 1.2);
    }
  }
  if (id === 9) { // kabur ke Wina
    const tx = 200 + trainAt(t);
    put(cam, t, out, W_VICTOR, tx - 0.4, -2.42, { expr: "laugh", wave: wave(0.95), y: 1.5, noBlob: true });
    for (let i = 0; i < 3; i++) {
      const u = q((t * 0.9 + i / 3) % 1, 24);
      out.fx.push({ key: `puff${u}`, cw: 400, ch: 400, draw: (p) => fxPuff(p, u), x: tx + 8.15 - u * 1.9, y: 4.15 + u * 1.25, z: -2.9, w: 0.9 + u * 1.3, h: 0.9 + u * 1.3, soft: true });
    }
  }
  if (id === 10) { // Andre malu, kerumunan lewat
    put(cam, t, out, W_ANDRE, 0.15, 0.35, { expr: "pained", headTilt: 8, tilt: 4 });
    sweat(out, t, 0.15, 1.8, 0.7);
    for (let i = 0; i < 3; i++)
      putSide(cam, t, out, who(51 + i * 2, WARGA[i % 5], `w${i % 5}`), -7.5 + ((t * 1.12 + i * 5.1) % 15), 1.85, 1, { expr: "neutral", scale: 0.97 });
    for (let i = 0; i < 2; i++)
      putSide(cam, t, out, who(61 + i * 2, WARGA[(i + 2) % 5], `w${(i + 2) % 5}`), 7.5 - ((t * 0.98 + i * 6.3) % 15), -1.15, -1, { expr: "smile", scale: 0.92 });
  }
  if (id === 11) {
    if (t < 67.51) { // mencoba menjual lagi
      put(cam, t, out, W_VICTOR, 99.4, -0.15, { expr: "grin", prop: "surat", look: 1, facing: 1 });
      put(cam, t, out, who(67, PEDAGANG[3], "p3"), 100.85, 0.1, { expr: t < 66.4 ? "neutral" : "stern", tilt: -3, look: -1 });
      put(cam, t, out, who(61, PEDAGANG[0], "p0"), 98.0, 0.6, { expr: "neutral" });
    } else if (t < 70.7) { // pedagang melapor, polisi masuk, Victor kabur
      const vx = 99.4 - 1.75 * smooth((t - 68.25) / 1.7);
      put(cam, t, out, W_VICTOR, vx, 0.35, { expr: "shock", prop: "koperKiri", tilt: -6, look: 1 });
      sweat(out, t, vx, 1.85, 0.7);
      put(cam, t, out, who(67, PEDAGANG[3], "p3"), 100.85, 0.1, { expr: "stern", wave: wave(0.95), look: -1, facing: -1 });
      const px = 103.1 - 1.65 * smooth((t - 67.55) / 1.25);
      put(cam, t, out, W_POLISI, px, 0.55, { expr: "stern", wave: wave(0.85), look: -1, facing: -1 });
      glyph(out, "!", "#ff6a5e", 100.85, 2.35, 0.45);
    } else { // kabur ke Amerika
      const vx = 299.35 + (t - 70.7) * 2.05;
      putSide(cam, t, out, W_VICTOR, vx, 0.35, 1, { expr: "shock", phase: (t * 2.6) % 1, stride: 1.25 });
      putSide(cam, t, out, W_POLISI, vx - 2.05, 0.75, 1, { expr: "stern", phase: (t * 2.6 + 0.4) % 1, stride: 1.25 });
    }
  }
  if (id === 12) {
    if (t < 74.53) { // tertangkap karena uang palsu
      put(cam, t, out, W_VICTOR, 300.1, 0.25, { expr: "shock", tilt: -5, look: 1 });
      sweat(out, t, 300.1, 1.85, 0.6);
      put(cam, t, out, W_POLISI, 301.5, 0.32, { expr: "stern", wave: wave(0.9), look: -1, facing: -1 });
      put(cam, t, out, who(51, WARGA[0], "w0"), 298.55, 0.7, { expr: "shock", wave: wave(0.8), look: 1 });
      bills(out, t, 300.5, 2.15, 0.9);
    } else { // Alcatraz
      put(cam, t, out, W_VICTOR, 399.75, 0.05, { expr: t < 76.0 ? "nervous" : "pained", headTilt: 7, tilt: 3, noBlob: true });
      blob(out, 399.75, 0, 0.05, 1);
    }
  }
  if (id === 13) { // penutup senja
    put(cam, t, out, W_ANDRE, 0.35, 0.55, { expr: "smile_closed", headTilt: -6, tilt: -3, scale: 0.94 });
    put(cam, t, out, who(53, WARGA[1], "w1"), -1.9, 0.95, { expr: "relief", headTilt: -6, scale: 0.9 });
    put(cam, t, out, who(51, WARGA[0], "w0"), 2.55, 0.85, { expr: "smile", headTilt: -6, scale: 0.9 });
    stars(out, t, 0.2, 3.1, -2.5, 1.5);
  }
  return out;
};
export { FPS };
