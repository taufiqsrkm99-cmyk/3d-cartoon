// Our cast as lit flat sprites in the 3D world (template cast machinery: canvas pool, yaw-only billboards
// shaded by cardShade(), contact blobs, NOINK layer). Roles for Payung Lipat: Sinta (hero, coral jacket +
// pink dress + mustard selempang bag drawn over the card), ibu warung, warga emperan, anak jas hujan.
// All bean-head cards drawn by toon.ts bodyFront/bodySide; the bag/shopping/wet patches are extra Pen
// strokes in the same 600x1000 design space so they can never detach or clip through the card.
import * as THREE from "three";
import {
  Pen, bodyFront, bodySide, fxStars, fxRing, fxShadow, fxContact,
  Outfit, Expr, FrontOpts, SideOpts,
} from "./toon";
import { FPS, SHOTS, smooth, clamp01, sintaAt } from "./story";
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
const SKIN_ID = ["#c99067", "#b57e56", "#d9a877", "#a06a42"];
/** Sinta: coral jacket, pink dress, white sneakers, dark-brown hair. Scale 0.9 (crown ~1.51 m). */
const SINTA: Outfit = { jacket: "#f26d5b", pants: "#5a3b6a", boots: "#f4f1ea", hat: "hair", hair: "#2e1c12", dress: "#ff8fab", skin: SKIN_ID[2] };
const IBU_WARUNG: Outfit = { jacket: "#2f8a8a", pants: "#5a3b6a", boots: "#4a3426", hat: "hair", hair: "#241a12", dress: "#3aa6a0", skin: SKIN_ID[1] };
const BAPAK: Outfit = { jacket: "#3f6fb5", pants: "#3b3f52", boots: "#4a3426", hat: "cap", cap: "#274156", skin: SKIN_ID[0], moustache: "#2a201a" };
const ANAK_HUJAN: Outfit = { jacket: "#f2c230", pants: "#3b5b9a", boots: "#c0353a", hat: "cap", cap: "#f2c230", build: "kid", skin: SKIN_ID[2] };
const WARGA: Outfit[] = [
  { jacket: "#5d9a3a", pants: "#6a4a2c", boots: "#4a3426", hat: "hair", hair: "#241a12", skin: SKIN_ID[3] },
  { jacket: "#7b5ac9", pants: "#2f3a5a", boots: "#f4f1ea", hat: "hair", hair: "#3a2618", dress: "#b79ae8", skin: SKIN_ID[0] },
];
const who = (i: number, o: Outfit, k: string): Who => ({ i, o, okey: k });
const SINTA_SCALE = 0.9;

// ---- Sinta's selempang bag + shopping, drawn over the card in design space (600x1000, soles y 975) ----
// Front: strap from her left shoulder to the mustard bag on her RIGHT hip (design x ~405, y ~730), the
// same hip the capsule travels from in world.ts (bag offset +0.28 m screen-right, hand +0.28 m at y 1.29).
const bagFront = (p: Pen, wet: number) => {
  p.band([[248, 468], [392, 688]], "#8a5a34", 15, 2.2, "round");
  const bag: [number, number][] = [[348, 682], [462, 682], [472, 838], [338, 838]];
  p.poly(bag, wet > 0.5 ? "#d9a41f" : "#f2c230", 7);
  p.poly([[348, 682], [462, 682], [466, 756], [344, 756]], wet > 0.5 ? "#c08f16" : "#e0aa1e", 6); // flap
  p.ell(405, 762, 17, 13, "#8a5a34", 4); // clasp
  if (wet > 0) for (const [x, y] of [[372, 800], [432, 812], [402, 826]] as const)
    p.ell(x, y, 13, 9, `rgba(90,70,20,${0.35 * wet})`, 0);
};
const shoppingFront = (p: Pen, sway: number) => {
  const hx = 188 + sway, hy = 652;
  p.stroke([[hx, hy], [142 + sway, 738]], 6, "#8a7a5a");
  p.stroke([[hx, hy], [236 + sway, 738]], 6, "#8a7a5a");
  p.ell(168 + sway, 730, 30, 22, "#5d9a3a", 5); // sayuran poking out of the top
  p.ell(212 + sway, 724, 24, 20, "#f08a2c", 5);
  p.poly([[128 + sway, 738], [250 + sway, 738], [234 + sway, 858], [144 + sway, 858]], "#f7f1e1", 7);
  p.poly([[128 + sway, 738], [250 + sway, 738], [246 + sway, 782], [132 + sway, 782]], "#3aa6a0", 5);
  p.dot(hx, hy, 13); // hand over the handles
};
const wetFront = (p: Pen, wet: number) => {
  if (wet <= 0) return;
  for (const [x, y, rx, ry] of [[262, 560, 42, 60], [348, 640, 48, 74], [288, 770, 56, 66], [372, 820, 40, 48]] as const)
    p.ell(x, y, rx, ry, `rgba(70,40,80,${0.28 * wet})`, 0);
  for (const [x, y] of [[238, 520], [392, 580], [318, 720]] as const)
    p.stroke([[x, y], [x - 4, y + 34]], 5, `rgba(190,225,250,${0.8 * wet})`);
};
const sintaFront = (wet: number, shopping: boolean, phase = 0) => (p: Pen) => {
  wetFront(p, wet);
  bagFront(p, wet);
  if (shopping) shoppingFront(p, Math.round(7 * Math.sin(Math.PI * 2 * phase)));
};
/** side view (running): bag on the far hip, shopping swinging from the near hand (hand pos replicated
 *  from bodySide's swingArm so the handles stay glued to the ink-dot hand).
 *  bodySide ignores `dress`, so without help the run read as a big head floating over a small orange
 *  torso (round-1 scene-2 still). Draw the pink dress over the side card first: it starts at the
 *  waist under the coral jacket (torso blob x 232..378, y 365..665 in design space) and flares to a
 *  hem at y ~835, covering the hips so head -> jacket -> dress -> legs is one connected body, the
 *  same silhouette as the front card. Hem sways a touch against the gait phase. */
