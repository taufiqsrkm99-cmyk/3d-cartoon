// Kampung/warung world for Kucing Oren: warung Bu Sari, houses, jemuran,
// kerupuk sacks, gang, chromosome analogy set at x=200. Sky/light/cloud and
// actor placement follow the template world treatment (lights.ts LOOK).
import * as THREE from "three";
import { Batch, boxGeo, quad, tri, V, lam, Kit, house } from "./build";
import { beam, ctex, planksHD, beamHD, grassHD, roofHD, facadeHD, cobbleHD, cloudHD } from "./paint";
import { LIGHTS, LOOK, LightPreset } from "./lights";
import { TONE, CHAR, twoTone, untone } from "./shade";
import { NOINK } from "./ink";
import { Pool, Actor, Fx, stage } from "./cast";
import { FPS, SHOTS, camAt, smooth, clamp01, FOREGROUND, ShotDef, potAt } from "./story";

export const loadKit = () => Promise.resolve({} as Kit);
const hh = (i: number, s = 0) => { const v = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return v - Math.floor(v); };
const cylBetween = (a: THREE.Vector3, b: THREE.Vector3, r0: number, r1 = r0, seg = 7) => {
  const g = new THREE.CylinderGeometry(r1, r0, a.distanceTo(b), seg);
  const m = new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5),
    new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize()), V(1, 1, 1));
  return g.applyMatrix4(m);
};
const discTex = () => ctex("sunDisc", 128, 128, (g) => {
  const gr = g.createRadialGradient(64, 64, 58, 64, 64, 64); gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
});
const haloTex = () => ctex("sunHalo", 256, 256, (g) => {
  const im = g.createImageData(256, 256);
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
    const u = Math.hypot(x - 127.5, y - 127.5) / 128;
    const a = (0.55 * Math.exp(-((u / 0.25) ** 2)) + 0.35 * Math.exp(-((u / 0.6) ** 2))) * (1 - Math.min(1, Math.max(0, (u - 0.8) / 0.2)));
    const i = (y * 256 + x) * 4; im.data[i] = im.data[i + 1] = im.data[i + 2] = 255; im.data[i + 3] = Math.round(255 * Math.min(1, a));
  }
  g.putImageData(im, 0, 0);
});
function quadUp(x0: number, x1: number, z0: number, z1: number, u: number, v: number, y: number) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute([x0, y, z1, x1, y, z1, x1, y, z0, x0, y, z1, x1, y, z0, x0, y, z0], 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, u, 0, u, v, 0, 0, u, v, 0, v], 2));
  return g;
}
type Mats = Record<string, THREE.Material>;

export class World {
  root = new THREE.Group();
  private pool = new Pool();
  private actors: Actor[] = [];
  private fxs: Fx[] = [];
  private hemi: THREE.HemisphereLight; private sun: THREE.DirectionalLight; private fill: THREE.DirectionalLight;
  private sky: THREE.Mesh; private skyMat: THREE.ShaderMaterial;
  private fog = new THREE.Fog("#bccbec", 25, 420);
  private sunDisc: THREE.Sprite; private sunHalo: THREE.Sprite;
  private sunCache = new Map<number, THREE.Vector3>();
  private cloudMaps: Record<"day" | "golden", THREE.Texture[]>;
  private clouds: THREE.Mesh[] = [];
  private fgs: { o: THREE.Object3D; a: number; b: number }[] = [];
  private pot: THREE.Group; private chromo: THREE.Group; private chromoSmall: THREE.Group;
  private frustum = new THREE.Frustum();
  private m4 = new THREE.Matrix4(); private v = new THREE.Vector3(); private sph = new THREE.Sphere();

