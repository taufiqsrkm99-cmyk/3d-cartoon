// The whole place as one three.js scene: a kampung street (facadeHD houses both sides, warung, toko with
// emperan awning, gerobak stalls, trees, poles + sagging wires, motorbikes, laundry), Sinta's home with
// the tongkat-ronda umbrella by the door, and the dynamic props: mini folding umbrella + capsule, instanced
// rain with canopy/awning exclusion, puddles + ripples, wet road, canopy drips, golden dust.
// Sky/light/cloud treatment follows the template world (lights.ts LOOK, painted textures, two-tone shading);
// rain greys the sky/fog/light on top of the day preset. update(id, f, camera) poses everything per frame.
import * as THREE from "three";
import { Batch, Strand, boxGeo, quad, tri, V, lam, Kit, house } from "./build";
import { beam, ctex, planksHD, beamHD, grassHD, roofHD, facadeHD, cobbleHD, stoneHD, cloudHD } from "./paint";
import { LIGHTS, LOOK, LightPreset } from "./lights";
import { TONE, CHAR, twoTone, untone } from "./shade";
import { NOINK } from "./ink";
import { Pool, Actor, Fx, stage } from "./cast";
import { FPS, SHOTS, smooth, camAt, V3, FOREGROUND, ShotDef, sintaAt, rainAt, wetAt, umbrellaAt } from "./story";

/** no Kenney GLB kit in this project: vegetation/props are built procedurally in build batches below */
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
/** horizontal quad facing up at height y covering x0..x1, z0..z1 (z0 < z1) */
function quadUp(x0: number, x1: number, z0: number, z1: number, u: number, v: number, y: number) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute([x0, y, z1, x1, y, z1, x1, y, z0, x0, y, z1, x1, y, z0, x0, y, z0], 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, u, 0, u, v, 0, 0, u, v, 0, v], 2));
  return g;
}
/** painted sign board texture (warung / toko spanduk) */
const signTex = (key: string, title: string, sub: string, bg: string, fg: string) =>
  ctex(key, 1024, 256, (g) => {
    g.fillStyle = bg; g.fillRect(0, 0, 1024, 256);
    g.strokeStyle = fg; g.lineWidth = 10; g.strokeRect(14, 14, 996, 228);
    g.fillStyle = fg; g.textAlign = "center";
    g.font = "800 104px 'Baloo 2', 'Arial Black', sans-serif";
    g.fillText(title, 512, 128);
    g.font = "700 52px 'Baloo 2', Arial, sans-serif";
    g.fillText(sub, 512, 208);
  });
const stripeTex = (key: string, a: string, b: string) => ctex(key, 256, 256, (g) => {
  for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? b : a; g.fillRect(i * 32, 0, 32, 256); }
});

type Mats = Record<string, THREE.Material>;

export class World {
  root = new THREE.Group();
  private pool = new Pool();
  private actors: Actor[] = [];
  private fxs: Fx[] = [];
  private hemi: THREE.HemisphereLight; private sun: THREE.DirectionalLight; private fill: THREE.DirectionalLight;
  private sky: THREE.Mesh; private skyMat: THREE.ShaderMaterial;
  private fog = new THREE.Fog("#bccbec", 25, 300);
  private sunDisc: THREE.Sprite; private sunHalo: THREE.Sprite;
  private sunCache = new Map<number, THREE.Vector3>();
  private cloudMaps: Record<"day" | "golden", THREE.Texture[]>;
  private clouds: THREE.Mesh[] = [];
  private fgs: { o: THREE.Object3D; a: number; b: number }[] = [];
  private umbrella = new THREE.Group();
  private canopy: THREE.Mesh; private shaft: THREE.Mesh; private runner: THREE.Mesh; private tip: THREE.Mesh;
  private ribs: THREE.Mesh[] = [];
  private capsule = new THREE.Group();
  private rain: THREE.InstancedMesh; private rainMat: THREE.MeshBasicMaterial;
  private drips: THREE.InstancedMesh;
  private ripples: THREE.InstancedMesh; private rippleMat: THREE.MeshBasicMaterial;
  private puddleMat: THREE.MeshPhongMaterial;
  private wetMats: THREE.MeshBasicMaterial[] = [];
  private dust: THREE.Points; private dustMat: THREE.PointsMaterial;
  private frustum = new THREE.Frustum();
  private m4 = new THREE.Matrix4(); private v = new THREE.Vector3(); private v2 = new THREE.Vector3();
  private q = new THREE.Quaternion(); private sph = new THREE.Sphere();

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
    for (const m of [this.sunDisc, this.sunHalo]) { m.frustumCulled = false; m.layers.set(NOINK); R.add(m); }
    this.hemi = new THREE.HemisphereLight("#cfe6ff", "#6c5c8c", 1.1);
    this.sun = new THREE.DirectionalLight("#fff0d6", 2.6);
    this.sun.castShadow = true;
    this.sun.shadow.intensity = 0.62; // softer house shadows: the shadowed road half stays readable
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

    // ---- materials (painted, two-tone) ----
    M.grass = lam("grassPayung", () => ({ map: grassHD(), side: THREE.DoubleSide }));
    // road lifted hard (round-1 scene-5/6 + cover: the road rendered as a big empty BLACK band).
    // Lighter stone + strong blue-grey emissive so even the house-shadowed half reads as wet
    // asphalt, never a void; built directly (not via the lam cache) for the two-tone lift term.
    M.road = twoTone(new THREE.MeshLambertMaterial({
      map: stoneHD("roadStone", ["#bcc4d2", "#aeb8c8", "#c9d1de", "#a2aec0"]),
      emissive: "#7e90ab", emissiveIntensity: 0.9 }), 2.2);
    M.sidewalk = lam("sidewalkStone", () => ({ map: stoneHD("sidewalkStone", ["#cfc4ae", "#bfb198", "#ddd2bc", "#b3a487"]) }));
    M.wood = lam("wood", () => ({ map: beam() }));
    M.plank = lam("planksHD", () => ({ map: planksHD() }));
    M.beamHD = lam("beamHD", () => ({ map: beamHD() }));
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
    M.pink = lam("paintPink", () => ({ color: "#e88bb0" }));
    M.coral = lam("paintCoral", () => ({ color: "#f26d5b" }));
    M.dark = lam("paintDark", () => ({ color: "#2c2430" }));
    M.glass = lam("etalaseGlass", () => ({ color: "#bfe6f2", transparent: true, opacity: 0.32 }));
    M.metal = twoTone(new THREE.MeshPhongMaterial({ color: "#9aa4ae", specular: "#c8d2da", shininess: 55 }), 0.15);
    M.roofRust = lam("roof#8a4a34", () => ({ map: roofHD("#8a4a34"), side: THREE.DoubleSide }));
    M.roofZinc = lam("roof#8f97a8", () => ({ map: roofHD("#8f97a8", true), side: THREE.DoubleSide }));
    const jarCols = [M.red, M.yellow, M.teal, M.blue, M.pink, M.coral, M.white];