const sintaSide = (wet: number, phase: number, stride: number) => (p: Pen) => {
  const sway = Math.round(12 * Math.sin(Math.PI * 2 * phase));
  p.poly([[252, 548], [360, 548], [398 + sway, 832], [214 + sway, 832]], "#ff8fab", 7);
  p.poly([[222 + sway, 788], [390 + sway, 788], [398 + sway, 832], [214 + sway, 832]], "#f2799c", 5); // hem band
  if (wet > 0) for (const [x, y, rx, ry] of [[292, 600, 44, 70], [330, 760, 48, 62]] as const)
    p.ell(x, y, rx, ry, `rgba(70,40,80,${0.28 * wet})`, 0);
  p.band([[332, 472], [272, 688]], "#8a5a34", 15, 2.2, "round");
  p.poly([[216, 682], [322, 682], [330, 832], [208, 832]], wet > 0.5 ? "#d9a41f" : "#f2c230", 7);
  p.poly([[216, 682], [322, 682], [326, 752], [212, 752]], wet > 0.5 ? "#c08f16" : "#e0aa1e", 6);
  p.ell(269, 758, 16, 12, "#8a5a34", 4);
  // near hand: shoulder (309,451), arm 211 units, swing -30deg * nearFwd (bodySide march)
  const c = ((phase % 1) + 1) % 1;
  const sw = 2 * c - 1; // swing parameter 0..1 (bodySide cycloid)
  const nearFwd = c < 0.5 ? 1 - 2 * c : -1 + 2 * sw - (2 / Math.PI) * Math.sin(2 * Math.PI * sw);
  const ang = (-30 * Math.max(-1, Math.min(1, nearFwd)) * Math.PI) / 180;
  const ex = 309 + Math.sin(ang) * 105, ey = 451 + Math.cos(ang) * 105;
  const a2 = ang + (16 * Math.PI / 180) * Math.sign(ang || 1);
  const hx = Math.round(ex + Math.sin(a2) * 105), hy = Math.round(ey + Math.cos(a2) * 105);
  void stride;
  p.stroke([[hx, hy], [hx - 30, hy + 84]], 6, "#8a7a5a");
  p.stroke([[hx, hy], [hx + 34, hy + 84]], 6, "#8a7a5a");
  p.ell(hx - 8, hy + 78, 27, 20, "#5d9a3a", 5);
  p.ell(hx + 24, hy + 72, 21, 17, "#f08a2c", 5);
  p.poly([[hx - 44, hy + 86], [hx + 50, hy + 86], [hx + 38, hy + 202], [hx - 32, hy + 202]], "#f7f1e1", 7);
  p.poly([[hx - 44, hy + 86], [hx + 50, hy + 86], [hx + 46, hy + 126], [hx - 40, hy + 126]], "#3aa6a0", 5);
  p.dot(hx, hy, 13);
};