  constructor(_kit: Kit) {
    const R = this.root, M: Mats = {};
    this.skyMat = new THREE.ShaderMaterial({
      uniforms: { c0: { value: new THREE.Color() }, c1: { value: new THREE.Color() }, c2: { value: new THREE.Color() },
        c3: { value: new THREE.Color() }, c4: { value: new THREE.Color() }, e: { value: new THREE.Vector4() } },
      vertexShader: "varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: `uniform vec3 c0, c1, c2, c3, c4; uniform vec4 e; varying vec3 vP;
        void main(){ float el = asin(clamp(normalize(vP).y, -1.0, 1.0));
          vec3 c = mix(c0, c1, smoothstep(0.0, e.x, el));
          c = mix(c, c2, smoothstep(e.x, e.y, el));
          c = mix(c, c3, smoothstep(e.y, e.z, el));
          c = mix(c, c4, smoothstep(e.z, e.w, el));
          gl_FragColor = vec4(c, 1.0); }`,
      side: THREE.BackSide, depthWrite: false, fog: false,
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(1100, 48, 24), this.skyMat);
    this.sky.renderOrder = -1; this.sky.frustumCulled = false; this.sky.layers.set(NOINK);
    R.add(this.sky);
    this.sunDisc = new THREE.Sprite(new THREE.SpriteMaterial({ map: discTex(), color: new THREE.Color(6.0, 4.4, 2.4), fog: false, depthWrite: false }));
    this.sunHalo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex(), color: new THREE.Color(1, 1, 1), fog: false, depthWrite: false,
      transparent: true, blending: THREE.AdditiveBlending }));
    this.sunDisc.renderOrder = -0.5; this.sunHalo.renderOrder = 5;
    for (const m of [this.sunDisc, this.sunHalo]) { m.frustumCulled = false; m.layers.set(NOINK); R.add(m); }
    this.hemi = new THREE.HemisphereLight("#cfe6ff", "#6c5c8c", 1.1);
    this.sun = new THREE.DirectionalLight("#fff0d6", 2.6);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(4096, 4096);
    this.fill = new THREE.DirectionalLight("#9fb8ff", 0.35);
    R.add(this.hemi, this.sun, this.sun.target, this.fill, this.fill.target);
    this.cloudMaps = { day: [0, 1, 2, 3].map((k) => cloudHD(k, LOOK.day.cloud)), golden: [0, 1, 2, 3].map((k) => cloudHD(k, LOOK.golden.cloud)) };
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + 0.3, d = 620 + (i % 3) * 60;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: this.cloudMaps.day[i % 4], color: new THREE.Color(1.1, 1.1, 1.1), transparent: true, depthWrite: false, fog: false }));
      const w = 130 + (i % 4) * 30;
      m.position.set(Math.cos(a) * d, 120 + (i % 4) * 38, Math.sin(a) * d); m.scale.set(w, w / 2, 1);
      m.layers.set(NOINK);
      this.clouds.push(m); R.add(m);
    }

    // ---- materials ----
    M.grass = lam("grassOyen", () => ({ map: grassHD(), side: THREE.DoubleSide }));
    M.cobble = lam("cobbleOyen", () => ({ map: cobbleHD(), side: THREE.DoubleSide }));
    M.dirt = lam("dirtOyen", () => ({ color: "#b98d5f" }));
    M.wood = lam("wood", () => ({ map: beam() }));
    M.plank = lam("planksHD", () => ({ map: planksHD() }));
    M.beamHD = lam("beamHD", () => ({ map: beamHD() }));
    M.leaf1 = lam("leafA", () => ({ color: "#4c9a37" }));
    M.leaf2 = lam("leafB", () => ({ color: "#62ae4c" }));
    M.leaf3 = lam("leafC", () => ({ color: "#3f8f3c" }));
    M.bark = lam("barkHD", () => ({ color: "#8f5d3b" }));
    M.cream = lam("paintCream", () => ({ color: "#f2dfba" }));
    M.white = lam("paintWhite", () => ({ color: "#f7f1e1" }));
    M.teal = lam("paintTeal", () => ({ color: "#2f8a8a" }));
    M.red = lam("paintRed", () => ({ color: "#c23b2e" }));
    M.blue = lam("paintBlue", () => ({ color: "#2f5f9a" }));
    M.yellow = lam("paintYellow", () => ({ color: "#e8b93a" }));
    M.pink = lam("paintPink", () => ({ color: "#e88bb0" }));
    M.orange = lam("paintOrange", () => ({ color: "#f28c28" }));
    M.terra = lam("terra", () => ({ color: "#b5653f" }));
    M.roofRust = lam("roof#8a4a34", () => ({ map: roofHD("#8a4a34"), side: THREE.DoubleSide }));
    M.roofZinc = lam("roof#8f97a8", () => ({ map: roofHD("#8f97a8", true), side: THREE.DoubleSide }));
    M.roofThatch = lam("roof#9a7a44", () => ({ map: roofHD("#9a7a44"), side: THREE.DoubleSide }));

    const b = new Batch();
    // ---- ground: grass, kampung street, yards (own batch, no shadow receive:
    // house shadows otherwise black out the whole foreground) ----
    const gb = new Batch();
    gb.add(quadUp(-90, 90, -70, 60, 90, 65, -0.04), M.leaf2);
    gb.add(quadUp(-26, 26, 0.6, 18, 26, 9, 0.0), M.dirt);
    gb.add(quadUp(-26, 26, -1.2, 0.6, 26, 1, 0.005), M.dirt);
    gb.add(quadUp(6.4, 9.2, -14, 6.2, 1.4, 10, 0.002), M.dirt);
    gb.add(quadUp(180, 220, -34, 16, 20, 25, -0.02), M.cream);
    gb.add(quadUp(190, 210, -10, 10, 10, 10, 0.0), M.teal);
    { const before = R.children.length; gb.build(R, false);
      for (let i = before; i < R.children.length; i++) (R.children[i] as THREE.Mesh).receiveShadow = false; }

    // ---- houses behind / sides (template house builder) ----
    const houses: [number, number, number, number, number, number, number][] = [
      [-9.5, -8.5, 0.06, 6.5, 5, 3.2, 1], [9.8, -9, -0.05, 6.5, 5, 3.3, 3],
      [-16.5, -7, 0.35, 7, 5.5, 3.5, 2], [16.8, -6.5, -0.35, 7, 5.5, 3.4, 4],
      [-8, -15.5, 0.02, 7.5, 6, 3.8, 5], [2.5, -16, -0.03, 8, 6, 4.0, 0],
      [12.5, -15.5, 0.04, 7, 5.5, 3.6, 2], [-18, -15, 0.2, 7.5, 6, 3.7, 3],
      [20, -14.5, -0.2, 7.5, 6, 3.7, 1], [-24, -4, 1.25, 7, 5.5, 3.4, 4],
      [24.5, -3, -1.25, 7, 5.5, 3.4, 5], [0, -24, 0, 9, 6.5, 4.2, 2],
    ];
    houses.forEach(([x, z, yaw, w, d, h, si]) => house(b, x, z, yaw, w, d, h, si, 0));

    // ---- warung Bu Sari (centre, counter top y=1.02 where Oyen sits) ----
    {
      const awn = lam("awningOyen", () => ({ map: ctex("awningOyen", 256, 256, (g) => {
        for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? "#f7f1e1" : "#2f8a8a"; g.fillRect(i * 32, 0, 32, 256); }
      }), side: THREE.DoubleSide }));
      // back wall + side walls + roof (Oyen sits on roof edge y=3.3 in shot 3)
      const facade = lam("warungFacade", () => ({ map: facadeHD("warung", 7, 3.1, { wall: "#f7e8d0", shutter: "#2f8a8a", door: true }) }));
      b.add(quad(V(-3.6, 0, -4.6), V(3.6, 0, -4.6), V(3.6, 3.1, -4.6), V(-3.6, 3.1, -4.6)), facade);
      b.add(boxGeo(V(-3.6, 0, -4.65), V(-3.35, 3.1, -1.2), 2), M.beamHD);
      b.add(boxGeo(V(3.35, 0, -4.65), V(3.6, 3.1, -1.2), 2), M.beamHD);
      // roof slab sloping to front, top edge ~3.45 at back, 3.3 front lip where Oyen perches
      b.add(quad(V(-4.1, 3.3, -0.9), V(4.1, 3.3, -0.9), V(4.1, 3.75, -5.1), V(-4.1, 3.75, -5.1), 3, 1.4), M.roofRust);
      b.add(boxGeo(V(-4.1, 3.18, -1.05), V(4.1, 3.32, -0.82), 0), M.wood); // front lip beam
      // awning over counter
      b.add(quad(V(-3.9, 2.55, -0.55), V(3.9, 2.55, -0.55), V(3.9, 3.05, -2.6), V(-3.9, 3.05, -2.6), 3, 1), awn);
      for (const sx of [-3.7, 3.7]) b.add(cylBetween(V(sx, 0, -0.65), V(sx, 2.55, -0.65), 0.07), M.bark);
      // counter: body + top slab (top y = 1.02)
      b.add(boxGeo(V(-3.1, 0, -2.15), V(3.1, 0.92, -1.25), 2), M.plank);
      b.add(boxGeo(V(-3.3, 0.92, -2.3), V(3.3, 1.02, -1.1), 0), M.wood);
      // shelves with jars behind counter
      for (let s = 0; s < 2; s++) {
        b.add(boxGeo(V(-3.2, 1.55 + s * 0.72, -4.35), V(3.2, 1.63 + s * 0.72, -3.95), 0), M.wood);
        const jarCols = [M.red, M.yellow, M.teal, M.blue, M.pink, M.orange];
        for (let i = 0; i < 9; i++) {
          const jx = -2.85 + i * 0.71 + hh(i + s * 20, 3) * 0.1;
          const g = new THREE.CylinderGeometry(0.17, 0.19, 0.46, 10);
          b.add(g, jarCols[(i + s * 3) % 6], new THREE.Matrix4().makeTranslation(jx, 1.86 + s * 0.72, -4.15));
          const lid = new THREE.CylinderGeometry(0.19, 0.19, 0.07, 10);
          b.add(lid, M.red, new THREE.Matrix4().makeTranslation(jx, 2.12 + s * 0.72, -4.15));
        }
      }
      // hanging snack sachets strip (rentengan) under awning
      const sachCols = [M.red, M.yellow, M.blue, M.teal, M.pink];
      for (let i = 0; i < 12; i++) {
        const sx = -3.3 + i * 0.6;
        b.add(boxGeo(V(sx, 2.18, -0.78), V(sx + 0.3, 2.5, -0.72), 0), sachCols[i % 5]);
      }
      // ikan asin basket on counter (left) + banana bunch (right)
      const basket = new THREE.CylinderGeometry(0.42, 0.3, 0.24, 12, 1, true);
      b.add(basket, M.terra, new THREE.Matrix4().makeTranslation(-1.9, 1.14, -1.7));
      for (let i = 0; i < 5; i++) {
        const g = new THREE.SphereGeometry(0.16, 10, 8); g.scale(1.7, 0.42, 0.6);
        const m = new THREE.Matrix4().compose(V(-1.9 + (hh(i, 5) - 0.5) * 0.4, 1.27, -1.7 + (hh(i, 6) - 0.5) * 0.3),
          new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), hh(i, 7) * 3), V(1, 1, 1));
        b.add(g, lam("ikanAsin", () => ({ color: "#c8b28a" })), m);
      }
      for (let i = 0; i < 6; i++) {
        const g = new THREE.CylinderGeometry(0.055, 0.075, 0.42, 7);
        const m = new THREE.Matrix4().compose(V(2.45 + (i % 3 - 1) * 0.13, 1.85, -1.15),
          new THREE.Quaternion().setFromEuler(new THREE.Euler(0.5, 0, (i % 3 - 1) * 0.45)), V(1, 1, 1));
        b.add(g, M.yellow, m);
      }
      b.add(cylBetween(V(2.45, 2.55, -0.8), V(2.45, 2.05, -1.15), 0.025), M.bark);
      // crates + gas melon cylinders beside warung
      b.add(boxGeo(V(-4.3, 0, -1.6), V(-3.5, 0.55, -0.8), 0), M.plank);
      b.add(boxGeo(V(-4.15, 0.55, -1.5), V(-3.6, 1.02, -0.95), 0), M.wood);
      for (let i = 0; i < 3; i++) {
        const g = new THREE.CylinderGeometry(0.19, 0.19, 0.52, 12);
        b.add(g, M.teal, new THREE.Matrix4().makeTranslation(4.05 + (i % 2) * 0.42, 0.26, -1.5 + Math.floor(i / 2) * 0.42));
      }
    }
    // ---- warung dressing v2: sign board, etalase, bench, galon, timbangan, lamps, bunting ----
    {
      const sign = lam("warungSign", () => ({ map: ctex("warungSign", 1024, 256, (g) => {
        g.fillStyle = "#fff3d6"; g.fillRect(0, 0, 1024, 256);
        g.strokeStyle = "#c23b2e"; g.lineWidth = 22; g.strokeRect(14, 14, 996, 228);
        g.fillStyle = "#c23b2e"; g.font = "900 96px 'Baloo 2', sans-serif";
        g.textAlign = "center"; g.textBaseline = "middle";
        g.fillText("WARUNG BU SARI", 512, 118);
        g.fillStyle = "#2f8a8a"; g.font = "700 52px 'Baloo 2', sans-serif";
        g.fillText("kopi • jajanan • sembako", 512, 202);
      }) }));
      b.add(boxGeo(V(-2.05, 2.62, -0.62), V(2.05, 3.24, -0.5), 0), M.wood);
      b.add(quad(V(-1.98, 2.68, -0.49), V(1.98, 2.68, -0.49), V(1.98, 3.18, -0.49), V(-1.98, 3.18, -0.49)), sign);
      // glass etalase on counter left with colourful jars inside
      const glass = lam("etalaseGlass", () => ({ color: "#bfe6f2", transparent: true, opacity: 0.38 }));
      b.add(boxGeo(V(-3.05, 1.02, -2.05), V(-1.55, 1.78, -1.35), 0), glass);
      b.add(boxGeo(V(-3.1, 1.78, -2.1), V(-1.5, 1.86, -1.3), 0), M.red);
      for (let i = 0; i < 4; i++) {
        const g = new THREE.CylinderGeometry(0.14, 0.15, 0.4, 10);
        b.add(g, [M.yellow, M.pink, M.teal, M.orange][i], new THREE.Matrix4().makeTranslation(-2.82 + i * 0.36, 1.24, -1.7));
      }
      // bench in front of warung + galon row + timbangan (hanging scale)
      b.add(boxGeo(V(1.6, 0.42, 0.15), V(3.6, 0.54, 0.62), 0), M.plank);
      for (const lx of [1.78, 3.42]) b.add(boxGeo(V(lx, 0, 0.22), V(lx + 0.14, 0.42, 0.55), 0), M.wood);
      for (let i = 0; i < 3; i++) {
        const g = new THREE.CylinderGeometry(0.21, 0.23, 0.58, 12);
        b.add(g, lam("galon", () => ({ color: "#7fc4e8" })), new THREE.Matrix4().makeTranslation(-4.55, 0.29, -0.35 + i * 0.52));
        const neck = new THREE.CylinderGeometry(0.09, 0.13, 0.16, 10);
        b.add(neck, lam("galon", () => ({ color: "#7fc4e8" })), new THREE.Matrix4().makeTranslation(-4.55, 0.66, -0.35 + i * 0.52));
      }
      b.add(cylBetween(V(-2.6, 2.5, -0.7), V(-2.6, 2.02, -0.7), 0.02), M.bark);
      const pan = new THREE.CylinderGeometry(0.3, 0.2, 0.09, 14);
      b.add(pan, lam("timbangan", () => ({ color: "#c8ccd4" })), new THREE.Matrix4().makeTranslation(-2.6, 1.98, -0.7));
      b.add(boxGeo(V(-2.72, 2.18, -0.76), V(-2.48, 2.42, -0.64), 0), M.yellow);
      // hanging bulb lamps under awning
      for (const lx of [-2.6, 0, 2.6]) {
        b.add(cylBetween(V(lx, 2.62, -1.0), V(lx, 2.34, -1.0), 0.016), M.bark);
        const bulb = new THREE.SphereGeometry(0.11, 12, 10);
        b.add(bulb, lam("bulbWarm", () => ({ color: "#ffd98a" })), new THREE.Matrix4().makeTranslation(lx, 2.24, -1.0));
      }
      // bunting flags across the street
      const flagCols = [M.red, M.yellow, M.teal, M.pink, M.blue];
      for (const [x0, x1, z] of [[-8.5, -3.9, 0.9], [3.9, 8.5, 0.9]] as const) {
        b.add(cylBetween(V(x0, 3.1, z), V(x1, 3.1, z), 0.014), M.white);
        for (let i = 0; i < 7; i++) {
          const fx = x0 + ((x1 - x0) * (i + 0.5)) / 7;
          b.add(tri(V(fx - 0.24, 3.08, z), V(fx + 0.24, 3.08, z), V(fx, 2.62, z)), flagCols[i % 5]);
        }
      }
      // paving stones + flower bushes along the street edge
      for (let i = 0; i < 16; i++) {
        const sx = -11 + i * 1.45 + hh(i, 41) * 0.5;
        const g = new THREE.CylinderGeometry(0.42 + hh(i, 42) * 0.22, 0.46, 0.07, 9);
        b.add(g, lam("paving", () => ({ color: "#cbb894" })), new THREE.Matrix4().makeTranslation(sx, 0.035, 4.6 + hh(i, 43) * 0.9));
      }
    }
    // ---- kerupuk sacks (right of warung, top ~1.22) ----
    for (const [sx, sz, sy] of [[2.9, -0.5, 0], [3.75, -0.75, 0], [2.95, -0.55, 0.62]] as const) {
      const g = new THREE.SphereGeometry(0.52, 14, 11); g.scale(1, 0.62, 0.85);
      b.add(g, lam("karung", () => ({ color: "#e8dcc4" })), new THREE.Matrix4().makeTranslation(sx, sy + 0.32, sz));
      const top = new THREE.CylinderGeometry(0.3, 0.38, 0.16, 12);
      b.add(top, lam("kerupukTop", () => ({ color: "#f6e3b8" })), new THREE.Matrix4().makeTranslation(sx, sy + 0.62, sz));
    }
    // ---- jemuran (left): poles, line, clothes ----
    {
      for (const px of [-6.4, -1.2]) b.add(cylBetween(V(px, 0, -0.4), V(px, 2.5, -0.4), 0.06), M.bark);
      b.add(cylBetween(V(-6.4, 2.42, -0.4), V(-1.2, 2.42, -0.4), 0.018), M.white);
      b.add(cylBetween(V(-6.4, 2.05, -0.15), V(-1.2, 2.05, -0.15), 0.018), M.white);
      const cloth = [M.red, M.blue, M.yellow, M.pink, M.teal, M.white, M.orange];
      for (let i = 0; i < 7; i++) {
        const cx = -6.05 + i * 0.72, w = 0.52 + hh(i, 11) * 0.14, h = 0.68 + hh(i, 12) * 0.3;
        b.add(boxGeo(V(cx, 2.42 - h, -0.44), V(cx + w, 2.42, -0.37), 0), cloth[i % 7]);
      }
      for (let i = 0; i < 5; i++) {
        const cx = -5.8 + i * 0.95;
        b.add(boxGeo(V(cx, 1.5, -0.19), V(cx + 0.62, 2.05, -0.12), 0), cloth[(i + 3) % 7]);
      }
    }
    // ---- plants, pots row, trees, fence ----
    const plant = (x: number, z: number, s: number) => {
      b.add(cylBetween(V(x, 0, z), V(x, 0.75 * s, z), 0.09 * s), M.bark);
      for (let i = 0; i < 4; i++) {
        const g = new THREE.SphereGeometry((0.62 - i * 0.09) * s, 12, 9); g.scale(1, 0.8, 1);
        b.add(g, [M.leaf1, M.leaf2, M.leaf3][i % 3],
          new THREE.Matrix4().makeTranslation(x + (hh(i, x) - 0.5) * 0.7 * s, (1.05 + i * 0.34) * s, z + (hh(i, z) - 0.5) * 0.7 * s));
      }
    };
    plant(-7.6, 1.8, 1.5); plant(8.9, 2.4, 1.35); plant(-11, -2.5, 1.8); plant(12.5, -1.5, 1.7);
    plant(-14.5, 3.5, 1.4); plant(15.5, 4.5, 1.5); plant(5.9, -5.5, 1.15); plant(-6.2, -6, 1.2);
    for (let i = 0; i < 26; i++) { // distant tree line
      const x = -55 + i * 4.4 + hh(i, 21) * 2.5, z = -30 - hh(i, 22) * 14, r = 2.4 + hh(i, 23) * 2.2;
      const g = new THREE.SphereGeometry(r, 12, 9); g.scale(1, 0.78, 1);
      b.add(g, [M.leaf3, M.leaf1, M.leaf2][i % 3], new THREE.Matrix4().makeTranslation(x, r * 0.62, z));
      b.add(cylBetween(V(x, -0.4, z), V(x, r * 0.55, z), 0.24), M.bark);
    }
    // small potted plants along street (static; hero pot is dynamic)
    for (const px of [-5.6, -4.7, 4.9, 5.8]) {
      const g = new THREE.CylinderGeometry(0.26, 0.19, 0.42, 11);
      b.add(g, M.terra, new THREE.Matrix4().makeTranslation(px, 0.21, 1.85));
      const leaf = new THREE.SphereGeometry(0.34, 11, 8); leaf.scale(1, 0.82, 1);
      b.add(leaf, M.leaf2, new THREE.Matrix4().makeTranslation(px, 0.66, 1.85));
    }
    // flower bushes flanking warung and street
    for (const [bx, bz] of [[-5.1, 0.9], [5.2, 0.7], [-8.8, 2.8], [9.6, 3.2], [-4.4, -3.4], [4.6, -3.2]] as const) {
      const g = new THREE.SphereGeometry(0.62, 12, 9); g.scale(1.25, 0.72, 1);
      b.add(g, M.leaf1, new THREE.Matrix4().makeTranslation(bx, 0.42, bz));
      for (let i = 0; i < 9; i++) {
        const f = new THREE.SphereGeometry(0.09, 8, 7);
        b.add(f, [M.pink, M.yellow, M.red][i % 3],
          new THREE.Matrix4().makeTranslation(bx + (hh(i, bx) - 0.5) * 1.25, 0.62 + hh(i, bz) * 0.34, bz + 0.42 + hh(i, bx + bz) * 0.25));
      }
    }
    // low fence + gate posts on neighbour yard (right)
    for (let i = 0; i < 7; i++) b.add(boxGeo(V(4.3 + i * 0.62, 0, 3.6), V(4.42 + i * 0.62, 0.85, 3.7), 0), M.wood);
    b.add(boxGeo(V(4.25, 0.62, 3.62), V(8.15, 0.72, 3.68), 0), M.wood);
    // electric poles + wires
    for (const px of [-13, 13.5]) {
      b.add(cylBetween(V(px, 0, -3.5), V(px, 7.2, -3.5), 0.13), M.bark);
      b.add(boxGeo(V(px - 1.1, 6.7, -3.58), V(px + 1.1, 6.84, -3.42), 0), M.wood);
    }
    b.add(cylBetween(V(-13, 7.05, -3.5), V(13.5, 7.05, -3.5), 0.014), lam("wire", () => ({ color: "#2a2530" })));
    b.add(cylBetween(V(-13, 6.7, -3.5), V(13.5, 6.7, -3.5), 0.014), lam("wire", () => ({ color: "#2a2530" })));
    // motorbike silhouette prop (simple): wheels + body, parked right
    {
      const wheel = (x: number) => { const g = new THREE.TorusGeometry(0.3, 0.09, 8, 18); b.add(g, lam("tire", () => ({ color: "#26222c" })), new THREE.Matrix4().makeTranslation(x, 0.3, 3.1)); };
      wheel(6.9); wheel(8.15);
      b.add(boxGeo(V(7.15, 0.42, 2.98), V(8.0, 0.78, 3.22), 0), M.red);
      b.add(boxGeo(V(7.3, 0.78, 3.0), V(7.95, 0.92, 3.2), 0), lam("seat", () => ({ color: "#33313e" })));
      b.add(cylBetween(V(8.05, 0.55, 3.1), V(8.3, 1.12, 3.1), 0.045), M.bark);
    }
    b.build(R);

    // ---- dynamic hero pot ----
    this.pot = new THREE.Group();
    {
      const potMat = lam("heroPot", () => ({ color: "#c25a35" }));
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.24, 0.52, 14), potMat);
      body.position.y = 0.26; body.castShadow = true;
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.36, 0.11, 14), potMat);
      rim.position.y = 0.55; rim.castShadow = true;
      const soil = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.31, 0.05, 14), lam("soil", () => ({ color: "#5a4230" })));
      soil.position.y = 0.58;
      const leafMat = lam("leafB", () => ({ color: "#62ae4c" }));
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.4, 12, 9), leafMat);
      leaf.scale.set(1, 0.85, 1); leaf.position.y = 0.92; leaf.castShadow = true;
      const leaf2 = new THREE.Mesh(new THREE.SphereGeometry(0.28, 11, 8), lam("leafA", () => ({ color: "#4c9a37" })));
      leaf2.position.set(0.24, 1.12, 0.08); leaf2.castShadow = true;
      const flower = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), lam("paintPink", () => ({ color: "#e88bb0" })));
      flower.position.set(-0.2, 1.18, 0.18);
      this.pot.add(body, rim, soil, leaf, leaf2, flower);
      R.add(this.pot);
    }
    // ---- chromosome X props (big + small) ----
    const makeChromo = (s: number) => {
      const g = new THREE.Group();
      const matA = twoTone(new THREE.MeshPhongMaterial({ color: "#f28c28", specular: "#ffd9a8", shininess: 40 }), 0.2);
      const matB = twoTone(new THREE.MeshPhongMaterial({ color: "#7b5ac9", specular: "#c9b8ff", shininess: 40 }), 0.2);
      for (const [rot, mat] of [[0.62, matA], [-0.62, matB]] as const) {
        const cap = new THREE.Mesh(new THREE.CapsuleGeometry(0.34 * s, 2.5 * s, 6, 14), mat);
        cap.rotation.z = rot; cap.castShadow = true;
        g.add(cap);
      }
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.4 * s, 0.13 * s, 10, 20),
        twoTone(new THREE.MeshPhongMaterial({ color: "#ffd84a", specular: "#fff2b0", shininess: 50 }), 0.2));
      band.rotation.x = Math.PI / 2; band.castShadow = true;
      g.add(band);
      // glowing gene orbs orbiting the X + halo ring (gene spot reads instantly)
      const orbCols = ["#ffd84a", "#ff9a3c", "#c9b8ff", "#7fd4f2"];
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const orb = new THREE.Mesh(new THREE.SphereGeometry(0.17 * s, 12, 10),
          twoTone(new THREE.MeshPhongMaterial({ color: orbCols[i % 4], specular: "#ffffff", shininess: 60 }), 0.2));
        orb.position.set(Math.cos(a) * 1.85 * s, Math.sin(a) * 1.85 * s, 0.25 * s);
        g.add(orb);
      }
      const halo = new THREE.Mesh(new THREE.TorusGeometry(1.85 * s, 0.045 * s, 8, 48),
        twoTone(new THREE.MeshPhongMaterial({ color: "#ffd84a", specular: "#fff2b0", shininess: 50 }), 0.2));
      halo.position.z = 0.25 * s;
      g.add(halo);
      return g;
    };
    this.chromo = makeChromo(1);
    this.chromo.position.set(200, 2.35, -1.2);
    R.add(this.chromo);
    this.chromoSmall = makeChromo(0.45);
    this.chromoSmall.position.set(203.4, 1.25, -0.6);
    R.add(this.chromoSmall);
    // DNA-ish backdrop pillars on chromosome set
    {
      const b2 = new Batch();
      for (let i = 0; i < 6; i++) {
        const px = 193.5 + i * 2.6;
        b2.add(boxGeo(V(px, 0, -5.2), V(px + 0.55, 3.4 + (i % 3) * 0.7, -4.7), 0), [M.teal, M.pink, M.yellow][i % 3]);
      }
      b2.build(R);
    }
    // foreground leaf clumps
    for (const fg of FOREGROUND) {
      const g = new THREE.Group();
      const s = fg.s ?? 2.5;
      for (let i = 0; i < 5; i++) {
        const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.55, 10, 8), lam(i % 2 ? "leafB" : "leafA", () => ({ color: i % 2 ? "#62ae4c" : "#4c9a37" })));
        leaf.scale.set(1, 0.75, 1);
        leaf.position.set((hh(i, 31) - 0.5) * 1.4, 0.5 + hh(i, 32) * 0.9, (hh(i, 33) - 0.5) * 0.8);
        leaf.castShadow = true;
        g.add(leaf);
      }
      g.position.set(...fg.pos); g.scale.setScalar(s / 2.2); g.rotation.y = fg.yaw ?? 0;
      R.add(g);
      this.fgs.push({ o: g, a: fg.a, b: fg.b });
    }
  }

  private shotSun(id: number, s: ShotDef, L: LightPreset) {
    let v = this.sunCache.get(id);
    if (v) return v;
    let fx = 0, fz = 0;
    for (let f = s.a; f < s.b; f += 3) {
      const c = camAt(id, f), x = c.look[0] - c.pos[0], z = c.look[2] - c.pos[2], n = Math.hypot(x, z) || 1;
      fx += x / n; fz += z / n;
    }
    const n = Math.hypot(fx, fz) || 1; fx /= n; fz /= n;
    const az = THREE.MathUtils.degToRad(L.az), el = THREE.MathUtils.degToRad(L.el);
    const hx = fx * Math.cos(az) - fz * Math.sin(az), hz = fz * Math.cos(az) + fx * Math.sin(az);
    v = new THREE.Vector3(hx * Math.cos(el), Math.sin(el), hz * Math.cos(el)).normalize();
    this.sunCache.set(id, v);
    return v;
  }
  private actor(i: number) { while (this.actors.length <= i) this.actors.push(new Actor(this.root)); return this.actors[i]; }
  private fx(i: number) { while (this.fxs.length <= i) this.fxs.push(new Fx(this.root)); return this.fxs[i]; }

  update(id: number, f: number, cam: THREE.PerspectiveCamera, scene: THREE.Scene) {
    const t = f / FPS, s = SHOTS[id - 1], L = LIGHTS[s.light];
    const c = camAt(id, f);
    cam.position.set(...c.pos); cam.up.set(0, 1, 0); cam.lookAt(...c.look); cam.rotateZ(c.roll);
    cam.fov = c.fov; cam.near = 0.2; cam.far = 1500; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    const focus = V(...c.look), dist = cam.position.distanceTo(focus);
    cam.layers.enable(NOINK);
    const K = LOOK[s.light], sunDir = this.shotSun(id, s, L);
    this.hemi.color.set(L.sky); this.hemi.groundColor.set(L.ground); this.hemi.intensity = L.hemiI;
    this.sun.color.set(L.sunCol); this.sun.intensity = L.sunI;
    let Rr = THREE.MathUtils.clamp(dist * 1.15 + 7, 12, 95);
    if (s.light === "golden") Rr = Math.max(Rr, 30);
    this.sun.position.copy(focus).addScaledVector(sunDir, 220); this.sun.target.position.copy(focus);
    const sc = this.sun.shadow.camera;
    sc.left = -Rr; sc.right = Rr; sc.top = Rr; sc.bottom = -Rr; sc.near = 20; sc.far = 480; sc.updateProjectionMatrix();
    this.sun.shadow.bias = L.bias; this.sun.shadow.normalBias = L.normalBias * (Rr / 12);
    this.fill.intensity = 0;
    TONE.uLitCol.value.set(...L.lit); TONE.uShadeCol.value.set(...L.shade); TONE.uShadeLift.value.set(...L.lift);
    TONE.uLambert.value = L.lambert; TONE.uSideK.value = L.sideK; TONE.uTerm.value = L.term; TONE.uBounce.value.set(...LOOK[s.light].bounce); TONE.uSat.value = LOOK[s.light].sat;
    CHAR.uCharTint.value.set(...L.charTint); CHAR.uCharShade.value = L.charShade; CHAR.uGrad.value = L.charGrad;
    CHAR.uBodyGrad.value = L.bodyGrad; CHAR.uSideTint.value.set(...L.sideTint);
    const su = this.skyMat.uniforms;
    K.sky.c.forEach((h, i) => untone(h, su["c" + i].value));
    const e = K.sky.e.map((deg) => THREE.MathUtils.degToRad(deg));
    su.e.value.set(e[1], e[2], e[3], e[4]);
    this.sky.position.copy(cam.position);
    untone(L.fog, this.fog.color); this.fog.near = L.fogNear; this.fog.far = L.fogFar;
    scene.fog = this.fog; scene.background = null;
    const golden = s.light === "golden";
    this.sunDisc.visible = golden; this.sunHalo.visible = golden;
    if (golden) {
      this.sunDisc.position.copy(cam.position).addScaledVector(sunDir, 900);
      this.sunDisc.scale.setScalar(2 * 900 * Math.tan(THREE.MathUtils.degToRad(1.7)));
      this.sunHalo.position.copy(this.sunDisc.position); this.sunHalo.scale.setScalar(2 * 900 * Math.tan(THREE.MathUtils.degToRad(24)));
      (this.sunHalo.material as THREE.SpriteMaterial).color.set(L.sunDisc).multiplyScalar(1.3);
    }
    for (let i = 0; i < this.clouds.length; i++) {
      const m = this.clouds[i], mat = m.material as THREE.MeshBasicMaterial;
      m.lookAt(cam.position.x, m.position.y, cam.position.z);
      mat.map = this.cloudMaps[s.light][i % 4];
    }
    for (const g of this.fgs) g.o.visible = f >= g.a && f < g.b && g.a < s.b && g.b > s.a;
    // hero pot pose (falls in shots 2 and 9, upright otherwise)
    const pot = potAt(id, t);
    this.pot.position.set(pot.x, pot.y, pot.z); this.pot.scale.setScalar(0.6);
    this.pot.rotation.set(0, 0.4, pot.rot);
    // chromosome props only on analogy set shots, gentle bob/spin
    const showChromo = id === 4 || id === 5;
    this.chromo.visible = showChromo; this.chromoSmall.visible = id === 5;
    if (showChromo) {
      this.chromo.position.y = 2.35 + 0.12 * Math.sin(t * 1.6);
      this.chromo.rotation.y = 0.35 * Math.sin(t * 0.7);
      this.chromoSmall.position.y = 1.25 + 0.09 * Math.sin(t * 1.9 + 1);
      this.chromoSmall.rotation.y = -0.4 * Math.sin(t * 0.8);
    }
    // ---- cast + effects ----
    const right = V(0, 0, 0).setFromMatrixColumn(cam.matrixWorld, 0);
    const st = stage(id, t, { pos: cam.position, right, sun: sunDir });
    this.frustum.setFromProjectionMatrix(this.m4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    let ai = 0;
    const used: Actor[] = [];
    for (const p of st.places) {
      const sc2 = p.scale ?? 1;
      if (!this.frustum.intersectsSphere(this.sph.set(this.v.set(p.x, p.y + 1.1 * sc2, p.z), 3.5))) continue;
      const a = this.actor(ai++);
      const [w, h, k] = p.size ?? [300, 500, 0.5];
      a.r = this.pool.req(p.key, w, h, k, p.draw);
      a.mesh.visible = true;
      a.mesh.position.set(p.x, p.y, p.z);
      a.mesh.rotation.set(0, p.yaw ?? Math.atan2(cam.position.x - p.x, cam.position.z - p.z), p.roll ?? 0);
      a.mesh.scale.set(p.mirror ? -sc2 : sc2, sc2, sc2);
      a.mesh.castShadow = L.actorShadow;
      used.push(a);
    }
    for (let i = ai; i < this.actors.length; i++) this.actors[i].mesh.visible = false;
    let fi2 = 0;
    const fused: Fx[] = [];
    for (const p of st.fx) {
      if (!this.frustum.intersectsSphere(this.sph.set(this.v.set(p.x, p.y, p.z), Math.max(p.w, p.h)))) continue;
      const e2 = this.fx(fi2++);
      e2.r = this.pool.req(p.key, p.cw, p.ch, 1, p.draw);
      e2.use(!!p.soft);
      e2.mesh.visible = true;
      e2.mesh.position.set(p.x, p.y, p.z);
      if (p.flat) e2.mesh.rotation.set(-Math.PI / 2, 0, p.rot ?? 0);
      else { e2.mesh.quaternion.copy(cam.quaternion); e2.mesh.rotateZ(p.rot ?? 0); }
      e2.mesh.scale.set(p.w, p.h, 1);
      fused.push(e2);
    }
    for (let i = fi2; i < this.fxs.length; i++) this.fxs[i].mesh.visible = false;
    this.pool.flush();
    for (const a of used) a.bind();
    for (const e2 of fused) e2.bind();
    return focus;
  }
}