    const b = new Batch();
    // ---- ground: grass, cobble road, stone sidewalks, curbs, dashes, crosswalk ----
    b.add(quadUp(-75, 75, -100, 100, 42, 56, -0.03), M.grass);
    b.add(quadUp(-3.5, 3.5, -85, 85, 2, 48, 0), M.road);
    b.add(quadUp(-5.6, -3.5, -85, 85, 1, 64, 0.02), M.sidewalk);
    b.add(quadUp(3.5, 5.6, -85, 85, 1, 64, 0.02), M.sidewalk);
    for (const sd of [-1, 1]) b.add(boxGeo(V(sd * 3.5 - 0.09, 0, -85), V(sd * 3.5 + 0.09, 0.055, 85), 4), M.cream);
    // painted road edge lines: they draw the eye along the street and break up the road surface
    // in the tracking / golden / hero framings so it never reads as one empty dark slab
    for (const sd of [-1, 1]) b.add(boxGeo(V(sd * 3.22 - 0.07, 0.012, -85), V(sd * 3.22 + 0.07, 0.032, 85), 0), M.white);
    for (let z = -82; z <= 82; z += 4.2) {
      if (Math.abs(z - 10.5) < 3) continue; // crosswalk gap by the warung
      b.add(boxGeo(V(-0.1, 0.004, z), V(0.1, 0.02, z + 1.9), 0), M.white);
    }
    for (let x = -3; x <= 3; x += 1.05) b.add(boxGeo(V(x - 0.34, 0.004, 9.6), V(x + 0.34, 0.02, 11.4), 0), M.white);
    for (let i = 0; i < 22; i++) { // drain grates + manhole discs
      const sd = i % 2 ? 1 : -1, z = -78 + i * 7.3;
      b.add(boxGeo(V(sd * 3.72 - 0.24, 0.02, z), V(sd * 3.72 + 0.24, 0.045, z + 0.7), 0), M.dark);
    }
    // distant hills + tree line closing both ends of the street
    for (const [x, z, r, h, far] of [[-60, 150, 90, 26, 1], [70, 160, 100, 30, 1], [-70, -150, 85, 24, 0], [60, -160, 95, 27, 1], [0, 210, 130, 34, 1], [0, -215, 140, 32, 1]] as const) {
      const g = new THREE.SphereGeometry(r, 20, 12); g.scale(1, h / r, 0.7);
      b.add(g, far ? M.hillFar : M.hill, new THREE.Matrix4().makeTranslation(x, -3, z));
    }
    for (let i = 0; i < 56; i++) {
      const sd = i % 2 ? 1 : -1, z = -92 + Math.floor(i / 2) * 6.8 + hh(i, 73) * 3;
      const x = sd * (17 + hh(i, 74) * 26), r = 2.4 + hh(i, 75) * 2.2;
      const g = new THREE.SphereGeometry(r, 12, 9); g.scale(1, 0.78, 1);
      b.add(g, [M.leaf3, M.hill, M.leaf1][i % 3], new THREE.Matrix4().makeTranslation(x, r * 0.6, z));
      b.add(cylBetween(V(x, -0.4, z), V(x, r * 0.55, z), 0.24), M.bark);
    }