/** startled birds bursting from a tree (morning / golden beats) */
const birds = (t: number, t0: number, out: Stage, cx: number, cz: number) => {
  const u = (t - t0) / 3.2;
  if (u < 0 || u > 1) return;
  for (let i = 0; i < 7; i++) {
    const a = hh(i, 21) * 1.6 - 0.8, sp = 6 + hh(i, 22) * 5;
    const x = cx + Math.sin(a) * sp * u * 2.2, y = 5 + u * (6 + hh(i, 23) * 4), z = cz + Math.cos(a) * sp * u * 1.4;
    const flap = Math.sin(t * 14 + i * 2.1) * 0.5;
    out.fx.push({ key: `bird${q(flap, 6)}`, cw: 160, ch: 90, x, y, z, w: 0.85, h: 0.48,
      draw: (p) => { const f = q(flap, 6); p.stroke([[8, 55 - f * 38], [52, 30], [80, 52], [108, 30], [152, 55 - f * 38]], 9, "#241726"); } });
  }
};
const extra = (cam: CamInfo, out: Stage, i: number, o: Outfit, k: string, x: number, z: number,
  expr: Expr, t: number, scale = 1, wave?: number,
  life?: { look?: number; headTilt?: number; tilt?: number }) => {
  out.places.push(person(cam, who(i, o, k), x, 0, z, { side: false, mirror: false },
    { mode: "stand", expr, blink: lidAt(t, i), look: life?.look ?? 0, wave,
      headTilt: life?.headTilt ?? 0, tilt: life?.tilt ?? 0 }, {}, scale));
  blob(out, x, 0, z, scale);
};

