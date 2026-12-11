// The whole place as one three.js scene: Sungai Kampar at Teluk Meranti — funnel muara, stilt village,
// dermaga, bakau/nipah/kelapa banks, the Bono tidal-bore wall, fishing boats, surfer, kitchen analogy set,
// full moon. Sky/light/water/cloud treatment follows the template world (lights.ts LOOK, painted textures,
// two-tone shading); update(id, f, camera) poses everything for shot `id` at frame f.
import * as THREE from "three";
import { Batch, Strand, boxGeo, quad, tri, V, lam, Kit } from "./build";
import { beam, bed, rep, ctex, planksHD, beamHD, grassHD, roofHD, facadeHD, waterNear, waterFar, cloudHD } from "./paint";
import { LIGHTS, LOOK, LightPreset } from "./lights";
import { TONE, CHAR, LFB, twoTone, untone } from "./shade";
import { NOINK } from "./ink";
import { Pool, Actor, Fx, stage } from "./cast";
import { FPS, D0, SHOTS, camAt, V3, smooth, clamp01, FOREGROUND, ShotDef, halfW, bonoAt, boatAt, surferAt } from "./story";

/** no Kenney GLB kit in this project: vegetation/props are built procedurally in build batches below */
export const loadKit = () => Promise.resolve({} as Kit);