    // ---- house rows (build.ts facadeHD houses; plots skipped for home / toko / warung) ----
    const west: [number, number, number, number][] = [ // z, w, h, style
      [-44, 7, 4.2, 0], [-35.5, 7, 5.6, 2], [-27, 7, 4.2, 4], [-10.5, 7, 5.6, 1],
      [21.5, 7, 4.2, 3], [30, 7, 5.6, 5], [38.5, 7, 4.2, 6], [47, 7, 5.6, 7], [-52.5, 7, 5.6, 3], [55.5, 7, 4.2, 1],
    ];
    const east: [number, number, number, number][] = [
      [-40, 7, 5.6, 5], [-31.5, 7, 4.2, 1], [-23, 7, 5.6, 6], [-14.5, 7, 4.2, 0], [-6, 7, 5.6, 3],
      [2.5, 7, 4.2, 7], [11, 7, 5.6, 2], [19.5, 7, 4.2, 4], [28, 7, 5.6, 0], [36.5, 7, 4.2, 5], [45, 7, 5.6, 1], [-48.5, 7, 4.2, 2],
    ];
    west.forEach(([z, w, h, si]) => house(b, -10.2, z, Math.PI / 2, w, 6, h, si, 0));
    east.forEach(([z, w, h, si]) => house(b, 10.2, z, -Math.PI / 2, w, 6, h, si, 0));
    // front-yard hedges, fences, flower pots along both sidewalks
    for (let i = 0; i < 34; i++) {
      const sd = i % 2 ? 1 : -1, z = -58 + Math.floor(i / 2) * 7.1 + hh(i, 81) * 2;
      if (sd < 0 && ((z > -24 && z < -14) || (z > -3 && z < 8) || (z > 9 && z < 19))) continue; // hero plots stay open
      const x = sd * 6.55;
      const hedge = new THREE.SphereGeometry(0.85 + hh(i, 82) * 0.4, 12, 9); hedge.scale(0.62, 0.62, 1.9);
      b.add(hedge, [M.leaf1, M.leaf3, M.leaf2][i % 3], new THREE.Matrix4().makeTranslation(x, 0.5, z));
      for (let k = 0; k < 5; k++) {
        const fl = new THREE.SphereGeometry(0.09, 8, 6);
        b.add(fl, jarCols[(i + k) % jarCols.length],
          new THREE.Matrix4().makeTranslation(x - sd * 0.42, 0.72 + hh(i * 5 + k, 83) * 0.3, z - 1.2 + k * 0.6));
      }
      for (const dz of [-1.7, 0, 1.7]) b.add(boxGeo(V(x - 0.05, 0, z + dz - 0.05), V(x + 0.05, 0.95, z + dz + 0.05), 0), M.wood);
      b.add(boxGeo(V(x - 0.04, 0.78, z - 1.8), V(x + 0.04, 0.88, z + 1.8), 0), M.wood);
    }
    // street trees + banana clumps between the houses
    const tree = (x: number, z: number, h: number, seed: number) => {
      b.add(cylBetween(V(x, -0.3, z), V(x + 0.25 * Math.sin(seed * 7), h * 0.62, z), 0.2, 0.12), M.bark);
      for (let i = 0; i < 4; i++) {
        const r = h * (0.3 - i * 0.035), a = seed * 3 + i * 1.7;
        const g = new THREE.SphereGeometry(r, 14, 10); g.scale(1, 0.74, 1);
        b.add(g, [M.leaf1, M.leaf2, M.leaf3][(seed + i) % 3],
          new THREE.Matrix4().makeTranslation(x + Math.cos(a) * h * 0.15, h * (0.78 + (i % 2) * 0.1), z + Math.sin(a) * h * 0.15));
      }
    };
    const banana = (x: number, z: number, seed: number) => {
      b.add(cylBetween(V(x, 0, z), V(x, 1.7, z), 0.13, 0.09), M.leaf3);
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2 + seed;
        const g = new THREE.PlaneGeometry(2.2, 0.5, 5, 1);
        const pp = g.attributes.position as THREE.BufferAttribute;
        for (let k = 0; k < pp.count; k++) { const u = (pp.getX(k) + 1.1) / 2.2; pp.setY(k, pp.getY(k) * (1 - u * 0.65) - u * u * 0.75); }
        g.computeVertexNormals();
        b.add(g, M.frond, new THREE.Matrix4().compose(V(x + Math.cos(a) * 0.95, 2.0, z + Math.sin(a) * 0.95),
          new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -a, 0.3, "YXZ")), V(1, 1, 1)));
      }
    };
    [[-6.2, -30.5, 5.6], [6.2, -18.5, 6.2], [-6.2, -5.5, 5.2], [6.2, 6.5, 5.8], [-6.2, 25.5, 6.0],
     [6.2, 15.5, 5.4], [6.2, 24, 6.4], [-6.2, 34.5, 5.6], [6.2, 32.5, 5.2], [-6.2, -39, 6.2], [6.2, -36, 5.6], [6.2, 41, 6.0],
    ].forEach(([x, z, h], i) => tree(x, z, h, i + 3));
    [[-6.4, -13.5], [6.4, -10], [-6.4, 19.5], [6.4, 21], [-6.4, 42.5]].forEach(([x, z], i) => banana(x, z, i * 1.3));
    // tiang listrik east side + lamp arms; wires added after the batch
    const poleTops: V3[] = [];
    for (let i = 0; i < 7; i++) {
      const x = 5.95, z = -42 + i * 14;
      b.add(cylBetween(V(x, 0, z), V(x, 7.2, z), 0.14, 0.1), M.bark);
      b.add(boxGeo(V(x - 1.05, 6.65, z - 0.07), V(x + 1.05, 6.8, z + 0.07), 0), M.wood);
      b.add(cylBetween(V(x, 6.1, z), V(x - 1.5, 6.45, z), 0.05), M.dark);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 1.9, 1.0), fog: false }));
      bulb.position.set(x - 1.55, 6.38, z); bulb.layers.set(NOINK); R.add(bulb);
      const cap = new THREE.ConeGeometry(0.32, 0.24, 12, 1, true);
      b.add(cap, M.teal, new THREE.Matrix4().makeTranslation(x - 1.55, 6.6, z));
      poleTops.push([x, 6.75, z]);
    }
    // laundry lines (jemuran) west side
    for (const [x, z] of [[-6.5, -12.5], [-6.5, 23.5]] as const) {
      b.add(cylBetween(V(x, 0, z - 2.1), V(x, 2.35, z - 2.1), 0.06), M.bark);
      b.add(cylBetween(V(x, 0, z + 2.1), V(x, 2.35, z + 2.1), 0.06), M.bark);
      b.add(cylBetween(V(x, 2.3, z - 2.1), V(x, 2.3, z + 2.1), 0.018), M.white);
      for (let i = 0; i < 5; i++) {
        const g = new THREE.PlaneGeometry(0.72, 0.92, 4, 1);
        const pp = g.attributes.position as THREE.BufferAttribute;
        for (let k = 0; k < pp.count; k++) pp.setZ(k, 0.07 * Math.sin(pp.getX(k) * 6 + i));
        g.computeVertexNormals();
        b.add(g, jarCols[i % jarCols.length], new THREE.Matrix4().compose(V(x, 1.8, z - 1.6 + i * 0.8),
          new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), Math.PI / 2), V(1, 1, 1)));
      }
    }

    // ---- Sinta's home (west, z -19): facade, porch, door, and the tongkat-ronda umbrella beside it ----
    {
      const facade = lam("facadeHome", () => ({ map: facadeHD("home", 7.2, 3.6, { wall: "#f2dfba", shutter: "#2f8a8a", door: true }) }));
      b.add(boxGeo(V(-12.6, 0, -22.6), V(-7.05, 3.6, -15.4), 2.5), M.beamHD);
      b.add(quad(V(-7.0, 0, -15.4), V(-7.0, 0, -22.6), V(-7.0, 3.6, -22.6), V(-7.0, 3.6, -15.4)), facade);
      // gable roof, ridge along z
      b.add(quad(V(-7.0 + 0.75, 3.45, -15.0), V(-7.0 + 0.75, 3.45, -23.0), V(-9.85, 5.15, -23.0), V(-9.85, 5.15, -15.0), 3, 1.2), M.roofRust);
      b.add(quad(V(-12.7, 3.45, -23.0), V(-12.7, 3.45, -15.0), V(-9.85, 5.15, -15.0), V(-9.85, 5.15, -23.0), 3, 1.2), M.roofRust);
      b.add(tri(V(-12.6, 3.6, -15.4), V(-7.05, 3.6, -15.4), V(-9.85, 5.15, -15.4)), M.cream);
      b.add(tri(V(-7.05, 3.6, -22.6), V(-12.6, 3.6, -22.6), V(-9.85, 5.15, -22.6)), M.cream);
      // porch slab, posts, slanted porch roof, step
      b.add(boxGeo(V(-7.0, 0.02, -21.1), V(-5.65, 0.14, -16.9), 1.5), M.plank);
      for (const pz of [-20.85, -17.15]) b.add(cylBetween(V(-5.85, 0.1, pz), V(-5.85, 2.68, pz), 0.075), M.wood);
      b.add(quad(V(-5.55, 2.62, -16.75), V(-5.55, 2.62, -21.25), V(-7.15, 3.15, -21.25), V(-7.15, 3.15, -16.75), 2.2, 0.8), M.roofZinc);
      b.add(boxGeo(V(-6.15, 0.02, -19.75), V(-5.45, 0.1, -18.25), 0), M.sidewalk);
      // door (teal, centre z -19) + knob + warm window glow beside it
      b.add(boxGeo(V(-7.04, 0.1, -19.58), V(-6.9, 2.28, -18.42), 0), M.teal);
      b.add(boxGeo(V(-6.92, 0.35, -19.42), V(-6.86, 2.05, -18.58), 0), lam("doorPanel", () => ({ color: "#256e6e" })));
      const knob = new THREE.SphereGeometry(0.055, 10, 8);
      b.add(knob, M.yellow, new THREE.Matrix4().makeTranslation(-6.82, 1.12, -18.62));
      const glow = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.3),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(1.9, 1.35, 0.72), fog: false }));
      glow.position.set(-6.96, 1.75, -20.9); glow.rotation.y = Math.PI / 2; glow.layers.set(NOINK); R.add(glow);
      b.add(boxGeo(V(-7.0, 1.02, -21.55), V(-6.9, 2.48, -20.25), 0), M.wood);
      // flower pots on the porch + a pair of sandals by the step
      for (const [px, pz] of [[-6.5, -20.6], [-6.5, -17.5], [-5.72, -16.3]] as const) {
        const pot = new THREE.CylinderGeometry(0.2, 0.15, 0.3, 10);
        b.add(pot, M.coral, new THREE.Matrix4().makeTranslation(px, 0.29, pz));
        const bush = new THREE.SphereGeometry(0.27, 10, 8); bush.scale(1, 0.75, 1);
        b.add(bush, M.leaf2, new THREE.Matrix4().makeTranslation(px, 0.58, pz));
      }
      for (const dz of [-0.16, 0.16]) b.add(boxGeo(V(-5.75, 0.1, -19 + dz - 0.07), V(-5.42, 0.16, -19 + dz + 0.07), 0), M.pink);
      // THE tongkat-ronda umbrella: 2.25 m of closed canopy + long shaft + curved hook handle, leaning
      // by the porch post north of the door (base x -5.95 z -16.75, top x -6.75 y 2.22 z -17.05).
      // Sinta stands at (-5.15, -17.9): from the hook camera (north-east) the umbrella reads fully
      // beside her body at ~26% frame x, never aligned behind her head; it clears the door
      // (z -19.58..-18.42), the porch post (-5.85,-17.15) and the moved flower pot (-5.72,-16.3).
      const base = V(-5.95, 0.14, -16.75), top = V(-6.75, 2.22, -17.05);
      const axis = top.clone().sub(base), len = axis.length(); axis.normalize();
      const at = (u: number) => base.clone().addScaledVector(axis, u * len);
      b.add(cylBetween(at(0.02), at(1.0), 0.028, 0.02), M.dark); // long shaft
      const canopyClosed = new THREE.CylinderGeometry(0.035, 0.17, len * 0.62, 12);
      const cm = new THREE.Matrix4().compose(at(0.69),
        new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), axis), V(1, 1, 1));
      b.add(canopyClosed, lam("bigUmbrella", () => ({ color: "#7b5ac9" })), cm); // fat closed canopy, violet
      const strap = new THREE.TorusGeometry(0.145, 0.028, 8, 18);
      b.add(strap, M.yellow, new THREE.Matrix4().compose(at(0.5),
        new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), axis), V(1, 1, 1)));
      const tipG = new THREE.ConeGeometry(0.045, 0.22, 10);
      b.add(tipG, M.metal, new THREE.Matrix4().compose(at(1.03),
        new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), axis), V(1, 1, 1)));
      const hook = new THREE.TorusGeometry(0.14, 0.032, 8, 18, Math.PI * 1.25);
      b.add(hook, M.wood, new THREE.Matrix4().compose(at(-0.02).add(V(0.1, 0.06, 0.05)),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0.4, 0.9, 2.4)), V(1, 1, 1))); // curved handle
    }

    // ---- shopfront builder (warung + toko): facade, awning, etalase, snack shelves, sign, props ----
    const shopfront = (o: {
      z0: number; z1: number; h: number; wall: string; shutter: string; sign: string; sub: string;
      signBg: string; awnA: string; awnB: string; awnEdgeX: number; seed: number;
    }) => {
      const zc = (o.z0 + o.z1) / 2, w = o.z1 - o.z0;
      const facade = lam(`facadeShop${o.seed}`, () => ({ map: facadeHD(`shop${o.seed}`, w, o.h, { wall: o.wall, shutter: o.shutter, door: true }) }));
      b.add(boxGeo(V(-12.4, 0, o.z0), V(-7.25, o.h, o.z1), 2.5), M.beamHD);
      b.add(quad(V(-7.2, 0, o.z1), V(-7.2, 0, o.z0), V(-7.2, o.h, o.z0), V(-7.2, o.h, o.z1)), facade);
      b.add(quad(V(-6.45, o.h - 0.15, o.z1 + 0.4), V(-6.45, o.h - 0.15, o.z0 - 0.4), V(-9.9, o.h + 1.5, o.z0 - 0.4), V(-9.9, o.h + 1.5, o.z1 + 0.4), 3, 1.2), M.roofZinc);
      b.add(quad(V(-13.1, o.h - 0.15, o.z0 - 0.4), V(-13.1, o.h - 0.15, o.z1 + 0.4), V(-9.9, o.h + 1.5, o.z1 + 0.4), V(-9.9, o.h + 1.5, o.z0 - 0.4), 3, 1.2), M.roofZinc);
      // striped awning (emperan) sloping down to its edge + posts
      const awn = lam(`awning${o.seed}`, () => ({ map: stripeTex(`awning${o.seed}`, o.awnA, o.awnB), side: THREE.DoubleSide }));
      const edgeY = 2.62;
      b.add(quad(V(o.awnEdgeX, edgeY, o.z1 - 0.35), V(o.awnEdgeX, edgeY, o.z0 + 0.35),
        V(-7.3, edgeY + 0.52, o.z0 + 0.35), V(-7.3, edgeY + 0.52, o.z1 - 0.35), w / 1.4, 1), awn);
      // diagonal braces instead of ground posts: a post at the awning edge (x -4.17 toko) sat east of
      // Sinta's run line and sliced across her body for a few frames in the side-tracking shot
      for (const pz of [o.z0 + 0.65, o.z1 - 0.65])
        b.add(cylBetween(V(-7.2, 1.95, pz), V(o.awnEdgeX + 0.1, edgeY - 0.04, pz), 0.055), M.wood);
      // spanduk sign on the facade above the awning (a hanging sign at the awning edge would slice
      // through Sinta's open canopy in shot 3: canopy apex 2.31 m, radius 0.88 at x ~-4.7, z ~4.1)
      const signY = o.h - 0.25;
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(w - 1.6, 0.72),
        new THREE.MeshBasicMaterial({ map: signTex(`sign${o.seed}`, o.sign, o.sub, o.signBg, "#fff6e0") }));
      sign.position.set(-7.08, signY, zc); sign.rotation.y = Math.PI / 2;
      sign.layers.set(NOINK); R.add(sign);
      b.add(boxGeo(V(-7.16, signY - 0.4, zc - (w - 1.6) / 2), V(-7.1, signY + 0.4, zc + (w - 1.6) / 2), 0), M.wood);
      // counter + glass etalase with colourful snack jars inside
      b.add(boxGeo(V(-7.1, 0, o.z0 + 0.8), V(-6.25, 1.02, o.z1 - 1.6), 1.2), M.plank);
      b.add(boxGeo(V(-7.0, 1.02, o.z0 + 1.0), V(-6.35, 1.78, o.z0 + 4.6), 0), M.glass);
      b.add(boxGeo(V(-7.04, 1.74, o.z0 + 0.94), V(-6.31, 1.84, o.z0 + 4.66), 0), M.wood);
      for (let i = 0; i < 12; i++) {
        const jar = new THREE.CylinderGeometry(0.13, 0.13, 0.4, 10);
        b.add(jar, jarCols[i % jarCols.length],
          new THREE.Matrix4().makeTranslation(-6.68, 1.24 + Math.floor(i / 6) * 0.0, o.z0 + 1.35 + (i % 6) * 0.58));
        const lid = new THREE.CylinderGeometry(0.14, 0.14, 0.06, 10);
        b.add(lid, M.red, new THREE.Matrix4().makeTranslation(-6.68, 1.47, o.z0 + 1.35 + (i % 6) * 0.58));
      }
      // wall shelves of snack packets + hanging sachet strips from the awning
      for (let sh = 0; sh < 2; sh++) {
        b.add(boxGeo(V(-7.15, 1.55 + sh * 0.62, o.z1 - 3.4), V(-6.8, 1.62 + sh * 0.62, o.z1 - 0.7), 0), M.plank);
        for (let i = 0; i < 9; i++)
          b.add(boxGeo(V(-7.08, 1.62 + sh * 0.62, o.z1 - 3.3 + i * 0.3), V(-6.88, 2.02 + sh * 0.62, o.z1 - 3.08 + i * 0.3), 0),
            jarCols[(i + sh * 3 + o.seed) % jarCols.length]);
      }
      for (let sIdx = 0; sIdx < 3; sIdx++) {
        const sz = o.z0 + 1.0 + sIdx * 1.2; // clear of the canopy disc in shots 3-4 (z 3.2..7)
        for (let k = 0; k < 4; k++)
          b.add(boxGeo(V(o.awnEdgeX + 0.32, edgeY - 0.34 - k * 0.21, sz - 0.09), V(o.awnEdgeX + 0.36, edgeY - 0.16 - k * 0.21, sz + 0.09), 0),
            jarCols[(sIdx + k) % jarCols.length]);
      }
      // bangku, crates, galon air, ember
      for (const bz of [o.z0 + 1.6, o.z1 - 2.2]) {
        b.add(boxGeo(V(-5.85, 0.42, bz - 0.85), V(-5.45, 0.52, bz + 0.85), 0), M.plank);
        for (const dz of [-0.7, 0.7]) b.add(boxGeo(V(-5.8, 0, bz + dz - 0.07), V(-5.5, 0.42, bz + dz + 0.07), 0), M.wood);
      }
      for (let i = 0; i < 3; i++)
        b.add(boxGeo(V(-6.75, i * 0.52, o.z1 - 0.95), V(-6.2, i * 0.52 + 0.5, o.z1 - 0.4), 0), i % 2 ? M.beamHD : M.plank);
      for (let i = 0; i < 3; i++) {
        const galon = new THREE.CylinderGeometry(0.17, 0.19, 0.52, 12);
        b.add(galon, lam("galon", () => ({ color: "#7fc4e8" })),
          new THREE.Matrix4().makeTranslation(-6.55 + (i % 2) * 0.42, 0.27, o.z0 + 0.55 + Math.floor(i / 2) * 0.42));
      }
      const ember = new THREE.CylinderGeometry(0.26, 0.2, 0.34, 12, 1, true);
      b.add(ember, M.red, new THREE.Matrix4().makeTranslation(o.awnEdgeX + 0.55, 0.18, o.z1 - 0.8));
    };
    shopfront({ z0: 10, z1: 18, h: 3.5, wall: "#f7e8d0", shutter: "#c23b2e", sign: "WARUNG BU TINI",
      sub: "KOPI • MIE • JAJANAN", signBg: "#c23b2e", awnA: "#c23b2e", awnB: "#f7f1e1", awnEdgeX: -4.85, seed: 1 });
    shopfront({ z0: -2, z1: 7, h: 3.7, wall: "#e8f0e2", shutter: "#2f8a8a", sign: "TOKO BERKAH",
      sub: "SEMBAKO • PULSA • ES TEH", signBg: "#1f6e6e", awnA: "#2f8a8a", awnB: "#f7f1e1", awnEdgeX: -4.35, seed: 2 });

    // ---- motorbikes, gerobak stalls, bicycle, street props ----
    const motor = (x: number, z: number, yaw: number, body: THREE.Material) => {
      const m = new THREE.Matrix4().compose(V(x, 0, z), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), yaw), V(1, 1, 1));
      const put = (g: THREE.BufferGeometry, mat: THREE.Material) => b.add(g, mat, m);
      for (const dz of [-0.62, 0.62]) {
        // torus lies in xy plane: rotate so it rolls along local z
        const wg = new THREE.TorusGeometry(0.31, 0.085, 10, 20); wg.rotateY(Math.PI / 2); wg.translate(0, 0.33, dz);
        b.add(wg, M.dark, m);
        const hub = new THREE.CylinderGeometry(0.09, 0.09, 0.1, 10); hub.rotateZ(Math.PI / 2); hub.translate(0, 0.33, dz);
        b.add(hub, M.metal, m);
      }
      put(boxGeo(V(-0.17, 0.42, -0.55), V(0.17, 0.78, 0.35), 0), body);            // body
      put(boxGeo(V(-0.16, 0.78, -0.72), V(0.16, 0.92, 0.05), 0), M.dark);          // seat
      put(boxGeo(V(-0.2, 0.55, 0.42), V(0.2, 1.05, 0.62), 0), body);               // front shield
      put(cylBetween(V(0, 0.95, 0.55), V(0, 1.22, 0.48), 0.035), M.metal);         // steering column
      put(cylBetween(V(-0.34, 1.24, 0.46), V(0.34, 1.24, 0.46), 0.03), M.dark);    // handlebar
      for (const sx of [-1, 1]) {
        put(cylBetween(V(sx * 0.3, 1.24, 0.46), V(sx * 0.42, 1.44, 0.42), 0.018), M.metal);
        const mir = new THREE.SphereGeometry(0.075, 10, 8); mir.scale(1, 0.8, 0.35); mir.translate(sx * 0.44, 1.47, 0.42);
        b.add(mir, M.metal, m);
      }
      const lamp = new THREE.SphereGeometry(0.09, 10, 8); lamp.translate(0, 1.02, 0.66);
      b.add(lamp, M.yellow, m);
      put(boxGeo(V(-0.24, 0.3, -0.95), V(0.24, 0.62, -0.68), 0), M.teal);          // rear box
      put(cylBetween(V(0.12, 0.3, -0.1), V(0.34, 0.02, -0.28), 0.03), M.metal);    // stand
    };
    motor(-5.15, 19.3, 0.12, M.red);       // by the warung (clear of Sinta's run line x -5.05, z <= 13.6)
    motor(-5.3, -3.6, -0.08, M.blue);      // by the toko
    motor(5.2, 33.2, Math.PI + 0.1, M.teal);
    motor(5.15, 15.8, Math.PI - 0.12, M.coral); // east sidewalk: golden-shot background/foreground edge
    const gerobak = (x: number, z: number, yaw: number, seed: number) => {
      const m = new THREE.Matrix4().compose(V(x, 0, z), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), yaw), V(1, 1, 1));
      const put = (g: THREE.BufferGeometry, mat: THREE.Material) => b.add(g, mat, m);
      put(boxGeo(V(-0.75, 0.55, -1.15), V(0.75, 1.25, 1.15), 1), M.beamHD);        // cart body
      put(boxGeo(V(-0.68, 1.25, -0.5), V(0.68, 1.85, 0.75), 0), M.glass);          // glass case
      put(boxGeo(V(-0.72, 1.83, -0.54), V(0.72, 1.92, 0.79), 0), M.wood);
      for (let i = 0; i < 8; i++) {
        const jar = new THREE.CylinderGeometry(0.11, 0.11, 0.34, 10);
        jar.translate(-0.42 + (i % 4) * 0.28, 1.45, -0.28 + Math.floor(i / 4) * 0.55);
        b.add(jar, jarCols[(i + seed) % jarCols.length], m);
      }
      const awn = lam(`gerobakAwn${seed}`, () => ({ map: stripeTex(`gerobakAwn${seed}`, "#e8b93a", "#f7f1e1"), side: THREE.DoubleSide }));
      put(quad(V(-1.15, 2.42, 1.45), V(1.15, 2.42, 1.45), V(1.15, 2.78, -1.25), V(-1.15, 2.78, -1.25), 2, 1), awn);
      for (const sx of [-1, 1]) for (const sz of [-1, 1])
        put(cylBetween(V(sx * 0.95, 0.5, sz * 1.25), V(sx * 1.05, 2.5, sz * 1.32), 0.04), M.wood);
      for (const sx of [-1, 1]) {
        const wheel = new THREE.TorusGeometry(0.42, 0.06, 8, 18); wheel.rotateY(Math.PI / 2); wheel.translate(sx * 0.82, 0.44, 0.55);
        b.add(wheel, M.dark, m);
        put(cylBetween(V(sx * 0.6, 0.55, -1.15), V(sx * 0.6, 0.06, -1.7), 0.04), M.wood); // legs / handles
      }
      put(boxGeo(V(-0.5, 0.42, 1.55), V(0.5, 0.52, 1.95), 0), M.plank);            // bangku
    };
    gerobak(5.0, -7, -Math.PI / 2, 3);     // far stall in the hook shot (east)
    gerobak(5.3, 8.6, -Math.PI / 2, 4);   // awning edge x 3.85: clear of the shot-2 tracking camera (x 3.3)   // passes in the tracking shot
    // bicycle leaning on a fence, cones, bak sampah, crates along the street
    {
      const bx = 6.15, bz = 24.5;
      for (const dz of [-0.55, 0.55]) {
        const wheel = new THREE.TorusGeometry(0.36, 0.035, 8, 20); wheel.rotateY(Math.PI / 2);
        b.add(wheel, M.dark, new THREE.Matrix4().makeTranslation(bx, 0.37, bz + dz));
      }
      b.add(cylBetween(V(bx, 0.37, bz - 0.55), V(bx, 0.95, bz - 0.1), 0.03), M.red);
      b.add(cylBetween(V(bx, 0.95, bz - 0.1), V(bx, 0.42, bz + 0.12), 0.03), M.red);
      b.add(cylBetween(V(bx, 0.42, bz + 0.12), V(bx, 0.37, bz + 0.55), 0.03), M.red);
      b.add(cylBetween(V(bx, 0.42, bz + 0.12), V(bx, 1.02, bz + 0.42), 0.03), M.metal);
      b.add(boxGeo(V(bx - 0.09, 0.98, bz - 0.28), V(bx + 0.09, 1.05, bz + 0.02), 0), M.dark);
    }
    for (const [cx, cz] of [[3.9, -2.5], [-3.9, 20.5], [3.9, 27.5]] as const) {
      const cone = new THREE.ConeGeometry(0.24, 0.62, 14);
      b.add(cone, M.coral, new THREE.Matrix4().makeTranslation(cx, 0.33, cz));
      const band = new THREE.CylinderGeometry(0.155, 0.185, 0.14, 14);
      b.add(band, M.white, new THREE.Matrix4().makeTranslation(cx, 0.36, cz));
    }
    for (const [cx, cz] of [[-5.9, 8.9], [5.9, -3.5], [-5.9, 31.5]] as const) {
      const bin = new THREE.CylinderGeometry(0.34, 0.28, 0.78, 12);
      b.add(bin, M.teal, new THREE.Matrix4().makeTranslation(cx, 0.4, cz));
      const lid = new THREE.CylinderGeometry(0.37, 0.37, 0.08, 12);
      b.add(lid, M.dark, new THREE.Matrix4().makeTranslation(cx, 0.83, cz));
    }
    // low flower pots on the west sidewalk edge: foreground interest at the bottom of the closer
    // v4 framings (never tall enough to cover a face/caption), all clear of Sinta's paths
    // (hook stand x -5.15, run line x -5.05, tracking x >= -4.4) and of every camera position
    for (const [px, pz] of [[-4.15, -20.6], [-4.15, 6.9], [-4.15, 12.3],
      [-4.15, 22.6], [-4.15, 28.9], [4.15, -13.8], [4.15, 25.8]] as const) {
      const pot = new THREE.CylinderGeometry(0.24, 0.18, 0.36, 10);
      b.add(pot, M.coral, new THREE.Matrix4().makeTranslation(px, 0.18, pz));
      const bush = new THREE.SphereGeometry(0.32, 10, 8); bush.scale(1, 0.72, 1);
      b.add(bush, M.leaf2, new THREE.Matrix4().makeTranslation(px, 0.52, pz));
      for (let k = 0; k < 3; k++) {
        const fl = new THREE.SphereGeometry(0.075, 8, 6);
        b.add(fl, jarCols[k % jarCols.length],
          new THREE.Matrix4().makeTranslation(px + (k - 1) * 0.17, 0.68 + (k % 2) * 0.08, pz + (k - 1) * 0.1));
      }
    }
    // foreground leaf clusters (toggled per shot): branch + leaf balls high at the frame edge
    for (const fg of FOREGROUND) {
      const fb = new Batch();
      const [fx, , fz] = fg.pos, s = fg.s ?? 3;
      fb.add(cylBetween(V(fx + 1.6, 5.2, fz - 1.2), V(fx, 3.9, fz), 0.09, 0.05), M.bark);
      for (let i = 0; i < 5; i++) {
        const r = s * (0.34 - i * 0.03), a = (fg.yaw ?? 0) + i * 1.45;
        const g = new THREE.SphereGeometry(r, 12, 9); g.scale(1, 0.72, 1);
        fb.add(g, [M.leaf1, M.leaf2, M.leaf3][i % 3],
          new THREE.Matrix4().makeTranslation(fx + Math.cos(a) * s * 0.32, 4.1 + (i % 2) * 0.55, fz + Math.sin(a) * s * 0.32));
      }
      const grp = new THREE.Group(); fb.build(grp, false); grp.visible = false;
      this.fgs.push({ o: grp, a: fg.a, b: fg.b }); R.add(grp);
    }
    b.build(R);
    // sagging power wires along the poles (two lines on the crossarm)
    for (const xo of [-0.85, 0.85]) for (let i = 0; i < poleTops.length - 1; i++) {
      const a = poleTops[i], c = poleTops[i + 1];
      const pts = Array.from({ length: 13 }, (_, k) => { const u = k / 12;
        return V(a[0] + xo, a[1] - Math.sin(u * Math.PI) * 0.8, a[2] + (c[2] - a[2]) * u); });
      const s = new Strand(13, 0.032, 0.032, lam("wire", () => ({ color: "#2c2430" })), 1, false);
      s.set(pts); R.add(s.mesh);
    }

    // ---- wet road + puddles + ripples (opacity follows wetAt/rainAt; own materials per World for xfade) ----
    for (const [x0, x1, y] of [[-3.5, 3.5, 0.012], [-5.6, -3.5, 0.032], [3.5, 5.6, 0.032]] as const) {
      const wm = new THREE.MeshBasicMaterial({ color: "#93a9c4", transparent: true, opacity: 0, depthWrite: false });
      const wet = new THREE.Mesh(quadUp(x0, x1, -60, 60, 1, 1, y), wm);
      wet.renderOrder = 1; wet.layers.set(NOINK); R.add(wet); this.wetMats.push(wm);
    }
    this.puddleMat = new THREE.MeshPhongMaterial({ color: "#8fc6e4", specular: "#ffffff", shininess: 110,
      transparent: true, opacity: 0, depthWrite: false });
    const puddleSpots: [number, number, number][] = [];
    // deterministic foreground puddles for the closer v4 framings: hook, warung/crosswalk, run line,
    // tracking, golden stroll and tail — reflective foreground instead of empty black road
    for (const [x, z, r] of [[-2.5, -16.9, 1.05], [-3.7, -18.7, 0.85], [-1.7, -19.4, 0.8],
      [-2.7, 10.9, 1.0], [-0.6, 11.6, 0.85], [-4.9, 5.6, 0.8], [-5.0, 7.6, 0.85], [-5.0, 9.6, 0.8],
      [-4.9, 11.6, 0.75], [-2.6, 6.4, 0.9], [-1.9, 9.8, 0.85], [-2.9, 17.8, 0.9], [-2.7, 23.4, 0.9],
      [-2.8, 28.6, 0.85], [-2.6, 32.8, 0.9], [0.4, 35.6, 0.8]] as const) {
      puddleSpots.push([x, z, r]);
      const g = new THREE.CircleGeometry(r, 20); g.rotateX(-Math.PI / 2); g.scale(1, 1, 0.62);
      const p = new THREE.Mesh(g, this.puddleMat);
      p.position.set(x, Math.abs(x) > 3.5 ? 0.04 : 0.02, z); p.renderOrder = 2; p.layers.set(NOINK);
      R.add(p);
    }
    for (let i = 0; i < 30; i++) {
      const sd = hh(i, 91), x = sd < 0.55 ? -3 + hh(i, 92) * 6 : (i % 2 ? 1 : -1) * (4 + hh(i, 92) * 1.2);
      const z = -34 + i * 2.7 + hh(i, 93) * 1.8, r = 0.55 + hh(i, 94) * 0.95;
      puddleSpots.push([x, z, r]);
      const g = new THREE.CircleGeometry(r, 20); g.rotateX(-Math.PI / 2); g.scale(1, 1, 0.62);
      const p = new THREE.Mesh(g, this.puddleMat);
      p.position.set(x, Math.abs(x) > 3.5 ? 0.04 : 0.02, z); p.renderOrder = 2; p.layers.set(NOINK);
      R.add(p);
    }
    this.rippleMat = new THREE.MeshBasicMaterial({ color: "#dff2ff", transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
    const ringGeo = new THREE.RingGeometry(0.4, 0.47, 22); ringGeo.rotateX(-Math.PI / 2);
    this.ripples = new THREE.InstancedMesh(ringGeo, this.rippleMat, 110);
    this.ripples.frustumCulled = false; this.ripples.renderOrder = 3; this.ripples.layers.set(NOINK);
    R.add(this.ripples);
    // ---- rain streaks (instanced, slanted; exclusion zones applied per frame) ----
    this.rainMat = new THREE.MeshBasicMaterial({ color: "#cfe8ff", transparent: true, opacity: 0, depthWrite: false });
    // thicker/longer streaks (was r0.0095 x 0.55: near-invisible in the hook still)
    this.rain = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.013, 0.013, 0.68, 5), this.rainMat, 850);
    this.rain.frustumCulled = false; this.rain.renderOrder = 4; this.rain.layers.set(NOINK);
    R.add(this.rain);
    this.drips = new THREE.InstancedMesh(new THREE.SphereGeometry(0.02, 8, 6),
      new THREE.MeshBasicMaterial({ color: "#dff2ff", transparent: true, opacity: 0.85, depthWrite: false }), 28);
    this.drips.frustumCulled = false; this.drips.renderOrder = 4; this.drips.layers.set(NOINK);
    R.add(this.drips);
    // ---- golden dust motes ----
    {
      const n = 240, pos = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) pos.set([-7 + hh(i, 95) * 14, 0.3 + hh(i, 96) * 4.2, -30 + hh(i, 97) * 75], i * 3);
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      this.dustMat = new THREE.PointsMaterial({ color: "#ffd9a0", size: 0.045, transparent: true, opacity: 0, depthWrite: false });
      this.dust = new THREE.Points(g, this.dustMat);
      this.dust.frustumCulled = false; this.dust.layers.set(NOINK); R.add(this.dust);
    }

    // ---- the mini folding umbrella (dynamic; grip at group origin, shaft +y) ----
    // Full open: shaft 0.86, canopy rim y +0.60 (world 1.89), apex +1.02 (world 2.31), radius 0.88.
    // Sinta crown 1.51 at 0.28 m from the shaft axis: canopy surface there is y 2.18 — 0.67 m clear.
    const canopyMat = lam("miniCanopy", () => ({
      map: ctex("miniCanopy", 768, 128, (g) => {
        for (let i = 0; i < 12; i++) { g.fillStyle = i % 2 ? "#f7f1e1" : "#12b5a5"; g.fillRect(i * 64, 0, 64, 128); }
        g.fillStyle = "rgba(20,60,60,0.25)"; g.fillRect(0, 112, 768, 16); // rim band
      }), side: THREE.DoubleSide }));
    const shaftGeo = new THREE.CylinderGeometry(0.016, 0.016, 1, 8); shaftGeo.translate(0, 0.5, 0);
    this.shaft = new THREE.Mesh(shaftGeo, M.metal); this.shaft.castShadow = true;
    const hookGeo = new THREE.TorusGeometry(0.055, 0.016, 8, 16, Math.PI * 1.3);
    const hook = new THREE.Mesh(hookGeo, lam("miniHandle", () => ({ color: "#f26d5b" })));
    hook.position.set(0.045, -0.045, 0); hook.rotation.z = 2.5;
    // grip sleeve + finger rings at the group origin (= Sinta's raised hand anchor): the handle is
    // visibly held, never floating beside the hand, in the click close-ups
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.17, 12),
      lam("miniHandle", () => ({ color: "#f26d5b" })));
    grip.castShadow = true;
    const fingers: THREE.Mesh[] = [];
    for (const fy of [-0.04, 0.005, 0.05]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.037, 0.0125, 8, 16),
        lam("sintaSkin", () => ({ color: "#d9a877" })));
      ring.rotation.x = Math.PI / 2; ring.position.y = fy;
      fingers.push(ring);
    }
    const canopyGeo = new THREE.ConeGeometry(1, 0.42, 24, 1, true); canopyGeo.translate(0, 0.21, 0); // rim y0, apex y0.42
    this.canopy = new THREE.Mesh(canopyGeo, canopyMat); this.canopy.castShadow = true;
    const tipGeo = new THREE.ConeGeometry(0.028, 0.16, 10); tipGeo.translate(0, 0.08, 0);
    this.tip = new THREE.Mesh(tipGeo, M.metal);
    const runnerGeo = new THREE.CylinderGeometry(0.035, 0.035, 0.09, 10);
    this.runner = new THREE.Mesh(runnerGeo, lam("miniRunner", () => ({ color: "#f2c230" })));
    const ribGeo = new THREE.CylinderGeometry(0.008, 0.008, 1, 5); ribGeo.translate(0, 0.5, 0);
    for (let i = 0; i < 8; i++) { const rib = new THREE.Mesh(ribGeo, M.dark); this.ribs.push(rib); this.umbrella.add(rib); }
    this.umbrella.add(this.shaft, hook, grip, ...fingers, this.canopy, this.tip, this.runner);
    this.umbrella.visible = false;
    R.add(this.umbrella);
    // ---- the capsule (segenggaman: 0.30 m long, r 0.058, strap + click button) ----
    {
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.2, 14),
        lam("capsuleBody", () => ({ color: "#12b5a5" })));
      const capT = new THREE.Mesh(new THREE.SphereGeometry(0.058, 14, 10), lam("capsuleCap", () => ({ color: "#0e9484" })));
      capT.position.y = 0.1; capT.scale.y = 0.85;
      const capB = capT.clone(); capB.position.y = -0.1;
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.055, 14),
        lam("capsuleBand", () => ({ color: "#f7f1e1" })));
      band.position.y = 0.02;
      const strap = new THREE.Mesh(new THREE.TorusGeometry(0.062, 0.013, 8, 18),
        lam("capsuleStrap", () => ({ color: "#f26d5b" })));
      strap.rotation.x = Math.PI / 2; strap.position.y = -0.055;
      const button = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.025, 10),
        lam("capsuleButton", () => ({ color: "#f2c230" })));
      button.rotation.z = Math.PI / 2; button.position.set(0.062, -0.02, 0);
      // finger rings around the lower capsule: held segenggaman, not floating above the hand
      const gripRings: THREE.Mesh[] = [];
      for (const fy of [-0.085, -0.04]) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.014, 8, 18),
          lam("sintaSkin", () => ({ color: "#d9a877" })));
        ring.rotation.x = Math.PI / 2; ring.position.y = fy;
        gripRings.push(ring);
      }
      this.capsule.add(body, capT, capB, band, strap, button, ...gripRings);
      this.capsule.traverse((o) => { if (o instanceof THREE.Mesh) o.castShadow = true; });
      this.capsule.visible = false;
      R.add(this.capsule);
    }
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
    const rain = rainAt(id, f), wet = wetAt(id, f);
    // ---- light rig (template), dimmed by rain ----
    const K = LOOK[s.light], sunDir = this.shotSun(id, s, L);
    this.hemi.color.set(L.sky); this.hemi.groundColor.set(L.ground);
    this.hemi.intensity = L.hemiI * (1 - 0.35 * rain);
    this.sun.color.set(L.sunCol); this.sun.intensity = L.sunI * (1 - 0.55 * rain);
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
    // ---- sky, fog, sun, clouds (rain greys the day preset) ----
    const su = this.skyMat.uniforms;
    const grey = ["#9fb2c4", "#8ba0b5", "#72879c", "#5d7288", "#4c6176"];
    K.sky.c.forEach((h, i) => {
      untone(h, su["c" + i].value);
      if (rain > 0) su["c" + i].value.lerp(untone(grey[i], new THREE.Color()), rain * 0.88);
    });
    const e = K.sky.e.map((deg) => THREE.MathUtils.degToRad(deg));
    su.e.value.set(e[1], e[2], e[3], e[4]);
    this.sky.position.copy(cam.position);
    untone(L.fog, this.fog.color);
    if (rain > 0) this.fog.color.lerp(untone("#93a7ba", new THREE.Color()), rain * 0.85);
    this.fog.near = L.fogNear - 7 * rain; this.fog.far = L.fogFar - 150 * rain;
    scene.fog = this.fog; scene.background = null;
    const golden = s.light === "golden";
    this.sunDisc.visible = this.sunHalo.visible = golden;
    if (this.sunDisc.visible) {
      this.sunDisc.position.copy(cam.position).addScaledVector(sunDir, 900);
      this.sunDisc.scale.setScalar(2 * 900 * Math.tan(THREE.MathUtils.degToRad(1.7)));
      this.sunHalo.position.copy(this.sunDisc.position); this.sunHalo.scale.setScalar(2 * 900 * Math.tan(THREE.MathUtils.degToRad(24)));
      (this.sunHalo.material as THREE.SpriteMaterial).color.set(L.sunDisc).multiplyScalar(1.3);
    }
    for (let i = 0; i < this.clouds.length; i++) {
      const m = this.clouds[i], mat = m.material as THREE.MeshBasicMaterial;
      m.lookAt(cam.position.x, m.position.y, cam.position.z);
      mat.map = this.cloudMaps[s.light][i % 4];
      const g = 1.1 - 0.62 * rain;
      mat.color.setRGB(g, g, g * (1 + 0.06 * rain));
    }
    for (const g of this.fgs) g.o.visible = f >= g.a && f < g.b && g.a < s.b && g.b > s.a;
    this.dustMat.opacity = golden ? 0.55 : 0;
    if (golden) this.dust.position.y = 0.15 * Math.sin(t * 0.4);

    // ---- Sinta anchor vectors: card faces the camera, so screen-right / toward-camera are world axes ----
    const sp = sintaAt(id, f);
    const right = V(0, 0, 0).setFromMatrixColumn(cam.matrixWorld, 0); right.y = 0; right.normalize();
    const toCam = V(cam.position.x - sp.x, 0, cam.position.z - sp.z).normalize();
    const bob = (id === 4 || id === 5 || (id === 6 && f < 1180)) ? 0.02 * Math.cos(4 * Math.PI * (sp.z / 1.35)) : 0;
    // raised right hand: design (443, 314) -> +0.28 m screen-right, y 1.29, 0.16 m in front of the
    // card plane (clearance so the opening canopy rim never slices the head card). Cast keeps
    // wave = 0 whenever the umbrella/capsule is held, so this anchor is the exact grip point.
    const hand = V(sp.x, 0, sp.z).addScaledVector(right, 0.28).addScaledVector(toCam, 0.16);
    hand.y = 1.29 + bob;
    // selempang bag mouth: design (405, 682) -> +0.21 m screen-right, y 0.60
    const bagMouth = V(sp.x, 0, sp.z).addScaledVector(right, 0.21).addScaledVector(toCam, 0.14);
    bagMouth.y = 0.6 + bob;

    // ---- mini umbrella + capsule pose ----
    const um = umbrellaAt(id, f);
    const o = um.o;
    const overshoot = o > 0 && o < 1 ? 1 + 0.07 * Math.sin(o * Math.PI) * (1 - o) : 1;
    const radius = (0.08 + 0.8 * (1 - (1 - o) ** 3)) * overshoot;      // 0.08 -> 0.88
    const shaftLen = 0.34 + 0.52 * Math.sqrt(o);                        // 0.34 -> 0.86
    const rimY = shaftLen - 0.26;                                       // rim +0.60 at full open
    this.umbrella.visible = um.show && o > 0.02;
    this.capsule.visible = um.show && o <= 0.02;
    if (this.umbrella.visible) {
      this.umbrella.position.copy(hand);
      // tilt the canopy a touch toward the camera + a gentle sway around the grip (the grip itself
      // never leaves the hand); sway is damped while opening so the rim cannot dip into the crown
      const tiltQ = new THREE.Quaternion().setFromAxisAngle(right, -0.08);
      const swayQ = new THREE.Quaternion().setFromAxisAngle(toCam,
        (0.035 * Math.sin(t * 1.7) + (id === 6 && f >= 1285 ? 0.02 * Math.sin(t * 2.1) : 0)) * (0.35 + 0.65 * o));
      this.umbrella.quaternion.copy(swayQ).multiply(tiltQ);
      this.shaft.scale.set(1, shaftLen, 1);
      this.canopy.position.y = rimY;
      this.canopy.scale.set(radius, 1.15 - 0.15 * o, radius);
      this.tip.position.y = rimY + 0.42 * (1.15 - 0.15 * o);
      this.runner.position.y = Math.max(0.12, rimY - 0.2);
      // ribs inset under the canopy (end at 92% of the radius, tucked 0.03 above the rim plane)
      // so no rib tip can poke past the canopy edge toward a face; the starburst in the round-1
      // stills was the click fxBurst (removed in cast.ts), these only seam the canopy underside
      const ribLen = Math.hypot(radius * 0.92, 0.42 * (1.15 - 0.15 * o) - 0.03);
      const apex = V(0, rimY + 0.42 * (1.15 - 0.15 * o), 0);
      this.ribs.forEach((rib, i) => {
        const a = (i / 8) * Math.PI * 2 + 0.39;
        const rimPt = V(Math.cos(a) * radius * 0.92, rimY + 0.03, Math.sin(a) * radius * 0.92);
        rib.position.copy(apex);
        rib.quaternion.setFromUnitVectors(V(0, 1, 0), rimPt.sub(apex).normalize());
        rib.scale.set(1, ribLen, 1);
      });
    }
    if (this.capsule.visible) {
      const carry = smooth(um.carry);
      const pos = bagMouth.clone().lerp(hand, carry);
      pos.y += Math.sin(carry * Math.PI) * 0.22 + 0.1; // arc out of the bag, capsule centre above the grip
      pos.addScaledVector(toCam, Math.sin(carry * Math.PI) * 0.12); // swings clear of the card plane
      this.capsule.position.copy(pos);
      // yaw + 0.85 turns the yellow click button toward camera-right so the grip + button read
      this.capsule.rotation.set(0.5 * (1 - carry), Math.atan2(toCam.x, toCam.z) + 0.85 * carry, 0.35 * (1 - carry));
      const shrink = um.carry < 0.04 ? 0.55 + 0.45 * (um.carry / 0.04) : 1; // tucked into the bag at carry 0
      this.capsule.scale.setScalar(shrink);
    }

    // ---- rain, ripples, puddles, wet ground, canopy drips ----
    this.rainMat.opacity = 0.88 * rain; // first hook drops (rain 0.75) must already read in frame 0
    this.rain.visible = rain > 0.01;
    if (this.rain.visible) {
      const canopyC = hand.clone(); canopyC.y = 0;
      const slant = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, 0.16));
      for (let i = 0; i < 850; i++) {
        const hx = (hh(i, 41) - 0.5) * 19, hz = (hh(i, 42) - 0.5) * 25; // denser in-frame (was 27x34 m)
        const y = 9.5 - ((hh(i, 43) * 9.5 + t * (7 + hh(i, 44) * 2.5)) % 9.5);
        const x = focus.x + hx + (9.5 - y) * 0.14, z = focus.z + hz;
        let hide = false;
        if (um.show && o > 0.45 && y < 2.1 && Math.hypot(x - canopyC.x, z - canopyC.z) < radius + 0.06) hide = true; // canopy shadow
        if (x < -4.3 && x > -7.4 && z > -1.7 && z < 6.7 && y < 2.8) hide = true;   // under the toko emperan
        if (x < -4.8 && x > -7.4 && z > 10.3 && z < 17.7 && y < 2.7) hide = true;  // under the warung awning
        if (Math.abs(x) > 7.1 && y < 5.2) hide = true;                             // inside the house rows
        const sc = hide ? 0 : 0.8 + hh(i, 45) * 0.7;
        this.m4.compose(this.v.set(x, y, z), slant, this.v2.set(1, sc, 1));
        this.rain.setMatrixAt(i, this.m4);
      }
      this.rain.instanceMatrix.needsUpdate = true;
    }
    this.rippleMat.opacity = 0.5 * rain;
    this.ripples.visible = rain > 0.02;
    if (this.ripples.visible) {
      for (let i = 0; i < 110; i++) {
        const x = focus.x + (hh(i, 51) - 0.5) * 15, z = focus.z + (hh(i, 52) - 0.5) * 26;
        const u = (t * 1.4 + hh(i, 53)) % 1;
        const sc = 0.25 + u * 1.15;
        this.m4.compose(this.v.set(x, Math.abs(x) > 3.5 ? 0.045 : 0.025, z), this.q.identity(), this.v2.set(sc, 1, sc * 0.7));
        this.ripples.setMatrixAt(i, this.m4);
      }
      this.ripples.instanceMatrix.needsUpdate = true;
    }
    this.puddleMat.opacity = 0.9 * wet;
    for (const wm of this.wetMats) wm.opacity = 0.26 * wet; // wet sheen lifts the road out of black
    const dripping = um.show && o > 0.9 && rain > 0.3;
    this.drips.visible = dripping;
    if (dripping) {
      for (let i = 0; i < 28; i++) {
        const a = (i / 28) * Math.PI * 2 + hh(i, 61) * 0.2;
        const fall = (t * 1.9 + hh(i, 62)) % 1;
        const x = hand.x + Math.cos(a) * radius * 0.99, z = hand.z + Math.sin(a) * radius * 0.99;
        const y = 1.92 - fall * 1.85;
        const sc = fall < 0.12 ? fall / 0.12 : 1;
        this.m4.compose(this.v.set(x, y, z), this.q.identity(), this.v2.set(sc, sc * (1 + fall * 1.6), sc));
        this.drips.setMatrixAt(i, this.m4);
      }
      this.drips.instanceMatrix.needsUpdate = true;
    }

    // ---- cast + effects (template posing) ----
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