/** everything with a face in shot `id` at time t (seconds) */
export const stage = (id: number, t: number, cam: CamInfo): Stage => {
  const out: Stage = { places: [], fx: [] };
  LNAME = SHOTS[id - 1].light;
  findSun(cam, SUN);
  const f = Math.round(t * FPS);
  const s = sintaAt(id, f);
  const sinta = (fo: FrontOpts, overlay: (p: Pen) => void) => {
    out.places.push(person(cam, who(3, SINTA, "sinta"), s.x, 0, s.z, { side: false, mirror: false }, fo, {}, SINTA_SCALE, overlay));
    blob(out, s.x, 0, s.z, SINTA_SCALE);
  };

  if (id === 1) {
    // hook: first drops falling -> nervous glance at the sky, smile/wave on "Ini Sinta" (f90-110),
    // then a resigned head-shake at the tongkat-ronda umbrella beside her ("kegedean buat dibawa")
    const expr: Expr = f < 88 ? "nervous" : f < 150 ? "smile" : f < 255 ? "nervous" : "relief";
    sinta({ mode: "stand", expr, blink: lidAt(t, 3, [92 / FPS, 154 / FPS, 258 / FPS]),
      look: f < 88 ? 1 : f < 150 ? 0 : -1,
      wave: f >= 88 && f < 150 ? q(0.5 + 0.3 * Math.sin(t * 9), 30) : undefined,
      headTilt: f >= 210 && f < 255 ? q(5 * Math.sin(t * 3.4), 30) : f >= 255 ? 3 : 0,
      tilt: f >= 210 ? -2 : 0 },
      sintaFront(0.12, false));
    birds(t, 1.2, out, 6, -26);
  }
  if (id === 2) {
    const running = f >= 404;
    const wet = smooth((f - 415) / 120); // santai -> panik kehujanan: wet patches grow through the run
    if (!running && f >= 362) {
      // frozen under the first drops, staring up: "langit yang tadi cerah langsung tumpah"
      sinta({ mode: "stand", expr: f < 392 ? "smile" : "shock", blink: lidAt(t, 3, [392 / FPS]),
        look: 1, headTilt: -7, tilt: -3 }, sintaFront(wet, true));
    } else {
      // continuous gait phase across the walk->run change (no leg-swing jump at f404); the run
      // cycles faster with a bigger stride/stomp so arm + leg swing reads clearly in side view
      const phase = running ? 0.9 / 1.28 + (12.7 - s.z) / 1.35 : (13.6 - s.z) / 1.28;
      const view = viewOf(cam, s.x, s.z, 0, -1);
      out.places.push(person(cam, who(3, SINTA, "sinta"), s.x, 0, s.z, view, {},
        { mode: "march", expr: running ? (f < 475 ? "shock" : "nervous") : "smile",
          blink: lidAt(t, 3, [404 / FPS, 478 / FPS]),
          // stride 1.45 (was 1.9: legs splayed so wide the card read as head + sticks)
          phase: q(phase, 240), stride: running ? 1.45 : 0.8, stomp: running ? 1.35 : 1 },
        SINTA_SCALE, sintaSide(wet, q(phase, 240), running ? 1.45 : 0.8)));
      if (running) {
        // forward lean into the run (screen-right = south) + a small airborne hop per stride;
        // the contact blob stays on the ground so the hop reads as running, not floating
        const pl = out.places[out.places.length - 1];
        pl.roll = -0.13;
        pl.y = 0.05 * Math.abs(Math.sin(Math.PI * phase));
      }
      blob(out, s.x, 0, s.z, SINTA_SCALE);
      if (running) { // kecipak: splash rings alternating at each footfall + droplet arcs
        for (let k = 0; k < 3; k++) {
          const u = (phase + k / 3) % 1;
          out.fx.push({ key: `ring${q(u, 24)}`, cw: 600, ch: 600, draw: (p) => fxRing(p, q(u, 24)),
            x: s.x, y: 0.05, z: s.z + (k - 1) * 0.38, w: 1.15, h: 1.15, flat: true });
        }
        const du = q((phase * 2) % 1, 24);
        out.fx.push({ key: `splash${du}`, cw: 360, ch: 180, x: s.x, y: 0.22, z: s.z, w: 1.05, h: 0.52,
          draw: (p) => {
            for (let k = 0; k < 9; k++) {
              const a = (k / 8 - 0.5) * 2.4, r = 60 + 95 * du;
              p.ell(180 + Math.sin(a) * r, 165 - Math.cos(a) * r * (1 - du * 0.55),
                11 - 5 * du, 15 - 7 * du, "rgba(205,235,255,0.9)", 3);
            }
          } });
      }
    }
    // ibu warung reacts to the downpour; the blue-shirt bapak at the toko shifts and waves her in
    extra(cam, out, 23, IBU_WARUNG, "ibu", -6.92, 16.1, f < 400 ? "smile" : "nervous", t, 1,
      f >= 400 ? q(0.35 + 0.25 * Math.sin(t * 7), 30) : undefined,
      { look: f >= 400 ? 1 : 0, headTilt: f >= 400 ? q(4 * Math.sin(t * 2.2), 30) : 0 });
    extra(cam, out, 24, BAPAK, "bapak", -5.8 + 0.07 * Math.sin(t * 1.6), 1.9 + 0.1 * Math.sin(t * 1.1 + 2),
      f < 404 ? "neutral" : "relief", t, 1,
      f >= 470 ? q(0.4 + 0.3 * Math.sin(t * 8), 30) : undefined,
      { look: 1, headTilt: q(3.5 * Math.sin(t * 1.9), 30) });
  }
  if (id === 3) {
    // produk: relief on reaching the emperan, capsule out of the bag (f605-662), held segenggaman,
    // grin as the click pops it open (f773, just before the word "klik" f776)
    const expr: Expr = f < 600 ? "relief" : f < 773 ? "smile" : "grin";
    sinta({ mode: "stand", expr, blink: lidAt(t, 3, [605 / FPS, 775 / FPS]),
      look: f < 662 ? 1 : 0, // eyes on the bag/capsule while it travels, then to camera
      wave: 0, tilt: f < 662 ? 2.5 : 0, headTilt: f < 662 ? 4 : f >= 773 ? -3 : 0 },
      sintaFront(0.85, true));
    // tokoh biru di toko: never fully static — weight shift, head tilt, small wave at the click
    extra(cam, out, 24, BAPAK, "bapak", -5.8 + 0.07 * Math.sin(t * 1.6), 1.9 + 0.1 * Math.sin(t * 1.1 + 2),
      f < 773 ? "relief" : "grin", t, 1,
      q(0.3 + 0.28 * Math.sin(t * 6.5), 30),
      { look: -1, headTilt: q(4 * Math.sin(t * 1.9), 30), tilt: q(1.6 * Math.sin(t * 1.3), 30) });
    // NO click burst fx: the fxBurst star centred on the shaft read as broken umbrella ribs
    // stabbing both faces in the round-1 scene-3/5 stills. The click pop is carried by the
    // camera kick (story KICKS), the chip and the canopy overshoot instead.
  }
  if (id === 4) {
    const phase = s.z / 1.35;
    // lega/kering: relief as she steps out under the canopy, grin once the shopping is clearly dry;
    // wet patches fade through the shot
    sinta({ mode: "stroll", phase: q(phase, 240), expr: f < 822 ? "relief" : "grin",
      blink: lidAt(t, 3, [824 / FPS]), look: 0, wave: 0 },
      sintaFront(0.6 - 0.25 * clamp01((f - 788) / 80), true, q(phase, 240)));
    extra(cam, out, 22, ANAK_HUJAN, "anak", -4.95, 10.2, "grin", t, 0.74, q(Math.sin(t * 8), 30),
      { headTilt: q(5 * Math.sin(t * 2.6), 30) });
    extra(cam, out, 24, BAPAK, "bapak", -5.35 + 0.06 * Math.sin(t * 1.5), 7.4, "smile", t, 1,
      q(0.35 + 0.3 * Math.sin(t * 7), 30), { headTilt: q(3.5 * Math.sin(t * 1.9), 30) });
  }
  if (id === 5) {
    const phase = s.z / 1.35;
    // relief (reda) -> smile folding -> grin "tas tetap ringan" -> nervous in the heat -> grin teduh
    const expr: Expr = f < 938 ? "relief" : f < 1025 ? "smile" : f < 1038 ? "grin"
      : f < 1062 ? "nervous" : "grin";
    sinta({ mode: "stroll", phase: q(phase, 240), expr,
      blink: lidAt(t, 3, [940 / FPS, 1027 / FPS, 1064 / FPS]),
      look: f >= 985 && f < 1025 ? 1 : f >= 1038 && f < 1062 ? 1 : 0, // bag, then up at the sun
      wave: 0, headTilt: f >= 1038 && f < 1062 ? -5 : 0 },
      sintaFront(0.3 - 0.18 * clamp01((f - 868) / 266), true, q(phase, 240)));
    extra(cam, out, 26, WARGA[1], "w1", 4.6, 21.5, "smile", t, 1,
      q(0.3 + 0.25 * Math.sin(t * 6), 30), { headTilt: q(4 * Math.sin(t * 2.1), 30) });
    extra(cam, out, 22, ANAK_HUJAN, "anak", -4.9, 27.5, "grin", t, 0.74, q(Math.sin(t * 7 + 2), 30),
      { headTilt: q(5 * Math.sin(t * 2.4), 30) });
    // shade re-click: no burst fx (see shot 3 note — it read as broken ribs through the face)
    birds(t, 34.5, out, -7, 30);
  }
  if (id === 6) {
    // tail varied per VO beat: stroll home (side tracking) -> stop, fold + capsule into the bag ->
    // capsule out + re-click grip close-up -> frontal question to camera. wave stays 0 throughout
    // so the raised hand never leaves the umbrella grip (world.ts anchors the shaft to that hand).
    const phase = s.z / 1.35;
    const walking = f < 1180;
    const expr: Expr = f < 1185 ? "grin" : f < 1260 ? "smile" : f < 1285 ? "grin" : "laugh";
    sinta({ mode: walking ? "stroll" : "stand", phase: q(phase, 240), expr,
      blink: lidAt(t, 3, [1187 / FPS, 1262 / FPS, 1290 / FPS]),
      look: f >= 1218 && f < 1242 ? 1 : 0, // eyes on the bag while the capsule goes in
      wave: 0,
      headTilt: f >= 1285 ? q(4.5 * Math.sin(t * 2.6), 30) : f >= 1218 && f < 1242 ? 4 : 0,
      tilt: f >= 1285 ? q(1.8 * Math.sin(t * 2.1), 30) : 0 },
      sintaFront(0.12, true, walking ? q(phase, 240) : 0));
    extra(cam, out, 21, WARGA[0], "w0", -2.6, 31.5, "laugh", t, 0.94, q(Math.sin(t * 8 + 1), 30),
      { headTilt: q(4 * Math.sin(t * 2.3), 30) });
    extra(cam, out, 26, WARGA[1], "w1", 0.9, 31.8, "grin", t, 0.94, q(Math.sin(t * 8 + 3), 30),
      { headTilt: q(4 * Math.sin(t * 2.7), 30) });
    // tail re-click: no burst fx (see shot 3 note — it read as broken ribs through the face)
    const v = (f - 1405) / 22; // sparkle as the tim question lands
    if (v >= 0 && v < 1) out.fx.push({ key: `stars${q(v, 30)}`, cw: 600, ch: 600,
      draw: (p) => fxStars(p, q(v, 30)), x: s.x - cam.right.x * 0.55, y: 1.85, z: s.z - cam.right.z * 0.55, w: 1.3, h: 1.3 });
  }
  return out;
};
export { FPS };