const hh = (i: number, s = 0) => { const v = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return v - Math.floor(v); };
const beamBetween = (a: THREE.Vector3, b: THREE.Vector3, th: number) => {
  const g = new THREE.BoxGeometry(th, a.distanceTo(b), th);
  const m = new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5),
    new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize()), V(1, 1, 1));
  return g.applyMatrix4(m);
};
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
const moonTex = () => ctex("moon", 256, 256, (g, r) => {
  g.fillStyle = "#fff6dc"; g.beginPath(); g.arc(128, 128, 112, 0, 7); g.fill();
  g.fillStyle = "rgba(214,196,160,0.55)";
  for (let i = 0; i < 26; i++) { const a = r() * 7, d = r() * 88; g.beginPath(); g.arc(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, 5 + r() * 15, 0, 7); g.fill(); }
});
/** horizontal quad facing up at height y covering x0..x1, z0..z1 (z0 < z1) */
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
  private WU: Record<string, THREE.IUniform>;
  private sunDisc: THREE.Sprite; private sunHalo: THREE.Sprite;
  private moon: THREE.Sprite; private moonHalo: THREE.Sprite; private stars: THREE.Points;
  private sunCache = new Map<number, THREE.Vector3>();
  private cloudMaps: Record<"day" | "golden", THREE.Texture[]>;
  private clouds: THREE.Mesh[] = [];
  private fgs: { o: THREE.Object3D; a: number; b: number }[] = [];
  private wave: THREE.Mesh; private wavePos: Float32Array; private foam: THREE.InstancedMesh;
  private crestFoam: THREE.Mesh; private crestFoamPos: Float32Array; private toeFoam: THREE.Mesh; private toeFoamPos: Float32Array;
  private moonGlitter: THREE.Mesh;
  private heroBoat: THREE.Group; private board: THREE.Mesh;
  private mooredBoats: { g: THREE.Group; x: number; z: number; yaw: number }[] = [];
  private stream: THREE.Mesh; private puddle: THREE.Mesh; private jug: THREE.Group;
  private frustum = new THREE.Frustum();
  private m4 = new THREE.Matrix4(); private v = new THREE.Vector3(); private sph = new THREE.Sphere();

  constructor(_kit: Kit) {
    const R = this.root, M: Mats = {};
    // ---- sky + light (template treatment) ----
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
    this.sunHalo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex(), color: new THREE.Color(1, 1, 1), fog: false, depthWrite: false, depthTest: true,
      transparent: true, blending: THREE.AdditiveBlending }));
    this.sunDisc.renderOrder = -0.5; this.sunHalo.renderOrder = 5;
    this.moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: moonTex(), color: new THREE.Color(2.6, 2.45, 2.1), fog: false, depthWrite: false }));
    this.moonHalo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex(), color: new THREE.Color(0.85, 0.8, 0.65), fog: false, depthWrite: false,
      transparent: true, blending: THREE.AdditiveBlending }));
    this.moon.renderOrder = -0.5; this.moonHalo.renderOrder = 5;
    for (const m of [this.sunDisc, this.sunHalo, this.moon, this.moonHalo]) { m.frustumCulled = false; m.layers.set(NOINK); R.add(m); }
    { // stars for the golden/moon beats
      const n = 420, pos = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { const a = hh(i, 31) * Math.PI * 2, e = 0.18 + hh(i, 32) * 1.2, d = 980;
        pos.set([Math.cos(a) * Math.cos(e) * d, Math.sin(e) * d, Math.sin(a) * Math.cos(e) * d], i * 3); }
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      this.stars = new THREE.Points(g, new THREE.PointsMaterial({ color: "#fff4d6", size: 3.2, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.85, depthWrite: false }));
      this.stars.frustumCulled = false; this.stars.layers.set(NOINK); R.add(this.stars);
    }
    this.hemi = new THREE.HemisphereLight("#cfe6ff", "#6c5c8c", 1.1);
    this.sun = new THREE.DirectionalLight("#fff0d6", 2.6);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(4096, 4096); // template value, restored for the improvement round / GitHub final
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

    // ---- materials (painted, two-tone) ----
    M.grass = lam("grassBono", () => ({ map: grassHD(), side: THREE.DoubleSide }));
    M.mud = lam("mud", () => ({ color: "#8a6a4a" }));
    M.sand = lam("sand", () => ({ color: "#e2c992" }));
    M.wood = lam("wood", () => ({ map: beam() }));
    M.plank = lam("planksHD", () => ({ map: planksHD() }));
    M.beamHD = lam("beamHD", () => ({ map: beamHD() }));
    M.bed = lam("bed", () => ({ map: bed() }));
    M.leaf1 = lam("leafA", () => ({ color: "#4c9a37" }));
    M.leaf2 = lam("leafB", () => ({ color: "#62ae4c" }));
    M.leaf3 = lam("leafC", () => ({ color: "#3f8f3c" }));
    M.bark = lam("barkHD", () => ({ color: "#8f5d3b" }));
    M.frond = lam("frond", () => ({ color: "#4fae4a", side: THREE.DoubleSide }));
    M.hill = lam("hill", () => ({ color: "#5d9a5e" }));
    M.hillFar = lam("hillFar", () => ({ color: "#6f9a8a" }));
    M.white = lam("paintWhite", () => ({ color: "#f7f1e1" }));
    M.cream = lam("paintCream", () => ({ color: "#f2dfba" }));
    M.teal = lam("paintTeal", () => ({ color: "#2f8a8a" }));
    M.red = lam("paintRed", () => ({ color: "#c23b2e" }));
    M.blue = lam("paintBlue", () => ({ color: "#2f5f9a" }));
    M.yellow = lam("paintYellow", () => ({ color: "#e8b93a" }));
    M.metal = twoTone(new THREE.MeshPhongMaterial({ color: "#9aa4ae", specular: "#c8d2da", shininess: 55 }), 0.15);
    M.roofRust = lam("roof#8a4a34", () => ({ map: roofHD("#8a4a34"), side: THREE.DoubleSide }));
    M.roofZinc = lam("roof#8f97a8", () => ({ map: roofHD("#8f97a8", true), side: THREE.DoubleSide }));
    M.roofThatch = lam("roof#9a7a44", () => ({ map: roofHD("#9a7a44"), side: THREE.DoubleSide }));

    const b = new Batch();
    // ---- banks: grass strips following the funnel, mud at the waterline, river bed ----
    const ZS: number[] = []; for (let z = -110; z <= 130; z += 5) ZS.push(z);
    const edgeW = (z: number, sd: number) => halfW(z) + 0.85 * Math.sin(z * 0.23 + sd * 1.7) + 0.55 * Math.sin(z * 0.061 + sd * 3.1);
    const bankY = (z: number, sd: number) => D0 + 0.22 * Math.sin(z * 0.17 + sd * 2.3) + 0.12 * Math.sin(z * 0.53 + sd);
    for (const sd of [-1, 1]) {
      for (let i = 0; i < ZS.length - 1; i++) {
        const z0 = ZS[i], z1 = ZS[i + 1], w0 = edgeW(z0, sd), w1 = edgeW(z1, sd);
        const y0 = bankY(z0, sd), y1 = bankY(z1, sd);
        // mud slope water -> bank (wavy waterline, not a straight slab)
        b.add(quad(V(sd * (w0 - 2.2), -0.55, z0), V(sd * (w1 - 2.2), -0.55, z1), V(sd * (w1 + 2.4), y1, z1), V(sd * (w0 + 2.4), y0, z0), 6, 2), i % 3 ? M.mud : M.sand);
        // grass bank out to the horizon, gently undulating
        const g = quad(V(sd * (w0 + 2.4), y0, z0), V(sd * (w1 + 2.4), y1, z1), V(sd * 95, D0 + 2.2, z1), V(sd * 95, D0 + 2.2, z0), 120, 3);
        b.add(sd < 0 ? g : quad(V(sd * (w1 + 2.4), y1, z1), V(sd * (w0 + 2.4), y0, z0), V(sd * 95, D0 + 2.2, z0), V(sd * 95, D0 + 2.2, z1), 120, 3), M.grass);
      }
    }
    // sand/mud patches + reed tufts along both waterlines
    for (let i = 0; i < 46; i++) {
      const sd = i % 2 ? 1 : -1, z = -92 + i * 4.6 + hh(i, 71) * 3, w = edgeW(z, sd);
      const g = new THREE.CircleGeometry(1.1 + hh(i, 72) * 1.7, 12); g.rotateX(-Math.PI / 2); g.scale(1, 1, 0.55);
      b.add(g, i % 3 ? M.sand : M.mud, new THREE.Matrix4().makeTranslation(sd * (w - 0.4), 0.06, z));
    }
    // distant tree line so the bank never ends in a slab edge
    for (let i = 0; i < 64; i++) {
      const sd = i % 2 ? 1 : -1, z = -105 + Math.floor(i / 2) * 7.4 + hh(i, 73) * 4;
      const x = sd * (halfW(z) + 20 + hh(i, 74) * 30), r = 2.1 + hh(i, 75) * 2.0;
      const g = new THREE.SphereGeometry(r, 12, 9); g.scale(1, 0.78, 1);
      b.add(g, [M.leaf3, M.hill, M.leaf1, M.leaf3][i % 4],
        new THREE.Matrix4().makeTranslation(x, D0 + r * 0.55, z));
      b.add(cylBetween(V(x, D0 - 0.5, z), V(x, D0 + r * 0.5, z), 0.22), M.bark);
    }
    b.add(quadUp(-60, 60, -120, 160, 30, 70, -1.2), M.bed);
    // distant hills
    for (const [x, z, r, h, far] of [[-150, 60, 90, 26, 1], [160, 30, 100, 30, 1], [-120, -110, 80, 22, 0], [130, -120, 90, 24, 0], [0, -190, 130, 30, 1], [-190, -30, 90, 20, 1], [200, 110, 110, 26, 1]] as const) {
      const g = new THREE.SphereGeometry(r, 20, 12); g.scale(1, h / r, 0.7);
      b.add(g, far ? M.hillFar : M.hill, new THREE.Matrix4().makeTranslation(x, D0 - 2, z));
    }

    // ---- village Teluk Meranti (west bank) ----
    const houseCols: [string, string][] = [["#f2dfba", "#2f8a8a"], ["#f7e8d0", "#c23b2e"], ["#e8d9b8", "#2f5f9a"], ["#f2e2c8", "#5d9a3a"], ["#efe0cc", "#b5653f"], ["#e6dbc2", "#7b5ac9"]];
    const roofs = [M.roofRust, M.roofZinc, M.roofThatch];
    const stiltHouse = (x: number, z: number, yaw: number, w: number, d: number, h: number, si: number) => {
      const m = new THREE.Matrix4().compose(V(x, 0, z), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), yaw), V(1, 1, 1));
      const put = (g: THREE.BufferGeometry, mat: THREE.Material) => b.add(g, mat, m);
      for (const sx of [-1, 1]) for (const sz of [-1, 1])
        put(cylBetween(V(sx * (w / 2 - 0.3), -0.4, sz * (d / 2 - 0.3)), V(sx * (w / 2 - 0.3), D0 + 1.1, sz * (d / 2 - 0.3)), 0.14), M.bark);
      put(boxGeo(V(-w / 2 - 0.3, D0 + 1.0, -d / 2 - 0.3), V(w / 2 + 0.3, D0 + 1.25, d / 2 + 0.3), 2), M.plank); // floor deck
      const [wall, shut] = houseCols[si % houseCols.length];
      const facade = lam(`facadeBono${si % 6}`, () => ({ map: facadeHD(`bono${si % 6}`, w, h, { wall, shutter: shut, door: true }) }));
      put(quad(V(-w / 2, D0 + 1.25, d / 2), V(w / 2, D0 + 1.25, d / 2), V(w / 2, D0 + 1.25 + h, d / 2), V(-w / 2, D0 + 1.25 + h, d / 2)), facade);
      put(boxGeo(V(-w / 2, D0 + 1.25, -d / 2), V(w / 2, D0 + 1.25 + h, d / 2 - 0.05), 2.5), M.beamHD);
      const ry = D0 + 1.25 + h, rh = 1.5 + (si % 3) * 0.35;
      put(quad(V(-w / 2 - 0.7, ry, d / 2 + 0.7), V(w / 2 + 0.7, ry, d / 2 + 0.7), V(w / 2 + 0.7, ry + rh, 0), V(-w / 2 - 0.7, ry + rh, 0), 3, 1.2), roofs[si % 3]);
      put(quad(V(w / 2 + 0.7, ry, -d / 2 - 0.7), V(-w / 2 - 0.7, ry, -d / 2 - 0.7), V(-w / 2 - 0.7, ry + rh, 0), V(w / 2 + 0.7, ry + rh, 0), 3, 1.2), roofs[si % 3]);
      put(tri(V(-w / 2, ry, -d / 2), V(-w / 2, ry, d / 2), V(-w / 2, ry + rh, 0)), M.cream);
      put(tri(V(w / 2, ry, d / 2), V(w / 2, ry, -d / 2), V(w / 2, ry + rh, 0)), M.cream);
      // porch rail + steps down to the bank
      put(boxGeo(V(-w / 2 - 0.3, D0 + 2.0, d / 2 + 0.22), V(w / 2 + 0.3, D0 + 2.12, d / 2 + 0.34), 0), M.wood);
      for (let sIdx = 0; sIdx < 4; sIdx++)
        put(boxGeo(V(-0.55, D0 + 0.25 + sIdx * 0.28, d / 2 + 1.5 - sIdx * 0.32), V(0.55, D0 + 0.37 + sIdx * 0.28, d / 2 + 1.82 - sIdx * 0.32), 0), M.plank);
    };
    const houses: [number, number, number, number, number, number][] = [
      [-19, -14, 1.35, 6.5, 5, 3.1], [-20.5, -5, 1.5, 7, 5.5, 3.4], [-19.5, 4.5, 1.42, 6, 5, 3.0],
      [-21, 13, 1.55, 7.5, 6, 3.6], [-26, -10, 1.3, 7, 5.5, 3.3], [-27, 0, 1.48, 8, 6, 3.8],
      [-26.5, 10, 1.4, 6.5, 5, 3.2], [-20, -23, 1.45, 6, 5, 3.0], [-25, -19, 1.35, 7, 5.5, 3.5],
      [-30, -27, 1.5, 7.5, 6, 3.6], [-31, 17, 1.42, 7, 5.5, 3.3], [19, -18, -1.4, 6.5, 5, 3.1],
      [21, 22, -1.5, 7, 5.5, 3.4], [24, 34, -1.45, 7.5, 6, 3.6], [-23, 26, 1.5, 6.5, 5, 3.2],
      [-19, 21, 1.48, 6, 5, 3.0], [-28, -15, 1.42, 7, 5.5, 3.4], [-33, 4, 1.5, 8, 6, 3.7],
      [20, -28, -1.45, 6.5, 5, 3.2], [26, -8, -1.5, 7.5, 6, 3.5], [19.5, 12, -1.42, 6, 5, 3.0],
      [-24, 38, 1.45, 7, 5.5, 3.4], [28, 24, -1.48, 7, 5.5, 3.3], [-34, -24, 1.4, 7.5, 6, 3.6],
    ];
    houses.forEach(([x, z, yaw, w, d, h], i) => stiltHouse(x, z, yaw, w, d, h, i));
    // warung with striped awning near the dermaga
    {
      const awn = lam("awning", () => ({ map: ctex("awning", 256, 256, (g) => {
        for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? "#f7f1e1" : "#c23b2e"; g.fillRect(i * 32, 0, 32, 256); }
      }), side: THREE.DoubleSide }));
      b.add(boxGeo(V(-15.6, D0, -11.5), V(-12.4, D0 + 2.5, -8.3), 2), M.beamHD);
      b.add(quad(V(-16.1, D0 + 2.9, -7.6), V(-11.9, D0 + 2.9, -7.6), V(-12.4, D0 + 3.7, -11.9), V(-15.6, D0 + 3.7, -11.9), 2, 1), awn);
      b.add(boxGeo(V(-15.2, D0 + 0.9, -8.15), V(-12.8, D0 + 1.05, -7.75), 0), M.plank); // counter
      const jarCols = [M.red, M.yellow, M.teal, M.blue, M.white];
      jarCols.forEach((jm, i) => {
        const g = new THREE.CylinderGeometry(0.16, 0.16, 0.42, 10);
        b.add(g, jm, new THREE.Matrix4().makeTranslation(-14.9 + i * 0.55, D0 + 1.26, -7.95));
      });
    }
    // dermaga: plank deck on posts over the water, crates, barrels, keranjang
    b.add(boxGeo(V(-11.4, D0 + 0.02, -10), V(-6.4, D0 + 0.17, 5), 2), M.plank);
    for (let z = -9.5; z <= 4.6; z += 2.35) for (const x of [-11.1, -6.7])
      b.add(cylBetween(V(x, -0.6, z), V(x, D0 + 0.05, z), 0.13), M.bark);
    for (const [x, z, s] of [[-10.6, -8.8, 0.8], [-10.5, 3.8, 0.7], [-7.2, -9.2, 0.65], [-10.8, 0.5, 0.6]] as const)
      b.add(boxGeo(V(x - s / 2, D0 + 0.17, z - s / 2), V(x + s / 2, D0 + 0.17 + s, z + s / 2), 0), M.beamHD);
    for (const [x, z] of [[-7.1, 4.3], [-7.8, 4.5], [-10.9, -6.4]] as const) {
      const g = new THREE.CylinderGeometry(0.34, 0.38, 0.85, 12);
      b.add(g, M.blue, new THREE.Matrix4().makeTranslation(x, D0 + 0.6, z));
    }
    for (const [x, z, s2] of [[-10.7, -4.2, 0.55], [-7.0, 1.8, 0.5], [-10.9, 4.6, 0.62], [-7.3, -6.8, 0.48]] as const)
      b.add(boxGeo(V(x - s2 / 2, D0 + 0.17, z - s2 / 2), V(x + s2 / 2, D0 + 0.17 + s2, z + s2 / 2), 0), M.plank);
    for (const [x, z] of [[-6.9, -8.6], [-6.9, 4.4]] as const) { // dermaga lamps
      b.add(cylBetween(V(x, D0, z), V(x, D0 + 3.1, z), 0.07), M.bark);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 10),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(3.0, 2.2, 1.15), fog: false }));
      bulb.position.set(x, D0 + 3.25, z); bulb.layers.set(NOINK); R.add(bulb);
      const cap = new THREE.ConeGeometry(0.34, 0.26, 12, 1, true);
      b.add(cap, M.teal, new THREE.Matrix4().makeTranslation(x, D0 + 3.48, z));
    }
    // jemuran (clothes line) + tiang listrik with sagging wires
    const clothCols = [M.red, M.yellow, M.teal, M.white, M.blue];
    for (const [x, z, yaw] of [[-14.5, -3, 0.4], [-15, 7.5, -0.3]] as const) {
      const dx = Math.cos(yaw) * 2.2, dz = Math.sin(yaw) * 2.2;
      b.add(cylBetween(V(x - dx, D0, z - dz), V(x - dx, D0 + 2.3, z - dz), 0.06), M.bark);
      b.add(cylBetween(V(x + dx, D0, z + dz), V(x + dx, D0 + 2.3, z + dz), 0.06), M.bark);
      b.add(cylBetween(V(x - dx, D0 + 2.25, z - dz), V(x + dx, D0 + 2.25, z + dz), 0.02), M.white);
      for (let i = 0; i < 5; i++) {
        const u = -0.8 + i * 0.4, cx = x + dx * u, cz = z + dz * u;
        const g = new THREE.PlaneGeometry(0.75, 0.95, 4, 1);
        const p = g.attributes.position as THREE.BufferAttribute;
        for (let k = 0; k < p.count; k++) p.setZ(k, 0.08 * Math.sin(p.getX(k) * 6 + i));
        g.computeVertexNormals();
        b.add(g, clothCols[i], new THREE.Matrix4().compose(V(cx, D0 + 1.75, cz),
          new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), -yaw + Math.PI / 2), V(1, 1, 1)));
      }
    }
    const poleTops: V3[] = [];
    for (let i = 0; i < 5; i++) {
      const x = -16.5, z = -24 + i * 13;
      b.add(cylBetween(V(x, D0, z), V(x, D0 + 7.2, z), 0.13, 0.1), M.bark);
      b.add(boxGeo(V(x - 1.1, D0 + 6.7, z - 0.07), V(x + 1.1, D0 + 6.85, z + 0.07), 0), M.wood);
      poleTops.push([x, D0 + 6.8, z]);
    }
    // ---- vegetation: bakau (mangrove), kelapa, nipah ----
    const bakau = (x: number, z: number, h: number, seed: number) => {
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 + seed;
        b.add(cylBetween(V(x + Math.cos(a) * 0.9, -0.4, z + Math.sin(a) * 0.9), V(x, h * 0.42, z), 0.07, 0.1), M.bark);
      }
      b.add(cylBetween(V(x, h * 0.35, z), V(x + 0.3 * Math.sin(seed * 7), h * 0.72, z), 0.16, 0.1), M.bark);
      const leaf = [M.leaf1, M.leaf2, M.leaf3][seed % 3];
      for (let i = 0; i < 4; i++) {
        const r = h * (0.3 - i * 0.035), a = seed * 3 + i * 1.7;
        const g = new THREE.SphereGeometry(r, 14, 10); g.scale(1, 0.72, 1);
        b.add(g, leaf, new THREE.Matrix4().makeTranslation(x + Math.cos(a) * h * 0.16, h * (0.78 + (i % 2) * 0.1), z + Math.sin(a) * h * 0.16));
      }
    };
    const kelapa = (x: number, z: number, h: number, lean: number, seed: number) => {
      let p = V(x, D0 - 0.3, z);
      for (let i = 0; i < 4; i++) {
        const q = V(x + lean * (i + 1) * (i + 1) * 0.14, D0 - 0.3 + (h / 4) * (i + 1), z + 0.2 * Math.sin(seed + i));
        b.add(cylBetween(p, q, 0.17 - i * 0.025, 0.145 - i * 0.025), M.bark); p = q;
      }
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + seed;
        const g = new THREE.PlaneGeometry(2.9, 0.55, 6, 1);
        const pp = g.attributes.position as THREE.BufferAttribute;
        for (let k = 0; k < pp.count; k++) { const u = (pp.getX(k) + 1.45) / 2.9; pp.setY(k, pp.getY(k) * (1 - u * 0.7) - u * u * 1.05); }
        g.computeVertexNormals();
        const m = new THREE.Matrix4().compose(V(p.x + Math.cos(a) * 1.35, p.y + 0.25, p.z + Math.sin(a) * 1.35),
          new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -a, 0.32, "YXZ")), V(1, 1, 1));
        b.add(g, M.frond, m);
      }
      for (let i = 0; i < 3; i++) {
        const g = new THREE.SphereGeometry(0.19, 10, 8);
        b.add(g, M.yellow, new THREE.Matrix4().makeTranslation(p.x + 0.25 * Math.cos(i * 2.1), p.y - 0.15, p.z + 0.25 * Math.sin(i * 2.1)));
      }
    };
    const nipah = (x: number, z: number, h: number, seed: number, into?: Batch) => {
      const bb = into ?? b;
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2 + seed, tilt = 0.45 + hh(seed * 10 + i, 3) * 0.4;
        const g = new THREE.PlaneGeometry(0.42, h, 1, 5);
        const pp = g.attributes.position as THREE.BufferAttribute;
        for (let k = 0; k < pp.count; k++) { const u = (pp.getY(k) + h / 2) / h; pp.setX(k, pp.getX(k) * (1 - u * 0.75)); pp.setZ(k, -u * u * h * 0.28); }
        g.computeVertexNormals(); g.translate(0, h / 2, 0);
        const m = new THREE.Matrix4().compose(V(x, -0.3, z),
          new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, a, 0, "YXZ")), V(1, 1, 1));
        bb.add(g, M.frond, m);
      }
    };
    let vi = 0;
    for (let z = -82; z <= 100; z += 5) {
      const w = halfW(z);
      if (hh(vi, 41) > 0.12) bakau(w + 1.6 + hh(vi, 42) * 3, z + hh(vi, 43) * 4, 4.6 + hh(vi, 44) * 2.6, vi);
      if (z < -26 || z > 20) { if (hh(vi, 45) > 0.35) bakau(-(w + 1.8 + hh(vi, 46) * 3), z + hh(vi, 47) * 4, 4.4 + hh(vi, 48) * 2.4, vi + 50); }
      if (hh(vi, 49) > 0.3) nipah(w - 0.6, z + 3, 2.6 + hh(vi, 50), vi);
      if (hh(vi, 51) > 0.35) nipah(-(w - 0.6), z - 2, 2.4 + hh(vi, 52), vi + 80);
      vi++;
    }
    for (const [x, z, h, lean] of [[-15, -17, 8.5, 1], [-14, 11, 9.5, 1.2], [-17, 20, 8, 0.8], [15.5, -8, 9, -1], [17, 8, 8.5, -1.1], [20, 40, 10, -0.9], [-18, 34, 9, 1], [14, -30, 8, -0.8], [-15.5, -32, 9.5, 1.1], [-13.5, 2, 8, 1.3], [16, 18, 9, -1.2], [-16, -42, 9, 1], [18, -40, 8.5, -0.9], [-19, 46, 9.5, 1.1], [15, 52, 8, -1]] as const)
      kelapa(x, z, h, lean, x * 0.37 + z);
    // foreground nipah clumps (toggled per shot)
    for (const fg of FOREGROUND) {
      const fb = new Batch();
      nipah(fg.pos[0], fg.pos[2], fg.s ?? 3, fg.a, fb);
      const grp = new THREE.Group(); fb.build(grp, false); grp.visible = false;
      this.fgs.push({ o: grp, a: fg.a, b: fg.b }); R.add(grp);
    }
    // ---- kitchen set (x = 200): dinding, lantai papan, meja, rak toples, jendela, lampu ----
    {
      const K = 200;
      const wallM = lam("kitchenWall", () => ({ side: THREE.DoubleSide, map: ctex("kitchenWall", 512, 512, (g, r) => {
        g.fillStyle = "#f2dfba"; g.fillRect(0, 0, 512, 512);
        g.fillStyle = "rgba(194,90,122,0.5)";
        for (let y = 32; y < 512; y += 86) for (let x = 32; x < 512; x += 86) { g.beginPath(); g.arc(x + (r() - 0.5) * 8, y, 7, 0, 7); g.fill(); }
      }) }));
      b.add(quadUp(K - 4.6, K + 4.6, -3.4, 3.2, 4, 3, 0), M.plank);
      b.add(quad(V(K - 4.6, 0, 3.2), V(K + 4.6, 0, 3.2), V(K + 4.6, 9.5, 3.2), V(K - 4.6, 9.5, 3.2), 3, 3.2), wallM);
      b.add(quad(V(K + 4.6, 0, 3.2), V(K + 4.6, 0, -3.4), V(K + 4.6, 9.5, -3.4), V(K + 4.6, 9.5, 3.2), 2.2, 3.2), wallM);
      b.add(quad(V(K - 4.6, 0, -3.4), V(K - 4.6, 0, 3.2), V(K - 4.6, 9.5, 3.2), V(K - 4.6, 9.5, -3.4), 2.2, 3.2), wallM);
      for (const bx of [-3, -1, 1, 3]) b.add(boxGeo(V(K + bx - 0.09, 4.32, 2.6), V(K + bx + 0.09, 4.48, 3.2), 0), M.wood);
      // wainscot strip + skirting so the wall reads as a room, not a backdrop
      b.add(boxGeo(V(K - 4.6, 0, 3.05), V(K + 4.6, 1.05, 3.18), 3), M.teal);
      b.add(boxGeo(V(K - 4.6, 1.05, 3.02), V(K + 4.6, 1.16, 3.18), 0), M.wood);
      // window with golden glow + frame
      const glow = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.9),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.55, 0.85), fog: false }));
      glow.position.set(K + 2.6, 2.7, 3.16); glow.rotation.y = Math.PI; glow.layers.set(NOINK); R.add(glow);
      b.add(boxGeo(V(K + 1.68, 1.68, 3.08), V(K + 3.52, 3.72, 3.18), 0), M.wood);
      b.add(boxGeo(V(K + 2.54, 1.75, 3.02), V(K + 2.66, 3.65, 3.1), 0), M.wood);
      b.add(boxGeo(V(K + 1.75, 2.64, 3.02), V(K + 3.45, 2.76, 3.1), 0), M.wood);
      // table + bench + rug
      b.add(boxGeo(V(K - 1.5, 1.0, -0.75), V(K + 1.6, 1.12, 0.95), 1.5), M.plank);
      for (const sx of [-1, 1]) for (const sz of [-1, 1])
        b.add(boxGeo(V(K + sx * 1.35 - 0.07, 0, 0.1 + sz * 0.72 - 0.07), V(K + sx * 1.35 + 0.07, 1.0, 0.1 + sz * 0.72 + 0.07), 0), M.wood);
      b.add(quadUp(K - 2.3, K + 2.3, -1.7, 1.9, 1, 1, 0.02), lam("rug", () => ({ color: "#b84a5a" })));
      // shelf with jars on the back wall
      b.add(boxGeo(V(K - 4.2, 2.55, 2.82), V(K - 0.6, 2.66, 3.14), 0), M.plank);
      b.add(boxGeo(V(K - 4.2, 3.35, 2.82), V(K - 0.6, 3.46, 3.14), 0), M.plank);
      const jarCols2 = [M.red, M.yellow, M.teal, M.blue, M.white, M.cream];
      jarCols2.forEach((jm, i) => {
        const g1 = new THREE.CylinderGeometry(0.17, 0.17, 0.46, 10);
        b.add(g1, jm, new THREE.Matrix4().makeTranslation(K - 3.9 + i * 0.58, 2.89, 2.98));
        const g2 = new THREE.CylinderGeometry(0.14, 0.14, 0.38, 10);
        b.add(g2, jarCols2[(i + 3) % 6], new THREE.Matrix4().makeTranslation(K - 3.75 + i * 0.58, 3.65, 2.98));
      });
      // lemari + kompor sederhana
      b.add(boxGeo(V(K + 3.1, 0, 1.9), V(K + 4.45, 1.05, 3.1), 1), M.teal);
      b.add(boxGeo(V(K - 4.45, 0, 1.7), V(K - 3.5, 2.5, 3.1), 1), M.beamHD);
      // hanging lamp
      b.add(cylBetween(V(K + 0.2, 4.4, 0.1), V(K + 0.2, 3.35, 0.1), 0.025), M.bark);
      const shadeG = new THREE.ConeGeometry(0.42, 0.4, 16, 1, true);
      b.add(shadeG, M.teal, new THREE.Matrix4().makeTranslation(K + 0.2, 3.2, 0.1));
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 10),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 2.4, 1.3), fog: false }));
      bulb.position.set(K + 0.2, 3.05, 0.1); bulb.layers.set(NOINK); R.add(bulb);
      // hanging pans, plates, clock, curtain, stools, basket, stove pot
      for (let i = 0; i < 3; i++) {
        const pan = new THREE.CylinderGeometry(0.26 - i * 0.04, 0.26 - i * 0.04, 0.05, 16);
        pan.rotateX(Math.PI / 2);
        b.add(pan, M.metal, new THREE.Matrix4().makeTranslation(K - 3.6 + i * 0.75, 2.05, 3.08));
        b.add(cylBetween(V(K - 3.6 + i * 0.75, 2.3, 3.1), V(K - 3.6 + i * 0.75, 2.52, 3.1), 0.03), M.bark);
      }
      for (let i = 0; i < 4; i++) {
        const plate = new THREE.CylinderGeometry(0.19, 0.13, 0.04, 14); plate.rotateX(Math.PI / 2);
        b.add(plate, M.white, new THREE.Matrix4().makeTranslation(K + 0.4 + i * 0.5, 3.95, 3.1));
      }
      const clock = new THREE.CylinderGeometry(0.34, 0.34, 0.06, 20); clock.rotateX(Math.PI / 2);
      b.add(clock, M.white, new THREE.Matrix4().makeTranslation(K - 1.4, 4.0, 3.12));
      b.add(boxGeo(V(K - 1.43, 3.98, 3.06), V(K - 1.37, 4.24, 3.1), 0), M.bark);
      b.add(boxGeo(V(K - 1.4, 3.97, 3.06), V(K - 1.18, 4.03, 3.1), 0), M.bark);
      for (const cx of [1.55, 3.65]) b.add(boxGeo(V(K + cx, 1.6, 2.95), V(K + cx + 0.34, 3.85, 3.12), 0), lam("curtain", () => ({ color: "#c25a7a", side: THREE.DoubleSide })));
      for (const [sx2, sz2] of [[-1.9, -0.4], [2.2, 0.9]] as const) {
        const seat = new THREE.CylinderGeometry(0.34, 0.34, 0.08, 14);
        b.add(seat, M.plank, new THREE.Matrix4().makeTranslation(K + sx2, 0.62, sz2));
        for (let li = 0; li < 3; li++) { const a = li * 2.1;
          b.add(cylBetween(V(K + sx2 + Math.cos(a) * 0.26, 0, sz2 + Math.sin(a) * 0.26), V(K + sx2 + Math.cos(a) * 0.18, 0.6, sz2 + Math.sin(a) * 0.18), 0.04), M.wood); }
      }
      const pot = new THREE.CylinderGeometry(0.34, 0.3, 0.36, 16);
      b.add(pot, M.metal, new THREE.Matrix4().makeTranslation(K + 3.75, 1.24, 2.5));
      const basket = new THREE.CylinderGeometry(0.42, 0.32, 0.4, 12, 1, true);
      b.add(basket, M.beamHD, new THREE.Matrix4().makeTranslation(K - 2.6, 0.22, 1.6));
      for (let i = 0; i < 5; i++) { const fruit = new THREE.SphereGeometry(0.13, 10, 8);
        b.add(fruit, i % 2 ? M.yellow : M.red, new THREE.Matrix4().makeTranslation(K - 2.6 + Math.cos(i * 1.8) * 0.2, 0.46, 1.6 + Math.sin(i * 1.8) * 0.2)); }
      // big jar + funnel on the table (the analogy)
      const jar = new THREE.CylinderGeometry(0.34, 0.4, 0.78, 16);
      b.add(jar, lam("glassJar", () => ({ color: "#bfe0e8" })), new THREE.Matrix4().makeTranslation(K + 1.0, 1.51, 0.15));
      const funnel = new THREE.CylinderGeometry(0.52, 0.07, 0.55, 20, 1, true);
      b.add(funnel, M.metal, new THREE.Matrix4().makeTranslation(K + 1.0, 2.12, 0.15));
      b.add(cylBetween(V(K + 1.0, 1.62, 0.15), V(K + 1.0, 1.92, 0.15), 0.06), M.metal);
    }
    b.build(R);
    // sagging power wires
    for (let i = 0; i < poleTops.length - 1; i++) {
      const a = poleTops[i], c = poleTops[i + 1];
      const pts = Array.from({ length: 13 }, (_, k) => { const u = k / 12;
        return V(a[0] + (c[0] - a[0]) * u, a[1] - Math.sin(u * Math.PI) * 0.85, a[2] + (c[2] - a[2]) * u); });
      const s = new Strand(13, 0.035, 0.035, lam("wire", () => ({ color: "#2c2430" })), 1, false);
      s.set(pts); R.add(s.mesh);
    }

    // ---- water (template river shader) ----
    const wNear = waterNear(), wFar = waterFar();
    for (const t of [wNear, wFar]) { t.colorSpace = THREE.NoColorSpace; t.anisotropy = 16; t.needsUpdate = true; }
    this.WU = {
      wNearC: { value: new THREE.Color() }, wMidC: { value: new THREE.Color() }, wFarC: { value: new THREE.Color() },
      wCrest: { value: new THREE.Color() }, wTrough: { value: new THREE.Color() }, wGlint: { value: new THREE.Color() },
      wShade: { value: new THREE.Vector3(0.5, 0.56, 0.72) }, wNearTex: { value: wNear }, wFarTex: { value: wFar }, wTime: { value: 0 },
    };
    const waterM = new THREE.MeshLambertMaterial({ color: 0xffffff });
    waterM.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.WU);
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vWP;")
        .replace("#include <project_vertex>", "#include <project_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz;");
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", WATER_DECL)
        .replace("#include <map_fragment>", WATER_COL)
        .replace("#include <lights_fragment_begin>", "float sunVis = 1.0;\n" + LFB)
        .replace("#include <lights_fragment_end>", "#include <lights_fragment_end>\n  reflectedLight.directDiffuse = diffuseColor.rgb * mix(wShade, vec3(1.0), sunVis);\n  reflectedLight.indirectDiffuse = vec3(0.0);");
    };
    waterM.customProgramCacheKey = () => "river1";
    const wm = new THREE.Mesh(quadUp(-90, 90, -130, 190, 1, 1, 0), waterM);
    wm.receiveShadow = true;
    R.add(wm);

    // ---- the Bono wall (dynamic): curved face across the river + foam crest ----
    const NX = 49, NP = 13;
    const wg = new THREE.BufferGeometry();
    this.wavePos = new Float32Array(NX * NP * 3);
    wg.setAttribute("position", new THREE.BufferAttribute(this.wavePos, 3));
    { const uv = new Float32Array(NX * NP * 2);
      for (let j = 0; j < NP; j++) for (let i = 0; i < NX; i++) uv.set([i / (NX - 1) * 6, j / (NP - 1)], (j * NX + i) * 2);
      wg.setAttribute("uv", new THREE.BufferAttribute(uv, 2)); }
    const wi: number[] = [];
    for (let j = 0; j < NP - 1; j++) for (let i = 0; i < NX - 1; i++) {
      const a = j * NX + i, c = a + 1, d = a + NX, e = d + 1; wi.push(a, d, c, c, d, e);
    }
    wg.setIndex(wi);
    this.wave = new THREE.Mesh(wg, lam("bonoWall", () => ({ side: THREE.DoubleSide, map: ctex("bonoWall", 512, 512, (g, r) => {
      const gr = g.createLinearGradient(0, 512, 0, 0);
      gr.addColorStop(0, "#0a4a78"); gr.addColorStop(0.35, "#0f7cab"); gr.addColorStop(0.68, "#1da6c9"); gr.addColorStop(0.9, "#5fd2e4"); gr.addColorStop(1, "#d8f6fb");
      g.fillStyle = gr; g.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 46; i++) { // deep painted trough bands
        g.fillStyle = `rgba(6,52,92,${0.10 + r() * 0.20})`;
        g.beginPath(); g.ellipse(r() * 512, 120 + r() * 392, 26 + r() * 70, 7 + r() * 14, (r() - 0.5) * 0.35, 0, 7); g.fill();
      }
      for (let i = 0; i < 210; i++) { // falling streaks, denser near the crest
        const x = r() * 512, y = Math.pow(r(), 1.5) * 400, len = 34 + r() * 150;
        g.strokeStyle = `rgba(238,252,255,${0.10 + r() * 0.38})`; g.lineWidth = 1.6 + r() * 5.5; g.lineCap = "round";
        g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + (r() - 0.5) * 26, y + len * 0.6, x + (r() - 0.5) * 36, y + len); g.stroke();
      }
      for (let i = 0; i < 150; i++) { // foam flecks merging into the crest band
        const y = Math.pow(r(), 2.4) * 130;
        g.fillStyle = `rgba(250,254,255,${0.35 + r() * 0.55})`;
        g.beginPath(); g.ellipse(r() * 512, y, 4 + r() * 17, 2.5 + r() * 6, 0, 0, 7); g.fill();
      }
      for (let i = 0; i < 70; i++) { // churn at the toe
        g.fillStyle = `rgba(225,248,252,${0.16 + r() * 0.3})`;
        g.beginPath(); g.ellipse(r() * 512, 430 + r() * 82, 8 + r() * 26, 3 + r() * 7, 0, 0, 7); g.fill();
      }
    }) })));
    this.wave.castShadow = true; this.wave.receiveShadow = true; this.wave.frustumCulled = false;
    R.add(this.wave);
    this.foam = new THREE.InstancedMesh(new THREE.SphereGeometry(0.32, 10, 8),
      lam("foam", () => ({ color: "#f4fbff" })), 170);
    this.foam.frustumCulled = false; this.foam.castShadow = false;
    R.add(this.foam);
    // continuous foam ribbons (crest + toe) so the foam reads as one churned band, not separate balls
    const ribbon = (name: string) => {
      const g = new THREE.BufferGeometry();
      const pos = new Float32Array(49 * 2 * 3);
      g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      const uv = new Float32Array(49 * 2 * 2);
      for (let i = 0; i < 49; i++) { uv.set([i / 48 * 8, 1], i * 2); uv.set([i / 48 * 8, 0], (49 + i) * 2); }
      g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
      const idx: number[] = [];
      for (let i = 0; i < 48; i++) idx.push(i, 49 + i, i + 1, i + 1, 49 + i, 50 + i);
      g.setIndex(idx);
      const mesh = new THREE.Mesh(g, lam(name, () => ({ side: THREE.DoubleSide, map: ctex(name, 256, 128, (gg, r) => {
        gg.clearRect(0, 0, 256, 128);
        for (let i = 0; i < 150; i++) {
          const y = 14 + Math.pow(r(), 0.7) * 100;
          gg.fillStyle = `rgba(248,253,255,${0.5 + r() * 0.5})`;
          gg.beginPath(); gg.ellipse(r() * 256, y, 5 + r() * 20, 3 + r() * 8, 0, 0, 7); gg.fill();
        }
      }), transparent: true, alphaTest: 0.08 })));
      mesh.frustumCulled = false; mesh.castShadow = false; mesh.receiveShadow = true;
      R.add(mesh);
      return { mesh, pos };
    };
    const cr = ribbon("crestFoam"); this.crestFoam = cr.mesh; this.crestFoamPos = cr.pos;
    const tr = ribbon("toeFoam"); this.toeFoam = tr.mesh; this.toeFoamPos = tr.pos;
    // moon glitter path on the water (shots 4/11/12)
    this.moonGlitter = new THREE.Mesh(new THREE.PlaneGeometry(7, 130),
      new THREE.MeshBasicMaterial({ map: ctex("moonGlitter", 128, 512, (g, r) => {
        g.clearRect(0, 0, 128, 512);
        for (let i = 0; i < 420; i++) {
          const y = r() * 512, spread = 8 + (y / 512) * 46;
          g.fillStyle = `rgba(255,240,200,${0.25 + r() * 0.6})`;
          g.fillRect(64 + (r() - 0.5) * 2 * spread, y, 3 + r() * 13, 1.6 + r() * 2.4);
        }
      }), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    this.moonGlitter.rotation.x = -Math.PI / 2;
    this.moonGlitter.position.set(7, 0.07, 42);
    this.moonGlitter.renderOrder = 2; this.moonGlitter.layers.set(NOINK); this.moonGlitter.visible = false;
    R.add(this.moonGlitter);

    // ---- boats ----
    const makeBoat = (hull: THREE.Material, trim: THREE.Material) => {
      const g = new THREE.Group();
      const bb = new Batch();
      // lofted wooden hull: curved sections, raised bow (toward -z) and stern, painted stripe band
      const secs: [number, number, number, number][] = [ // z, halfW, gunwaleY, keelY
        [-3.55, 0.02, 1.28, 0.62], [-3.1, 0.42, 1.12, 0.3], [-2.2, 0.78, 0.94, 0.1], [-1.0, 0.97, 0.86, 0.02],
        [0.6, 1.02, 0.84, 0.0], [1.8, 0.98, 0.86, 0.04], [2.7, 0.88, 0.95, 0.22],
      ];
      for (let i = 0; i < secs.length - 1; i++) {
        const [z0, w0, gy0, ky0] = secs[i], [z1, w1, gy1, ky1] = secs[i + 1];
        for (const sd of [-1, 1]) {
          // lower hull (keel -> chine) and upper strake (chine -> gunwale), stripe between
          bb.add(quad(V(sd * w0 * 0.45, ky0, z0), V(sd * w1 * 0.45, ky1, z1), V(sd * w1, gy1 - 0.34, z1), V(sd * w0, gy0 - 0.34, z0), 1.4, 0.5), hull);
          bb.add(quad(V(sd * w0, gy0 - 0.34, z0), V(sd * w1, gy1 - 0.34, z1), V(sd * w1, gy1 - 0.2, z1), V(sd * w0, gy0 - 0.2, z0), 1.4, 0.2), trim);
          bb.add(quad(V(sd * w0, gy0 - 0.2, z0), V(sd * w1, gy1 - 0.2, z1), V(sd * w1, gy1, z1), V(sd * w0, gy0, z0), 1.4, 0.3), hull);
          // gunwale cap rail following the sheer
          bb.add(beamBetween(V(sd * w0, gy0 + 0.03, z0), V(sd * w1, gy1 + 0.03, z1), 0.13), trim);
        }
        bb.add(quad(V(-w0 * 0.45, ky0, z0), V(w0 * 0.45, ky0, z0), V(w1 * 0.45, ky1, z1), V(-w1 * 0.45, ky1, z1), 1, 1.4), hull); // bottom
      }
      const [tz, tw, tgy, tky] = secs[secs.length - 1]; // transom
      bb.add(quad(V(-tw, tgy, tz), V(tw, tgy, tz), V(tw * 0.45, tky, tz), V(-tw * 0.45, tky, tz), 1.6, 1), hull);
      bb.add(boxGeo(V(-0.8, 0.4, -2.2), V(0.8, 0.52, 2.55), 1), M.plank); // deck boards
      bb.add(boxGeo(V(-0.82, 0.52, -0.55), V(0.82, 0.64, 0.35), 0), M.plank); // bench
      // cabin with window band + roof overhang
      bb.add(boxGeo(V(-0.58, 0.52, 0.75), V(0.58, 1.5, 2.05), 1), M.cream);
      bb.add(boxGeo(V(-0.6, 1.08, 0.73), V(0.6, 1.34, 2.07), 0), lam("cabinGlass", () => ({ color: "#274b63" })));
      bb.add(boxGeo(V(-0.74, 1.5, 0.58), V(0.74, 1.66, 2.22), 0), trim);
      // outboard motor on the transom
      bb.add(boxGeo(V(-0.2, 0.78, 2.72), V(0.2, 1.32, 3.08), 0), lam("motor", () => ({ color: "#2c3e50" })));
      bb.add(boxGeo(V(-0.07, 0.05, 2.86), V(0.07, 0.85, 2.98), 0), M.metal);
      // mast + boom + hanging lantern
      bb.add(cylBetween(V(0, 0.55, -1.15), V(0, 3.35, -1.15), 0.055, 0.04), M.bark);
      bb.add(cylBetween(V(0, 3.2, -1.15), V(0, 2.15, 0.9), 0.04), M.bark);
      bb.add(cylBetween(V(0, 2.62, -0.12), V(0, 2.38, -0.12), 0.02), M.bark);
      const lant = new THREE.SphereGeometry(0.14, 12, 10);
      bb.add(lant, M.yellow, new THREE.Matrix4().makeTranslation(0, 2.26, -0.12));
      // net pile, crates, coiled rope, jerry can on deck
      for (let i = 0; i < 4; i++) {
        const net = new THREE.SphereGeometry(0.34 - i * 0.045, 10, 8); net.scale(1.25, 0.55, 1);
        bb.add(net, i % 2 ? M.leaf3 : M.teal, new THREE.Matrix4().makeTranslation(-0.38 + (i % 2) * 0.42, 0.66 + Math.floor(i / 2) * 0.2, -1.75 + (i % 3) * 0.3));
      }
      bb.add(boxGeo(V(0.25, 0.52, -1.15), V(0.78, 1.02, -0.62), 0), M.beamHD);
      const coil = new THREE.TorusGeometry(0.26, 0.075, 8, 18); coil.rotateX(Math.PI / 2);
      bb.add(coil, M.cream, new THREE.Matrix4().makeTranslation(-0.45, 0.58, 0.05));
      bb.add(boxGeo(V(-0.78, 0.52, 2.18), V(-0.42, 0.95, 2.5), 0), M.red);
      bb.build(g);
      return g;
    };
    this.heroBoat = makeBoat(M.red, M.yellow);
    R.add(this.heroBoat);
    for (const [x, z, yaw, hm, tm, sc] of [[-5.6, -13, 0.25, M.blue, M.white, 1], [-5.2, 8.5, -0.15, M.teal, M.yellow, 0.92],
      [6.8, -20, 2.9, M.blue, M.red, 1], [-4.8, 17, 0.1, M.teal, M.white, 0.85], [7.4, 14, -2.8, M.red, M.white, 0.9],
      [-6.1, -21, 0.35, M.teal, M.red, 0.8], [8.2, 30, -3.0, M.blue, M.yellow, 0.95], [-7.0, 27, 0.2, M.blue, M.white, 0.88]] as const) {
      const boat = makeBoat(hm, tm); boat.position.set(x, 0.02, z); boat.rotation.y = yaw; boat.scale.setScalar(sc); R.add(boat); this.mooredBoats.push({ g: boat, x, z, yaw });
    }
    // surfboard
    this.board = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 10), lam("board", () => ({ color: "#f2c230" })));
    this.board.scale.set(0.4, 0.07, 1.5); this.board.castShadow = true;
    R.add(this.board);
    // kitchen jug + pour stream + overflow puddle (dynamic)
    this.jug = new THREE.Group();
    {
      const bb = new Batch();
      const body = new THREE.CylinderGeometry(0.3, 0.36, 0.72, 16);
      bb.add(body, M.blue, new THREE.Matrix4().makeTranslation(0, 0.36, 0));
      bb.add(cylBetween(V(0.3, 0.62, 0), V(0.52, 0.42, 0), 0.05), M.blue);
      bb.build(this.jug);
    }
    this.jug.scale.setScalar(0.62); this.jug.position.set(201.72, 2.2, 0.25); this.jug.rotation.z = 0.9;
    R.add(this.jug);
    this.stream = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 0.72, 8),
      lam("stream", () => ({ color: "#7ddfe8" })));
    this.stream.position.set(201.18, 2.24, -0.05); this.stream.rotation.z = -0.3;
    R.add(this.stream);
    this.puddle = new THREE.Mesh(new THREE.CircleGeometry(0.55, 20), lam("puddle", () => ({ color: "#4fb8d8" })));
    this.puddle.rotation.x = -Math.PI / 2; this.puddle.position.set(201.0, 1.13, 0.15);
    R.add(this.puddle);
  }

  /** camera-relative sun, frozen per shot (template) */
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
    // ---- light rig (template) ----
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
    // ---- sky, fog, sun/moon, clouds ----
    const su = this.skyMat.uniforms;
    K.sky.c.forEach((h, i) => untone(h, su["c" + i].value));
    const e = K.sky.e.map((deg) => THREE.MathUtils.degToRad(deg));
    su.e.value.set(e[1], e[2], e[3], e[4]);
    this.sky.position.copy(cam.position);
    untone(L.fog, this.fog.color); this.fog.near = L.fogNear; this.fog.far = L.fogFar;
    scene.fog = this.fog; scene.background = null;
    const golden = s.light === "golden";
    this.sunDisc.visible = this.sunHalo.visible = golden && id !== 8;
    if (this.sunDisc.visible) {
      this.sunDisc.position.copy(cam.position).addScaledVector(sunDir, 900);
      this.sunDisc.scale.setScalar(2 * 900 * Math.tan(THREE.MathUtils.degToRad(1.7)));
      this.sunHalo.position.copy(this.sunDisc.position); this.sunHalo.scale.setScalar(2 * 900 * Math.tan(THREE.MathUtils.degToRad(24)));
      (this.sunHalo.material as THREE.SpriteMaterial).color.set(L.sunDisc).multiplyScalar(1.3);
    }
    const showMoon = id === 4 || id === 12 || id === 11;
    this.moon.visible = this.moonHalo.visible = showMoon;
    this.stars.visible = golden && id !== 8;
    if (showMoon) {
      const mp = V(38, 120, 760);
      this.moon.position.copy(mp); this.moon.scale.setScalar(95);
      this.moonHalo.position.copy(mp); this.moonHalo.scale.setScalar(300);
    }
    this.stars.position.copy(cam.position);
    for (let i = 0; i < this.clouds.length; i++) {
      const m = this.clouds[i], mat = m.material as THREE.MeshBasicMaterial;
      m.lookAt(cam.position.x, m.position.y, cam.position.z);
      mat.map = this.cloudMaps[s.light][i % 4];
    }
    // ---- river colours ----
    const W = this.WU, wc = K.water;
    untone(wc.near, W.wNearC.value); untone(wc.mid, W.wMidC.value); untone(wc.far, W.wFarC.value);
    untone(wc.crest, W.wCrest.value); untone(wc.trough, W.wTrough.value); untone(wc.glint, W.wGlint.value);
    W.wShade.value.set(...wc.shade); W.wTime.value = t;
    for (const g of this.fgs) g.o.visible = f >= g.a && f < g.b && g.a < s.b && g.b > s.a;
    // ---- Bono wall pose ----
    const bw = bonoAt(id, t);
    this.wave.visible = bw.h > 0; this.foam.visible = bw.h > 0;
    this.crestFoam.visible = bw.h > 0; this.toeFoam.visible = bw.h > 0;
    this.moonGlitter.visible = showMoon;
    if (bw.h > 0) {
      // curved bore face: concave toe, bulging face, crest lip curling upstream over the boat,
      // scalloped crest line along x so it never reads as a straight glass wall
      const prof: [number, number][] = [[-6.2, 0.01], [-4.1, 0.06], [-2.7, 0.18], [-1.55, 0.38], [-0.85, 0.62],
        [-0.48, 0.84], [-0.58, 1.0], [0.08, 0.96], [0.9, 0.8], [2.0, 0.55], [3.8, 0.3], [7.0, 0.12], [12.0, 0.02]];
      const NX = 49, W2 = halfW(bw.z) + 2.5;
      const crestY = (u: number) => {
        const edge = 1 - Math.pow(Math.abs(u - 0.5) * 2, 3) * 0.32;
        return bw.h * edge * (1 + 0.11 * Math.sin(u * 19 + t * 2.1) + 0.05 * Math.sin(u * 43 - t * 3.3));
      };
      const crestZ = (u: number) => bw.z - 0.58 + 0.72 * Math.sin(u * 11 + t * 1.6) + 0.26 * Math.sin(u * 29 - t * 2.4);
      for (let j = 0; j < prof.length; j++) for (let i = 0; i < NX; i++) {
        const u = i / (NX - 1), x = (u - 0.5) * 2 * W2, hf = prof[j][1];
        const bulge = -Math.sin(hf * Math.PI) * (0.5 + 0.34 * Math.sin(u * 15 + t * 2.6));
        const scallop = (crestZ(u) - (bw.z - 0.58)) * Math.pow(hf, 2.2);
        const churn = hf < 0.45 ? 0.05 * Math.sin(t * 4.2 + i * 1.15 + j * 2.0) : 0;
        this.wavePos.set([x, hf * crestY(u) + churn - 0.05, bw.z + prof[j][0] + bulge + scallop], (j * NX + i) * 3);
      }
      const wg = this.wave.geometry;
      wg.attributes.position.needsUpdate = true; wg.computeVertexNormals();
      // crest foam ribbon hugging the lip, toe foam ribbon flat on the churned water
      for (let i = 0; i < NX; i++) {
        const u = i / (NX - 1), x = (u - 0.5) * 2 * W2, cy = crestY(u), cz = crestZ(u);
        const drip = 0.34 + 0.2 * Math.sin(u * 39 + t * 3.7) + 0.12 * hh(i, 67);
        this.crestFoamPos.set([x, cy + 0.1, cz + 0.16], i * 3);
        this.crestFoamPos.set([x, cy - drip * bw.h * 0.32, cz - 0.34 - 0.1 * Math.sin(u * 27 - t * 4.1)], (NX + i) * 3);
        const tz = bw.z - 3.1 - 0.7 * Math.sin(u * 15 + t * 2.2);
        this.toeFoamPos.set([x, 0.09, tz], i * 3);
        this.toeFoamPos.set([x, 0.09, tz - 2.1 - 0.8 * hh(i, 68)], (NX + i) * 3);
      }
      for (const m of [this.crestFoam, this.toeFoam]) {
        m.geometry.attributes.position.needsUpdate = true; m.geometry.computeVertexNormals();
      }
      // dense flattened foam lumps merged into the ribbons + spray at the toe
      let fi = 0;
      for (let i = 0; i < 56; i++) {
        const u = i / 55, x = (u - 0.5) * 2 * (W2 - 0.4);
        const sc2 = (0.34 + hh(i, 61) * 0.4) * (1 + 0.13 * Math.sin(t * 3.4 + i * 1.7));
        this.foam.setMatrixAt(fi++, this.m4.compose(
          V(x, crestY(u) + 0.02 + hh(i, 62) * 0.16, crestZ(u) - 0.05 + hh(i, 63) * 0.5),
          new THREE.Quaternion(), V(sc2 * 1.7, sc2 * 0.62, sc2)));
        const u2 = (i + 0.5) / 56, x2 = (u2 - 0.5) * 2 * W2;
        const sc3 = 0.34 + hh(i, 64) * 0.5;
        this.foam.setMatrixAt(fi++, this.m4.compose(
          V(x2, 0.13 + hh(i, 65) * 0.16, bw.z - 3.0 - hh(i, 66) * 2.2),
          new THREE.Quaternion(), V(sc3 * 1.6, sc3 * 0.38, sc3)));
        if (i % 2 === 0) { // spray kicked up where the face lands
          const sp = 0.09 + hh(i, 69) * 0.13;
          this.foam.setMatrixAt(fi++, this.m4.compose(
            V(x2 + 0.3 * Math.sin(t * 5 + i), 0.35 + hh(i, 70) * 0.85 + 0.12 * Math.sin(t * 6 + i * 2.3), bw.z - 2.5 - hh(i, 66) * 1.2),
            new THREE.Quaternion(), V(sp, sp * 1.25, sp)));
        }
      }
      this.foam.count = fi;
      this.foam.instanceMatrix.needsUpdate = true;
    }
    // ---- hero boat + board + kitchen dynamics ----
    const bt = boatAt(id, t);
    this.heroBoat.visible = id !== 8;
    // moored boats ride up the bore face instead of the wave slicing through the hull
    const ride = (z: number) => {
      if (bw.h <= 0) return { lift: 0, pitch: 0, roll: 0 };
      const dz = z - bw.z;
      const k = Math.exp(-(((dz + 1.2) / 3.6) ** 2));
      return { lift: bw.h * 0.52 * k, pitch: -0.34 * k * Math.sign(dz + 1.2 || 1), roll: 0.22 * k * Math.sin(t * 2.4 + z) };
    };
    const scripted = id === 1 || id === 3 || id === 6;
    const hr = scripted ? { lift: 0, pitch: 0, roll: 0 } : ride(bt.z);
    this.heroBoat.position.set(bt.x, 0.02 + 0.05 * Math.sin(t * 1.9) + hr.lift, bt.z);
    this.heroBoat.rotation.set(bt.pitch + hr.pitch, bt.yaw, bt.roll + hr.roll);
    for (const mb of this.mooredBoats) {
      const r = ride(mb.z);
      mb.g.position.set(mb.x, 0.02 + 0.04 * Math.sin(t * 1.7 + mb.z) + r.lift, mb.z);
      mb.g.rotation.set(r.pitch, mb.yaw, r.roll);
    }
    const surf = id === 10 || id === 11;
    this.board.visible = surf;
    if (surf) {
      const sp = surferAt(id, t);
      this.board.position.set(sp.x, sp.y + 0.03, sp.z + 0.15);
      this.board.rotation.set(0.52, 0.1 * Math.sin(t * 0.8), sp.lean);
    }
    const pour = id === 8 && t > 49.1 && t < 54.5;
    this.jug.visible = id === 8; this.stream.visible = pour;
    // ibu stands beside the table end at x 202.45: jug pours from her side (x 201.72) toward the
    // funnel at x 201.0; at rest the jug sits on the table near her.
    this.jug.rotation.z = pour ? 0.9 + 0.12 * Math.sin(t * 2.2) : 0.25;
    this.jug.position.y = pour ? 2.2 : 1.14;
    this.jug.position.x = pour ? 201.72 : 201.78;
    this.jug.position.z = pour ? 0.25 : -0.45;
    const pud = id === 8 ? clamp01((t - 52.6) / 2.2) : 0;
    this.puddle.visible = pud > 0;
    this.puddle.scale.setScalar(0.3 + pud * 0.75);
    // ---- cast + effects (template posing) ----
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

const WATER_DECL = `#include <common>
varying vec3 vWP;
uniform vec3 wNearC, wMidC, wFarC, wCrest, wTrough, wGlint, wShade;
uniform sampler2D wNearTex, wFarTex;
uniform float wTime;`;
const WATER_COL = `
  vec3 wV = vWP - cameraPosition;
  float wd = length(wV);
  float wDep = asin(clamp(-wV.y / wd, 0.0, 1.0));
  float wf = 1.0 - smoothstep(0.0, 0.42, wDep);
  vec3 wc = mix(mix(wNearC, wMidC, smoothstep(0.0, 0.55, wf)), wFarC, smoothstep(0.55, 1.0, wf));
  vec2 wp = vWP.xz + vec2(0.35 * wTime, 0.0);
  vec4 mk = mix(texture2D(wNearTex, wp / 8.0), texture2D(wFarTex, wp / 40.0 + 0.37), smoothstep(25.0, 90.0, wd));
  wc = mix(wc, wTrough, mk.g * 0.6);
  wc = mix(wc, wCrest, mk.r * 0.7);
  wc = mix(wc, wGlint, mk.b * (0.3 + 0.5 * wf));
  diffuseColor.rgb = wc;`;
