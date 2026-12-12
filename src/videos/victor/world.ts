// Victor Lustig world: Paris street + Eiffel lattice, grand hotel, Andre home,
// station + dynamic train, America skyline, Alcatraz cell. Painted 3D sets in
// our usual treatment (lights.ts LOOK, ink outlines, card actors).
import * as THREE from "three";
import { Batch, boxGeo, quad, V, lam, Kit } from "./build";
import { ctex, planksHD, beamHD, roofHD, facadeHD, cobbleHD, stoneHD, cloudHD } from "./paint";
import { LIGHTS, LOOK, LightPreset } from "./lights";
import { TONE, CHAR, twoTone, untone } from "./shade";
import { NOINK } from "./ink";
import { Pool, Actor, Fx, stage } from "./cast";
import { FPS, SHOTS, camAt, FOREGROUND, ShotDef, trainAt } from "./story";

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
  private train: THREE.Group; private flames: THREE.Group; private chandelier: THREE.Group;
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
    const solid = (key: string, color: string) => lam(key, () => ({ color }));
    M.cobble = lam("cobbleVictor", () => ({ map: cobbleHD(), side: THREE.DoubleSide }));
    M.parquet = lam("parquetVictor", () => ({ map: planksHD(), side: THREE.DoubleSide }));
    M.plank = lam("planksHD", () => ({ map: planksHD() }));
    M.wood = lam("woodDarkVictor", () => ({ map: beamHD() }));
    M.stone = lam("stoneVictor", () => ({ map: stoneHD("stoneVictor"), side: THREE.DoubleSide }));
    M.iron = solid("ironVictor", "#4a3b30"); M.ironDark = solid("ironDarkVictor", "#33291f");
    M.bronze = solid("bronzeVictor", "#6a4f33"); M.gold = solid("goldVictor", "#d9a83c");
    M.cream = solid("creamVictor", "#f2dfba"); M.white = solid("whiteVictor", "#f7f1e1");
    M.red = solid("redVictor", "#b03a30"); M.teal = solid("tealVictor", "#2f7a7a");
    M.green = solid("greenVictor", "#4c8a3c"); M.leaf = solid("leafVictor", "#558f3e"); M.leaf2 = solid("leaf2Victor", "#6aa84c");
    M.bark = solid("barkVictor", "#6e4a2e"); M.slate = lam("slateVictor", () => ({ map: roofHD("#5a6474", true), side: THREE.DoubleSide }));
    M.terra = solid("terraVictor", "#b5653f"); M.paper = solid("paperVictor", "#fff6e0");
    M.money = solid("moneyVictor", "#7ab648"); M.glass = solid("glassVictor", "#bfe0ee");
    M.wallHotel = lam("wallHotel", () => ({ map: ctex("wallHotel", 512, 512, (g) => {
      g.fillStyle = "#e8d3ac"; g.fillRect(0, 0, 512, 512);
      g.fillStyle = "rgba(176,120,60,0.35)";
      for (let x = 0; x < 512; x += 64) g.fillRect(x, 0, 22, 512);
      g.fillStyle = "rgba(140,70,50,0.5)";
      for (let x = 32; x < 512; x += 64) for (let y = 32; y < 512; y += 64) { g.beginPath(); g.arc(x, y, 7, 0, 7); g.fill(); }
    }), side: THREE.DoubleSide }));
    M.wallHome = lam("wallHome", () => ({ map: ctex("wallHome", 512, 512, (g) => {
      g.fillStyle = "#d9b8a6"; g.fillRect(0, 0, 512, 512);
      g.fillStyle = "rgba(150,80,80,0.3)";
      for (let x = 0; x < 512; x += 48) g.fillRect(x, 0, 14, 512);
      g.fillStyle = "rgba(255,240,220,0.55)";
      for (let x = 24; x < 512; x += 48) for (let y = 24; y < 512; y += 48) { g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill(); }
    }), side: THREE.DoubleSide }));
    M.rug = lam("rugVictor", () => ({ map: ctex("rugVictor", 512, 384, (g) => {
      g.fillStyle = "#7a2e36"; g.fillRect(0, 0, 512, 384);
      g.strokeStyle = "#e8c45a"; g.lineWidth = 14; g.strokeRect(24, 24, 464, 336);
      g.strokeStyle = "#f2dfba"; g.lineWidth = 6; g.strokeRect(58, 58, 396, 268);
      g.fillStyle = "rgba(217,168,106,0.75)";
      for (let x = 82; x < 480; x += 38) for (let y = 82; y < 340; y += 36) { g.save(); g.translate(x, y); g.rotate(Math.PI / 4); g.fillRect(-7, -7, 14, 14); g.restore(); }
    }) }));
    let b = new Batch(); // one batch per set cluster so frustum/shadow culling can skip off-screen sets
    const box = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, mat: THREE.Material, tile = 0) =>
      b.add(boxGeo(V(x0, y0, z0), V(x1, y1, z1), tile), mat);
    const cyl = (mat: THREE.Material, x: number, y: number, z: number, r: number, h: number, seg = 12, rx = 0, rz = 0) => {
      const g = new THREE.CylinderGeometry(r, r, h, seg);
      const m = new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, rz)), V(1, 1, 1));
      b.add(g, mat, m);
    };
    const sph = (mat: THREE.Material, x: number, y: number, z: number, r: number, sx = 1, sy = 1, sz = 1) => {
      const g = new THREE.SphereGeometry(r, 14, 11); g.scale(sx, sy, sz);
      b.add(g, mat, new THREE.Matrix4().makeTranslation(x, y, z));
    };
    const beam = (a: THREE.Vector3, c: THREE.Vector3, r: number, mat: THREE.Material) => b.add(cylBetween(a, c, r, r, 6), mat);
    const sign = (text: string, x: number, y: number, z: number, w: number, h: number, bg = "#2e2a36", fg = "#ffd84a", sub = "") => {
      const key = `sign|${text}|${bg}`;
      const mat = lam(key, () => ({ map: ctex(key, 1024, Math.round(1024 * h / w), (g, ) => {
        const H = Math.round(1024 * h / w);
        g.fillStyle = bg; g.fillRect(0, 0, 1024, H);
        g.strokeStyle = fg; g.lineWidth = 16; g.strokeRect(16, 16, 992, H - 32);
        g.fillStyle = fg; g.textAlign = "center"; g.textBaseline = "middle";
        g.font = `900 ${sub ? H * 0.42 : H * 0.52}px 'Baloo 2', sans-serif`;
        g.fillText(text, 512, sub ? H * 0.36 : H * 0.52);
        if (sub) { g.font = `700 ${H * 0.26}px 'Baloo 2', sans-serif`; g.fillText(sub, 512, H * 0.74); }
      }) }));
      box(x - w / 2 - 0.07, y - h / 2 - 0.07, z - 0.09, x + w / 2 + 0.07, y + h / 2 + 0.07, z, M.wood);
      b.add(quad(V(x - w / 2, y - h / 2, z + 0.01), V(x + w / 2, y - h / 2, z + 0.01), V(x + w / 2, y + h / 2, z + 0.01), V(x - w / 2, y + h / 2, z + 0.01)), mat);
    };
    const lampPost = (x: number, z: number, s = 1) => {
      cyl(M.ironDark, x, 1.5 * s, z, 0.055 * s, 3 * s, 8);
      cyl(M.ironDark, x, 0.16 * s, z, 0.16 * s, 0.32 * s, 10);
      sph(solid("lampGlow", "#ffd98a"), x, 3.18 * s, z, 0.21 * s);
      const cap = new THREE.ConeGeometry(0.34 * s, 0.3 * s, 10);
      b.add(cap, M.ironDark, new THREE.Matrix4().makeTranslation(x, 3.48 * s, z));
    };
    const tree = (x: number, z: number, s = 1) => {
      cyl(M.bark, x, 1.1 * s, z, 0.14 * s, 2.2 * s, 8);
      sph(M.leaf, x, 2.9 * s, z, 1.05 * s, 1, 0.92, 1);
      sph(M.leaf2, x - 0.62 * s, 2.35 * s, z + 0.2, 0.72 * s);
      sph(M.leaf, x + 0.66 * s, 2.45 * s, z - 0.15, 0.78 * s);
      sph(M.leaf2, x + 0.1, 3.65 * s, z, 0.68 * s);
    };
    const crate = (x: number, y: number, z: number, w: number, h: number, d: number) => {
      box(x - w / 2, y, z - d / 2, x + w / 2, y + h, z + d / 2, M.plank, 0.8);
      box(x - w / 2 - 0.03, y + h - 0.07, z - d / 2 - 0.03, x + w / 2 + 0.03, y + h, z + d / 2 + 0.03, M.wood);
    };
    const barrel = (x: number, z: number, mat: THREE.Material = M.wood) => {
      cyl(mat, x, 0.42, z, 0.34, 0.84, 14);
      cyl(M.ironDark, x, 0.18, z, 0.355, 0.07, 14); cyl(M.ironDark, x, 0.66, z, 0.355, 0.07, 14);
    };
    const plantPot = (x: number, z: number, s = 1) => {
      cyl(M.terra, x, 0.26 * s, z, 0.34 * s, 0.52 * s, 12);
      sph(M.leaf, x, 0.95 * s, z, 0.52 * s, 1, 0.9, 1);
      sph(M.leaf2, x - 0.34 * s, 0.72 * s, z + 0.12, 0.36 * s);
      sph(M.leaf2, x + 0.36 * s, 0.78 * s, z - 0.08, 0.38 * s);
      for (let i = 0; i < 5; i++) sph(solid("flowerPink", "#e88bb0"), x + (hh(i, x) - 0.5) * 0.8 * s, (0.95 + hh(i, z) * 0.4) * s, z + 0.38 * s, 0.09 * s);
    };
    // Eiffel lattice tower: 4 curved legs, ring beams, X braces, 2 platforms, spire
    const eiffel = (cx: number, cz: number, H: number, baseW: number, mat: THREE.Material) => {
      const hw = (y: number) => (baseW / 2) * (0.13 + 0.87 * (1 - y / H) ** 1.45);
      const N = 13, pt = (sx: number, sz: number, y: number) => V(cx + sx * hw(y), y, cz + sz * hw(y) * 0.74);
      for (let i = 0; i < N; i++) {
        const y0 = (i / N) * H * 0.94, y1 = ((i + 1) / N) * H * 0.94;
        const r = (0.16 - 0.1 * (y0 / H)) * (H / 30) + 0.03;
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) beam(pt(sx, sz, y0), pt(sx, sz, y1), r * 1.5, mat);
        for (const sz of [-1, 1]) {
          beam(pt(-1, sz, y1), pt(1, sz, y1), r, mat);
          beam(pt(-1, sz, y0), pt(1, sz, y1), r * 0.62, mat);
          beam(pt(1, sz, y0), pt(-1, sz, y1), r * 0.62, mat);
        }
        for (const sx of [-1, 1]) {
          beam(pt(sx, -1, y1), pt(sx, 1, y1), r, mat);
          beam(pt(sx, -1, y0), pt(sx, 1, y1), r * 0.62, mat);
          beam(pt(sx, 1, y0), pt(sx, -1, y1), r * 0.62, mat);
        }
      }
      for (const fy of [0.2, 0.38]) {
        const y = H * fy, w = hw(y) + baseW * 0.035;
        box(cx - w, y - H * 0.008, cz - w * 0.74, cx + w, y + H * 0.008, cz + w * 0.74, mat);
        for (let i = -4; i <= 4; i++) cyl(mat, cx + (i / 4) * w, y + H * 0.022, cz + w * 0.74, H * 0.004, H * 0.045, 5);
        beam(V(cx - w, y + H * 0.045, cz + w * 0.74), V(cx + w, y + H * 0.045, cz + w * 0.74), H * 0.005, mat);
      }
      const arch = new THREE.TorusGeometry(baseW * 0.31, H * 0.011, 8, 28, Math.PI);
      b.add(arch, mat, new THREE.Matrix4().makeTranslation(cx, H * 0.015, cz + hw(0) * 0.74));
      const spire = new THREE.ConeGeometry(baseW * 0.075, H * 0.1, 10);
      b.add(spire, mat, new THREE.Matrix4().makeTranslation(cx, H * 0.985, cz));
      cyl(mat, cx, H * 1.05, cz, H * 0.006, H * 0.07, 6);
      sph(M.gold, cx, H * 1.09, cz, H * 0.014);
    };
    const haussmann = (cx: number, cz: number, w: number, h: number, d: number, wall: string, shutter: string, key: string) => {
      box(cx - w / 2, 0, cz - d, cx + w / 2, h, cz, solid("bld" + key, wall));
      const fac = lam("fac" + key, () => ({ map: facadeHD("fac" + key, w, h, { wall, shutter, door: true }) }));
      b.add(quad(V(cx - w / 2, 0, cz + 0.02), V(cx + w / 2, 0, cz + 0.02), V(cx + w / 2, h, cz + 0.02), V(cx - w / 2, h, cz + 0.02)), fac);
      // mansard roof: sloped front + flat top
      b.add(quad(V(cx - w / 2 - 0.25, h, cz + 0.25), V(cx + w / 2 + 0.25, h, cz + 0.25), V(cx + w / 2 - 0.7, h + 1.7, cz - 1.1), V(cx - w / 2 + 0.7, h + 1.7, cz - 1.1), 4, 1), M.slate);
      box(cx - w / 2 + 0.7, h + 1.68, cz - d + 0.4, cx + w / 2 - 0.7, h + 1.82, cz - 1.05, M.slate);
      box(cx - w / 2 - 0.3, h - 0.22, cz - 0.1, cx + w / 2 + 0.3, h, cz + 0.32, M.cream); // cornice
      for (let i = 0; i < Math.floor(w / 2.2); i++) {
        const bx = cx - w / 2 + 1.3 + i * 2.2;
        box(bx - 0.55, h * 0.52, cz + 0.05, bx + 0.55, h * 0.52 + 0.09, cz + 0.5, M.ironDark); // balcony slab
        for (let j = -3; j <= 3; j++) cyl(M.ironDark, bx + j * 0.16, h * 0.52 + 0.32, cz + 0.47, 0.022, 0.46, 5);
        beam(V(bx - 0.55, h * 0.52 + 0.56, cz + 0.47), V(bx + 0.55, h * 0.52 + 0.56, cz + 0.47), 0.03, M.ironDark);
        box(bx - 0.22, h + 1.8, cz - 1.9, bx + 0.22, h + 2.75, cz - 1.45, M.terra); // chimney
        cyl(M.terra, bx, h + 2.85, cz - 1.67, 0.13, 0.24, 8);
      }
    };
    // ================= PARIS STREET + EIFFEL (origin) =================
    {
      const gb = new Batch();
      gb.add(quadUp(-40, 40, -52, 18, 40, 35, -0.03), M.cobble);
      gb.add(quadUp(-40, 40, -52, -38, 40, 7, -0.01), M.leaf);
      const before = R.children.length; gb.build(R, false);
      for (let i = before; i < R.children.length; i++) (R.children[i] as THREE.Mesh).receiveShadow = false;
      eiffel(0, -31, 31, 15.5, M.bronze);
      // tower garden: hedges, paths, fountain basin in front of the legs
      for (const sx of [-1, 1]) {
        box(sx * 6.5 - 2.6, 0, -19.5, sx * 6.5 + 2.6, 0.75, -15.5, M.leaf);
        sph(M.leaf2, sx * 6.5, 0.95, -17.5, 1.5, 1.7, 0.55, 1.2);
        tree(sx * 10.5, -13, 1.25); tree(sx * 13.5, -20, 1.45);
      }
      cyl(M.stone, 0, 0.32, -14.5, 2.5, 0.64, 20);
      cyl(M.glass, 0, 0.66, -14.5, 2.25, 0.08, 20);
      cyl(M.stone, 0, 0.95, -14.5, 0.32, 1.15, 12);
      sph(M.glass, 0, 1.75, -14.5, 0.42, 1, 0.75, 1);
      // Haussmann rows leaving the tower vista open
      haussmann(-13.5, -7, 10, 10.5, 7, "#eeddbe", "#4a6a8a", "parisL1");
      haussmann(13.5, -7, 10, 11.5, 7, "#f2e2c4", "#7a4a3a", "parisR1");
      haussmann(-15, -17, 11, 12, 7, "#e8d6b2", "#3f6a5e", "parisL2");
      haussmann(15, -17, 11, 11, 7, "#efe0c0", "#5a4a7a", "parisR2");
      haussmann(-24, -3, 9, 9.5, 7, "#eeddbe", "#8a5a3a", "parisL3");
      haussmann(24, -3, 9, 10, 7, "#f2e2c4", "#4a6a8a", "parisR3");
      sign("PARIS", -4.9, 3.7, -3.4, 3.3, 1.05, "#2e2a36", "#ffd84a", "1925");
      cyl(M.ironDark, -6.7, 1.65, -3.55, 0.06, 3.3, 8); cyl(M.ironDark, -3.1, 1.65, -3.55, 0.06, 3.3, 8);
      sign("GRAND HOTEL", 8.7, 5.1, -6.8, 4.4, 1.0, "#5e2c2c", "#ffd84a");
      sign("SEMENTARA", 4.35, 2.15, -5.2, 3.1, 0.85, "#f2dfba", "#b03a30", "1889 · MAU DIBONGKAR");
      cyl(M.wood, 3.15, 0.85, -5.35, 0.07, 1.7, 8); cyl(M.wood, 5.55, 0.85, -5.35, 0.07, 1.7, 8);
      // cafe left: awning, tables, umbrellas, chairs
      {
        const awn = lam("cafeAwn", () => ({ map: ctex("cafeAwn", 256, 256, (g) => {
          for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? "#f7f1e1" : "#b03a30"; g.fillRect(i * 32, 0, 32, 256); }
        }), side: THREE.DoubleSide }));
        b.add(quad(V(-9.6, 2.75, -3.1), V(-5.2, 2.75, -3.1), V(-5.2, 3.55, -5.4), V(-9.6, 3.55, -5.4), 3, 1), awn);
        sign("CAFÉ", -7.4, 3.95, -5.35, 2.6, 0.8, "#2f4a3a", "#f7f1e1");
        for (const [tx, tz] of [[-8.3, -2.2], [-6.1, -2.5]] as const) {
          cyl(M.white, tx, 0.78, tz, 0.52, 0.07, 16); cyl(M.ironDark, tx, 0.39, tz, 0.05, 0.78, 8);
          cyl(M.wood, tx, 1.35, tz, 0.035, 1.9, 6);
          const um = new THREE.ConeGeometry(1.15, 0.5, 12);
          b.add(um, M.red, new THREE.Matrix4().makeTranslation(tx, 2.32, tz));
          for (const sx of [-1, 1]) { box(tx + sx * 0.85 - 0.24, 0.45, tz - 0.24, tx + sx * 0.85 + 0.24, 0.52, tz + 0.24, M.wood); box(tx + sx * 0.85 - 0.24, 0.52, tz + (sx > 0 ? 0.18 : -0.24), tx + sx * 0.85 + 0.24, 1.0, tz + (sx > 0 ? 0.24 : -0.18), M.wood); }
          cyl(M.white, tx + 0.2, 0.88, tz + 0.15, 0.09, 0.12, 10);
        }
      }
      // kiosk right with posters + newspaper stacks
      {
        cyl(M.teal, 6.4, 1.25, -3.1, 1.05, 2.5, 8);
        const roof = new THREE.ConeGeometry(1.45, 0.95, 8);
        b.add(roof, M.slate, new THREE.Matrix4().makeTranslation(6.4, 3.0, -3.1));
        sph(M.gold, 6.4, 3.58, -3.1, 0.14);
        for (let i = 0; i < 3; i++) {
          const px = 5.75 + i * 0.65;
          box(px - 0.27, 0.95, -2.02, px + 0.27, 1.95, -1.96, [M.red, M.gold, M.teal][i]);
          box(px - 0.2, 1.55, -1.95, px + 0.2, 1.88, -1.93, M.paper);
        }
        crate(5.15, 0, -1.7, 0.85, 0.42, 0.65); crate(5.2, 0.42, -1.72, 0.72, 0.36, 0.58);
        box(4.85, 0.8, -1.95, 5.55, 0.94, -1.45, M.paper);
      }
      // scrap-iron yard props: beams, barrels, cart (the "besi tua" of the story)
      for (let i = 0; i < 4; i++) beam(V(3.3, 0.14 + i * 0.17, -2.5 + (i % 2) * 0.22), V(5.6, 0.14 + i * 0.17, -2.9 + (i % 2) * 0.22), 0.085, M.iron);
      barrel(4.15, -1.35); barrel(4.85, -1.15, M.teal);
      crate(0.95, 0, 0.25, 0.95, 0.38, 0.8); // Andre's "naik kelas" crate
      crate(-3.6, 0, -1.9, 0.9, 0.55, 0.7); crate(-3.55, 0.55, -1.92, 0.74, 0.45, 0.6);
      barrel(-4.55, -1.55, M.red);
      // benches, lamps, trees, flower planters along the street
      for (const [bx, bz] of [[-2.9, -3.3], [3.1, -4.1]] as const) {
        box(bx - 1.05, 0.46, bz - 0.28, bx + 1.05, 0.56, bz + 0.28, M.plank, 0.7);
        box(bx - 1.05, 0.82, bz - 0.34, bx + 1.05, 0.94, bz - 0.24, M.plank, 0.7);
        for (const sx of [-0.85, 0.85]) box(bx + sx - 0.07, 0, bz - 0.26, bx + sx + 0.07, 0.46, bz + 0.26, M.ironDark);
      }
      lampPost(-4.3, -0.9); lampPost(4.45, 0.9); lampPost(-7.6, 1.6); lampPost(8.2, -4.6);
      tree(-5.9, -5.6, 1.05); tree(6.1, -6.4, 1.15); tree(-9.8, 0.6, 1.2); tree(10.2, 1.2, 1.1);
      plantPot(-2.2, -2.7, 0.95); plantPot(2.35, -3.05, 0.95); plantPot(-6.9, 0.4, 1.05); plantPot(7.3, 0.2, 1.05);
      // vintage car parked right
      {
        const cx = 8.9, cz = 2.3;
        box(cx - 1.55, 0.55, cz - 0.62, cx + 1.55, 1.12, cz + 0.62, solid("carParis", "#2e4a5e"));
        box(cx - 0.85, 1.12, cz - 0.55, cx + 0.75, 1.78, cz + 0.55, solid("carParis", "#2e4a5e"));
        box(cx - 0.78, 1.3, cz + 0.56, cx + 0.68, 1.68, cz + 0.6, M.glass);
        for (const wx of [-1.05, 1.05]) for (const wz of [-0.62, 0.62]) {
          const g = new THREE.TorusGeometry(0.34, 0.11, 8, 18);
          b.add(g, M.ironDark, new THREE.Matrix4().makeTranslation(cx + wx, 0.36, cz + wz));
          cyl(M.gold, cx + wx, 0.36, cz + wz, 0.1, 0.1, 10, Math.PI / 2);
        }
        sph(solid("lampGlow", "#ffd98a"), cx + 1.62, 0.95, cz - 0.4, 0.13); sph(solid("lampGlow", "#ffd98a"), cx + 1.62, 0.95, cz + 0.4, 0.13);
      }
    }
    b.build(R); b = new Batch();
    // furniture builders shared by interiors
    const armchair = (x: number, z: number, mat: THREE.Material) => {
      box(x - 0.52, 0.32, z - 0.42, x + 0.52, 0.62, z + 0.42, mat);
      box(x - 0.52, 0.62, z - 0.52, x + 0.52, 1.42, z - 0.3, mat);
      sph(mat, x, 0.68, z + 0.02, 0.42, 1.15, 0.42, 0.95);
      for (const sx of [-1, 1]) { cyl(mat, x + sx * 0.56, 0.78, z, 0.15, 0.85, 10, Math.PI / 2); box(x + sx * 0.56 - 0.13, 0.3, z - 0.4, x + sx * 0.56 + 0.13, 0.72, z + 0.4, mat); }
      for (const sx of [-0.42, 0.42]) for (const sz of [-0.32, 0.32]) cyl(M.wood, x + sx, 0.16, z + sz, 0.05, 0.32, 8);
    };
    const sofa = (x: number, z: number, w: number, mat: THREE.Material) => {
      box(x - w / 2, 0.32, z - 0.45, x + w / 2, 0.64, z + 0.45, mat);
      box(x - w / 2, 0.64, z - 0.56, x + w / 2, 1.5, z - 0.32, mat);
      for (let i = 0; i < 3; i++) sph(mat, x - w / 3 + i * (w / 3), 0.7, z + 0.03, 0.44, 1.05, 0.4, 0.95);
      for (const sx of [-1, 1]) { cyl(mat, x + sx * (w / 2 + 0.05), 0.82, z, 0.17, 0.92, 10, Math.PI / 2); box(x + sx * (w / 2 + 0.05) - 0.15, 0.3, z - 0.42, x + sx * (w / 2 + 0.05) + 0.15, 0.74, z + 0.42, mat); }
      for (const sx of [-w / 2 + 0.2, w / 2 - 0.2]) for (const sz of [-0.34, 0.34]) cyl(M.wood, x + sx, 0.16, z + sz, 0.05, 0.32, 8);
    };
    const painting = (x: number, y: number, z: number, w: number, h: number, c1: string, c2: string, key: string) => {
      box(x - w / 2 - 0.08, y - h / 2 - 0.08, z - 0.07, x + w / 2 + 0.08, y + h / 2 + 0.08, z, M.gold);
      const mat = lam("paint" + key, () => ({ map: ctex("paint" + key, 384, 288, (g) => {
        const gr = g.createLinearGradient(0, 0, 0, 288); gr.addColorStop(0, c1); gr.addColorStop(1, c2);
        g.fillStyle = gr; g.fillRect(0, 0, 384, 288);
        g.fillStyle = "rgba(255,240,200,0.9)"; g.beginPath(); g.arc(292, 74, 34, 0, 7); g.fill();
        g.fillStyle = "rgba(40,50,40,0.85)";
        g.beginPath(); g.moveTo(0, 288); g.lineTo(110, 150); g.lineTo(215, 288); g.closePath(); g.fill();
        g.beginPath(); g.moveTo(150, 288); g.lineTo(272, 178); g.lineTo(384, 288); g.closePath(); g.fill();
        g.strokeStyle = "rgba(60,40,30,0.9)"; g.lineWidth = 9;
        g.beginPath(); g.moveTo(192, 66); g.lineTo(158, 238); g.moveTo(192, 66); g.lineTo(226, 238); g.moveTo(168, 186); g.lineTo(216, 186); g.stroke();
      }) }));
      b.add(quad(V(x - w / 2, y - h / 2, z + 0.01), V(x + w / 2, y - h / 2, z + 0.01), V(x + w / 2, y + h / 2, z + 0.01), V(x - w / 2, y + h / 2, z + 0.01)), mat);
    };
    const bookshelf = (x: number, z: number, w: number) => {
      box(x - w / 2, 0, z - 0.24, x + w / 2, 2.7, z + 0.05, M.wood);
      const cols = [M.red, M.teal, M.gold, solid("bookPlum", "#5e3a6a"), solid("bookGreen", "#3f6a3a"), solid("bookBlue", "#2f4a7a")];
      for (let s = 0; s < 4; s++) {
        box(x - w / 2 + 0.06, 0.32 + s * 0.62, z + 0.05, x + w / 2 - 0.06, 0.4 + s * 0.62, z + 0.3, M.wood);
        let bx = x - w / 2 + 0.16;
        for (let i = 0; i < 9 && bx < x + w / 2 - 0.25; i++) {
          const bw = 0.13 + hh(i + s * 20, x) * 0.1, bh = 0.4 + hh(i, s + z) * 0.14;
          box(bx, 0.4 + s * 0.62, z + 0.08, bx + bw, 0.4 + s * 0.62 + bh, z + 0.27, cols[(i + s * 2) % 6]);
          bx += bw + 0.035;
        }
      }
    };
    // ================= GRAND HOTEL INTERIOR (x=100) =================
    {
      const gb = new Batch();
      gb.add(quadUp(90, 110, -8, 10, 10, 9, -0.02), M.parquet);
      const before = R.children.length; gb.build(R, false);
      for (let i = before; i < R.children.length; i++) (R.children[i] as THREE.Mesh).receiveShadow = false;
      box(96.4, 0.005, -3.4, 103.6, 0.045, 2.2, M.rug);
      // back + side walls, wainscot, cornice, ceiling beams
      box(90.6, 0, -6.45, 109.4, 5.4, -6.05, M.wallHotel, 3.2);
      box(90.6, 0, -6.05, 91.05, 5.4, 7, M.wallHotel, 3.2);
      box(108.95, 0, -6.05, 109.4, 5.4, 7, M.wallHotel, 3.2);
      box(90.6, 0, -6.03, 109.4, 1.05, -5.92, M.wood);
      box(90.6, 4.95, -6.03, 109.4, 5.18, -5.88, M.cream);
      for (let i = 0; i < 5; i++) box(91 + i * 4.4, 5.18, -6, 91.5 + i * 4.4, 5.42, 6.5, M.wood);
      sign("GRAND HOTEL", 99.55, 4.62, -5.9, 4.15, 0.72, "#5e2c2c", "#ffd84a");
      b.add(quad(V(90.6, 5.42, -6.45), V(109.4, 5.42, -6.45), V(109.4, 5.42, 8), V(90.6, 5.42, 8), 6, 5), lam("ceilingHotel", () => ({ color: "#e8d9bc", side: THREE.DoubleSide })));
      // tall windows; centre window frames the Eiffel silhouette
      const winTex = (key: string, tower: boolean) => lam(key, () => ({ map: ctex(key, 384, 640, (g) => {
        const gr = g.createLinearGradient(0, 0, 0, 640);
        gr.addColorStop(0, "#8fc3e8"); gr.addColorStop(0.62, "#cfe6f2"); gr.addColorStop(1, "#f2dfba");
        g.fillStyle = gr; g.fillRect(0, 0, 384, 640);
        g.fillStyle = "rgba(255,244,210,0.95)"; g.beginPath(); g.arc(308, 96, 42, 0, 7); g.fill();
        g.fillStyle = "rgba(90,110,130,0.75)";
        g.fillRect(0, 470, 120, 170); g.fillRect(272, 440, 112, 200);
        g.fillStyle = "rgba(70,90,70,0.85)"; g.fillRect(0, 590, 384, 50);
        if (tower) {
          g.strokeStyle = "#4a3826"; g.lineWidth = 17; g.lineCap = "round";
          g.beginPath(); g.moveTo(192, 70); g.lineTo(96, 600); g.moveTo(192, 70); g.lineTo(288, 600); g.stroke();
          g.lineWidth = 10;
          for (const [y, hw] of [[210, 34], [330, 58], [450, 82]] as const) { g.beginPath(); g.moveTo(192 - hw, y); g.lineTo(192 + hw, y); g.stroke(); }
          g.beginPath(); g.arc(192, 600, 74, Math.PI, 0); g.stroke();
          g.lineWidth = 8;
          g.beginPath(); g.moveTo(140, 450); g.lineTo(226, 330); g.moveTo(244, 450); g.lineTo(158, 330); g.stroke();
        }
      }) }));
      for (const [wx, tower] of [[95.9, false], [100, true], [104.1, false]] as const) {
        b.add(quad(V(wx - 1.15, 0.95, -6.0), V(wx + 1.15, 0.95, -6.0), V(wx + 1.15, 4.35, -6.0), V(wx - 1.15, 4.35, -6.0)), winTex("hotelWin" + wx, tower));
        box(wx - 1.28, 0.82, -6.02, wx + 1.28, 0.98, -5.86, M.cream);
        box(wx - 1.28, 4.32, -6.02, wx + 1.28, 4.48, -5.86, M.cream);
        for (const sx of [-1, 1]) box(wx + sx * 1.2 - 0.07, 0.95, -6.02, wx + sx * 1.2 + 0.07, 4.35, -5.88, M.cream);
        box(wx - 0.045, 0.95, -5.97, wx + 0.045, 4.35, -5.9, M.cream);
        for (const wy of [2.05, 3.2]) box(wx - 1.15, wy, -5.97, wx + 1.15, wy + 0.08, -5.9, M.cream);
        for (const sx of [-1, 1]) { // curtains
          for (let i = 0; i < 3; i++) cyl(solid("curtainRed", "#8a2f38"), wx + sx * (1.42 - i * 0.13), 2.62, -5.78, 0.11, 3.55, 8);
          sph(M.gold, wx + sx * 1.42, 1.55, -5.72, 0.1);
        }
        cyl(M.gold, wx, 4.52, -5.78, 0.045, 3.3, 8, 0, Math.PI / 2);
      }
      painting(93.1, 3.1, -5.92, 1.5, 1.15, "#f2c48a", "#7a9ab5", "hotelA");
      painting(106.9, 3.1, -5.92, 1.5, 1.15, "#a8c8e8", "#5e7a5a", "hotelB");
      // long meeting table with money, letters, candelabra
      box(98.15, 0.86, -2.9, 101.85, 0.96, -2.0, M.wood);
      for (const lx of [98.4, 101.6]) for (const lz of [-2.75, -2.15]) cyl(M.wood, lx, 0.43, lz, 0.07, 0.86, 8);
      for (let i = 0; i < 4; i++) {
        box(98.7 + i * 0.62, 0.96, -2.65, 99.18 + i * 0.62, 1.1 + (i % 2) * 0.07, -2.32, M.money);
        box(98.88 + i * 0.62, 0.96, -2.66, 99.0 + i * 0.62, 1.12 + (i % 2) * 0.07, -2.31, M.paper);
      }
      box(100.9, 0.96, -2.75, 101.55, 1.0, -2.25, M.paper);
      cyl(M.gold, 100, 1.18, -2.48, 0.05, 0.44, 8);
      for (const sx of [-0.3, 0, 0.3]) { cyl(M.white, 100 + sx, 1.5, -2.48, 0.035, 0.3, 8); sph(solid("flame", "#ffb03a"), 100 + sx, 1.72, -2.48, 0.055, 0.8, 1.35, 0.8); }
      for (const gx of [98.55, 101.45]) { cyl(M.glass, gx, 1.08, -2.18, 0.07, 0.24, 10); }
      // desk for the forged letterhead (Victor sits behind it, z=-1.78)
      box(95.65, 0.94, -1.52, 98.15, 1.04, -0.78, M.wood);
      box(95.8, 0, -1.45, 96.55, 0.94, -0.85, M.plank, 0.7);
      box(97.25, 0, -1.45, 98.0, 0.94, -0.85, M.plank, 0.7);
      for (let i = 0; i < 3; i++) box(95.88, 0.18 + i * 0.26, -0.86, 96.47, 0.36 + i * 0.26, -0.82, M.wood);
      for (let i = 0; i < 5; i++) box(96.45 + i * 0.035, 1.04 + i * 0.018, -1.42 + i * 0.02, 97.35 + i * 0.035, 1.06 + i * 0.018, -0.92 + i * 0.02, M.paper);
      cyl(M.red, 97.62, 1.13, -1.05, 0.09, 0.18, 12); sph(M.wood, 97.62, 1.27, -1.05, 0.085);
      cyl(solid("inkBottle", "#1d2a48"), 96.15, 1.12, -0.98, 0.075, 0.16, 10);
      for (let i = 0; i < 4; i++) box(97.35 + i * 0.09, 1.04, -1.48, 97.95 + i * 0.09, 1.07, -1.12, solid("envelope", "#f2e2c4"));
      cyl(M.bronze, 95.95, 1.3, -1.38, 0.04, 0.52, 8);
      { const shade = new THREE.ConeGeometry(0.3, 0.3, 12, 1, true);
        b.add(shade, M.teal, new THREE.Matrix4().makeTranslation(95.95, 1.62, -1.38)); }
      sph(solid("lampGlow", "#ffd98a"), 95.95, 1.52, -1.38, 0.1);
      // armchairs, sofa, fireplace, bookshelf, plants, columns, easel
      armchair(94.35, -1.15, solid("chairRed", "#8a3a42"));
      armchair(105.65, -1.15, solid("chairTeal", "#2f6a6a"));
      sofa(100, -4.55, 3.1, solid("sofaPlum", "#5e3a5e"));
      {
        const fx = 106.9;
        box(fx - 0.95, 0, -5.95, fx + 0.95, 1.65, -5.35, M.stone, 0.9);
        box(fx - 0.55, 0.12, -5.4, fx + 0.55, 1.05, -5.3, solid("firebox", "#241a16"));
        box(fx - 1.1, 1.65, -6.0, fx + 1.1, 1.82, -5.25, M.wood);
        for (let i = 0; i < 3; i++) beam(V(fx - 0.42 + i * 0.1, 0.22, -5.28), V(fx + 0.35 - i * 0.08, 0.34, -5.24), 0.09, M.bark);
        cyl(M.gold, fx - 0.72, 2.05, -5.62, 0.04, 0.42, 8); cyl(M.gold, fx + 0.72, 2.05, -5.62, 0.04, 0.42, 8);
        sph(solid("flame", "#ffb03a"), fx - 0.72, 2.34, -5.62, 0.06, 0.8, 1.4, 0.8);
        sph(solid("flame", "#ffb03a"), fx + 0.72, 2.34, -5.62, 0.06, 0.8, 1.4, 0.8);
        box(fx - 0.34, 1.86, -5.78, fx + 0.34, 2.5, -5.7, M.wood);
        cyl(M.white, fx, 2.18, -5.66, 0.27, 0.06, 18, Math.PI / 2);
        beam(V(fx, 2.18, -5.62), V(fx + 0.14, 2.32, -5.62), 0.025, M.ironDark);
        beam(V(fx, 2.18, -5.62), V(fx - 0.05, 2.0, -5.62), 0.025, M.ironDark);
      }
      bookshelf(92.6, -4.6, 2.4);
      plantPot(92.3, 0.6, 1.15); plantPot(107.7, 0.6, 1.15); plantPot(93.2, -5.2, 1.0); plantPot(104.9, -5.25, 0.95);
      for (const cx of [93.4, 106.6]) {
        cyl(M.cream, cx, 2.6, 1.9, 0.34, 5.2, 14);
        box(cx - 0.48, 4.95, 1.42, cx + 0.48, 5.25, 2.38, M.cream);
        box(cx - 0.48, 0, 1.42, cx + 0.48, 0.32, 2.38, M.cream);
        cyl(M.gold, cx, 4.82, 1.9, 0.4, 0.14, 14);
      }
      sign("RAHASIA", 103.9, 1.78, -3.15, 1.9, 0.72, "#2e2a36", "#ff6a5e");
      beam(V(103.25, 0, -3.35), V(103.55, 1.45, -3.22), 0.045, M.wood);
      beam(V(104.55, 0, -3.35), V(104.25, 1.45, -3.22), 0.045, M.wood);
      // wall sconces
      for (const sx of [93.1, 106.9]) { cyl(M.gold, sx, 2.15, -5.82, 0.04, 0.4, 8); sph(solid("lampGlow", "#ffd98a"), sx, 2.45, -5.78, 0.13); }
    }
    b.build(R); b = new Batch();
    // ================= ANDRE'S HOME (x=150) =================
    {
      const gb = new Batch();
      gb.add(quadUp(141, 159, -7, 9, 9, 8, -0.02), M.parquet);
      const before = R.children.length; gb.build(R, false);
      for (let i = before; i < R.children.length; i++) (R.children[i] as THREE.Mesh).receiveShadow = false;
      box(146.6, 0.005, -3.2, 153.4, 0.045, 2.0, M.rug);
      box(141.6, 0, -5.45, 158.4, 4.9, -5.05, M.wallHome, 3.0);
      box(141.6, 0, -5.05, 142.05, 4.9, 6, M.wallHome, 3.0);
      box(157.95, 0, -5.05, 158.4, 4.9, 6, M.wallHome, 3.0);
      box(141.6, 0, -5.03, 158.4, 0.95, -4.92, M.wood);
      b.add(quad(V(141.6, 4.92, -5.45), V(158.4, 4.92, -5.45), V(158.4, 4.92, 7), V(141.6, 4.92, 7), 6, 5), lam("ceilingHome", () => ({ color: "#ecdcc4", side: THREE.DoubleSide })));
      // window with curtains left, painting right
      b.add(quad(V(144.6, 1.15, -5.0), V(146.9, 1.15, -5.0), V(146.9, 3.95, -5.0), V(144.6, 3.95, -5.0)), M.glass);
      box(144.48, 1.02, -5.02, 147.02, 1.18, -4.86, M.cream);
      box(144.48, 3.92, -5.02, 147.02, 4.08, -4.86, M.cream);
      box(145.7, 1.15, -4.97, 145.8, 3.95, -4.9, M.cream);
      box(144.6, 2.5, -4.97, 146.9, 2.6, -4.9, M.cream);
      for (const sx of [-1, 1]) for (let i = 0; i < 3; i++)
        cyl(solid("curtainPlum", "#6a3a5e"), 145.75 + sx * (1.32 - i * 0.12), 2.55, -4.8, 0.105, 3.1, 8);
      painting(154.6, 3.0, -4.92, 1.9, 1.4, "#f2c48a", "#8a5a6a", "homeA");
      sofa(150, -3.55, 3.4, solid("sofaHome", "#7a4a5e"));
      armchair(146.9, -1.5, solid("chairHome", "#3f6a6a"));
      armchair(153.1, -1.5, solid("chairHome2", "#8a6a3a"));
      // tea table with teapot + cups
      cyl(M.wood, 150, 0.72, -1.7, 0.78, 0.08, 18);
      cyl(M.wood, 150, 0.36, -1.7, 0.07, 0.72, 8);
      sph(M.teal, 149.75, 0.92, -1.78, 0.2, 1, 0.82, 1);
      beam(V(149.92, 0.98, -1.78), V(150.18, 1.06, -1.78), 0.045, M.teal);
      sph(M.teal, 149.75, 1.1, -1.78, 0.07);
      for (const cx of [150.35, 149.45]) cyl(M.white, cx, 0.82, -1.45, 0.085, 0.11, 12);
      box(150.05, 0.76, -2.05, 150.55, 0.82, -1.72, M.red); // book
      // floor lamp, bookshelf, clock, plants, fireplace glow left
      cyl(M.bronze, 152.9, 0.85, -3.9, 0.045, 1.7, 8);
      { const shade = new THREE.ConeGeometry(0.42, 0.5, 14, 1, true);
        b.add(shade, solid("lampShade", "#f2c48a"), new THREE.Matrix4().makeTranslation(152.9, 1.92, -3.9)); }
      sph(solid("lampGlow", "#ffd98a"), 152.9, 1.78, -3.9, 0.14);
      bookshelf(156.3, -4.55, 2.2);
      plantPot(143.6, -0.6, 1.1); plantPot(156.6, -0.4, 1.1); plantPot(144.2, -4.3, 0.95);
      box(147.55, 0, -5.0, 148.45, 2.5, -4.68, M.wood); // grandfather clock
      cyl(M.white, 148, 2.12, -4.64, 0.3, 0.06, 18, Math.PI / 2);
      beam(V(148, 2.12, -4.6), V(148.16, 2.26, -4.6), 0.028, M.ironDark);
      box(147.88, 0.7, -4.66, 148.12, 1.55, -4.62, M.glass);
      sph(M.gold, 148, 0.95, -4.6, 0.11);
    }
    b.build(R); b = new Batch();
    // ================= STATION (x=200, train dynamic) =================
    {
      const gb = new Batch();
      gb.add(quadUp(182, 218, -16, 12, 18, 14, -0.04), M.cobble);
      gb.add(quadUp(182, 218, -5.4, -1.1, 18, 2.2, 0.0), solid("ballast", "#5e5648"));
      const before = R.children.length; gb.build(R, false);
      for (let i = before; i < R.children.length; i++) (R.children[i] as THREE.Mesh).receiveShadow = false;
      // platform + edge + canopy posts
      box(184, 0, 1.25, 216, 0.55, 9, M.stone, 2.2);
      box(184, 0.55, 1.25, 216, 0.62, 1.62, M.white);
      for (const px of [189, 195, 201, 207, 213]) {
        cyl(M.ironDark, px, 2.6, 4.6, 0.09, 4.15, 10);
        beam(V(px, 4.55, 4.6), V(px, 4.15, 1.7), 0.06, M.ironDark);
      }
      b.add(quad(V(184, 4.2, 1.55), V(216, 4.2, 1.55), V(216, 4.95, 5.6), V(184, 4.95, 5.6), 16, 2), M.slate);
      // tracks: sleepers + rails
      for (let i = 0; i < 42; i++) box(183.4 + i * 0.82, 0.02, -4.05, 183.85 + i * 0.82, 0.1, -1.75, M.wood);
      for (const rz of [-3.62, -2.18]) box(183, 0.1, rz - 0.07, 217, 0.24, rz + 0.07, solid("railSteel", "#9aa2ac"));
      // station building behind the train
      haussmann(200, -11.5, 17, 8.5, 6, "#e8d6b2", "#3f5a6a", "station");
      sign("STASIUN", 200, 7.1, -11.35, 5.2, 1.05, "#2e2a36", "#ffd84a");
      box(199.1, 8.5, -13.2, 200.9, 12.6, -11.4, solid("bldstation", "#e8d6b2"));
      { const roof = new THREE.ConeGeometry(1.65, 2.2, 4);
        b.add(roof, M.slate, new THREE.Matrix4().compose(V(200, 13.7, -12.3), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 4, 0)), V(1, 1, 1))); }
      cyl(M.white, 200, 11.3, -11.32, 0.72, 0.1, 24, Math.PI / 2);
      beam(V(200, 11.3, -11.24), V(200.42, 11.62, -11.24), 0.05, M.ironDark);
      beam(V(200, 11.3, -11.24), V(199.88, 10.82, -11.24), 0.05, M.ironDark);
      // WIENA destination board on the platform
      sign("WIENA", 195.4, 3.05, 2.05, 3.4, 1.05, "#1d3a5e", "#ffffff", "KERETA BERANGKAT");
      cyl(M.ironDark, 193.95, 1.55, 1.9, 0.07, 2.05, 8); cyl(M.ironDark, 196.85, 1.55, 1.9, 0.07, 2.05, 8);
      lampPost(192.5, 2.6, 0.95); lampPost(203.5, 2.6, 0.95); lampPost(210, 2.6, 0.95);
      // luggage, crates, bench, barrels on platform
      crate(197.8, 0.62, 3.1, 0.95, 0.6, 0.7); crate(197.85, 1.22, 3.12, 0.78, 0.5, 0.6);
      box(199.15, 0.62, 2.85, 199.95, 1.12, 3.35, solid("suitBrown", "#7a4b2a"));
      box(199.15, 0.98, 2.84, 199.95, 1.12, 3.36, solid("suitDark", "#4a2e1a"));
      barrel(205.6, 3.2); barrel(206.35, 3.0, M.teal);
      box(190.9, 1.05, 3.3, 193.1, 1.16, 3.85, M.plank, 0.7);
      box(190.9, 1.45, 3.78, 193.1, 1.58, 3.9, M.plank, 0.7);
      for (const sx of [191.2, 192.8]) box(sx - 0.07, 0.62, 3.34, sx + 0.07, 1.05, 3.82, M.ironDark);
      tree(186.5, -6.5, 1.2); tree(214.5, -6.5, 1.25); plantPot(194.2, 4.3, 1.0); plantPot(208.6, 4.3, 1.0);
    }
    b.build(R); b = new Batch();
    // ================= AMERICA (x=300) =================
    {
      const gb = new Batch();
      gb.add(quadUp(278, 322, -26, 14, 22, 20, -0.03), solid("asphalt", "#6a6e78"));
      gb.add(quadUp(278, 322, -4.6, 3.4, 22, 4, 0.005), M.stone);
      const before = R.children.length; gb.build(R, false);
      for (let i = before; i < R.children.length; i++) (R.children[i] as THREE.Mesh).receiveShadow = false;
      const towerTex = (key: string, base: string) => lam(key, () => ({ map: ctex(key, 256, 512, (g) => {
        g.fillStyle = base; g.fillRect(0, 0, 256, 512);
        for (let y = 18; y < 490; y += 42) for (let x = 18; x < 230; x += 42) {
          g.fillStyle = (x + y) % 3 ? "#2e4256" : "#ffd98a"; g.fillRect(x, y, 26, 30);
        }
      }) }));
      const skyline: [number, number, number, number, string][] = [
        [286, -15, 7, 17, "#8a7a68"], [293.5, -17, 8, 24, "#7a6e62"], [301, -16, 7.5, 20, "#96826c"],
        [308.5, -17.5, 8, 27, "#6e6258"], [315.5, -15, 7, 15, "#8a7a68"], [279.5, -13, 6, 12, "#7a6e62"], [321, -13, 6, 13, "#96826c"],
      ];
      skyline.forEach(([cx, cz, w, h, col], i) => {
        box(cx - w / 2, 0, cz - 4, cx + w / 2, h, cz, solid("sky" + i, col));
        b.add(quad(V(cx - w / 2, 0, cz + 0.02), V(cx + w / 2, 0, cz + 0.02), V(cx + w / 2, h, cz + 0.02), V(cx - w / 2, h, cz + 0.02)), towerTex("tower" + i, col));
        box(cx - w / 2 - 0.2, h, cz - 4.2, cx + w / 2 + 0.2, h + 0.45, cz + 0.2, M.ironDark);
      });
      sign("AMERIKA", 301, 8.6, -15.8, 7.6, 1.7, "#1d3a5e", "#ffffff");
      // water tower, shop awnings, lamps, hydrant, crates, car, flag pole
      cyl(M.wood, 311.5, 10.6, -9.5, 1.35, 2.3, 14);
      { const roof = new THREE.ConeGeometry(1.6, 1.1, 14);
        b.add(roof, M.slate, new THREE.Matrix4().makeTranslation(311.5, 12.3, -9.5)); }
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) beam(V(311.5 + sx * 1.15, 0, -9.5 + sz * 1.15), V(311.5 + sx * 0.8, 9.6, -9.5 + sz * 0.8), 0.09, M.wood);
      haussmann(289.5, -7.5, 8, 7.5, 5, "#d9c4a4", "#8a3a3a", "amerL");
      haussmann(312.5, -7.5, 8, 8.5, 5, "#e2d0ae", "#3a5a7a", "amerR");
      sign("BANK", 289.5, 4.6, -7.35, 3.2, 0.95, "#2f4a3a", "#ffd84a");
      lampPost(295.2, -2.2); lampPost(305.4, -2.2); lampPost(292, 2.8, 0.95); lampPost(309, 2.8, 0.95);
      cyl(M.red, 303.9, 0.32, 1.9, 0.17, 0.64, 12); sph(M.red, 303.9, 0.72, 1.9, 0.15);
      crate(296.4, 0, -3.3, 0.95, 0.6, 0.7); barrel(297.45, -3.15, M.teal); crate(304.6, 0, -3.5, 0.9, 0.55, 0.7);
      {
        const cx = 306.8, cz = -0.9;
        box(cx - 1.6, 0.55, cz - 0.64, cx + 1.6, 1.14, cz + 0.64, solid("carAmer", "#5e2c2c"));
        box(cx - 0.9, 1.14, cz - 0.57, cx + 0.8, 1.82, cz + 0.57, solid("carAmer", "#5e2c2c"));
        box(cx - 0.83, 1.34, cz + 0.58, cx + 0.73, 1.72, cz + 0.62, M.glass);
        for (const wx of [-1.1, 1.1]) for (const wz of [-0.64, 0.64]) {
          const g = new THREE.TorusGeometry(0.35, 0.11, 8, 18);
          b.add(g, M.ironDark, new THREE.Matrix4().makeTranslation(cx + wx, 0.37, cz + wz));
          cyl(M.white, cx + wx, 0.37, cz + wz, 0.1, 0.1, 10, Math.PI / 2);
        }
        sph(solid("lampGlow", "#ffd98a"), cx + 1.68, 0.98, cz - 0.42, 0.13); sph(solid("lampGlow", "#ffd98a"), cx + 1.68, 0.98, cz + 0.42, 0.13);
      }
      cyl(M.white, 294.6, 3.1, -4.4, 0.05, 6.2, 8);
      {
        const flag = lam("flagUS", () => ({ map: ctex("flagUS", 384, 216, (g) => {
          for (let i = 0; i < 7; i++) { g.fillStyle = i % 2 ? "#f7f1e1" : "#b03a30"; g.fillRect(0, i * 31, 384, 31); }
          g.fillStyle = "#1d3a5e"; g.fillRect(0, 0, 158, 112);
          g.fillStyle = "#ffffff";
          for (let y = 16; y < 105; y += 24) for (let x = 16; x < 150; x += 24) { g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill(); }
        }), side: THREE.DoubleSide }));
        b.add(quad(V(294.66, 5.05, -4.4), V(296.5, 5.22, -4.4), V(296.5, 6.18, -4.4), V(294.66, 6.05, -4.4)), flag);
      }
      tree(297.8, -5.4, 0.95); tree(303.2, -5.6, 1.0); plantPot(298.6, 2.5, 0.95); plantPot(302.2, 2.6, 0.95);
    }
    b.build(R); b = new Batch();
    // ================= ALCATRAZ CELL (x=400) =================
    {
      const gb = new Batch();
      gb.add(quadUp(392, 408, -5, 8, 8, 6.5, -0.02), M.stone);
      const before = R.children.length; gb.build(R, false);
      for (let i = before; i < R.children.length; i++) (R.children[i] as THREE.Mesh).receiveShadow = false;
      box(394.8, 0, -3.6, 405.2, 4.6, -3.15, M.stone, 1.6);
      box(394.8, 0, -3.15, 395.25, 4.6, 1.4, M.stone, 1.6);
      box(404.75, 0, -3.15, 405.2, 4.6, 1.4, M.stone, 1.6);
      for (let i = 0; i < 4; i++) box(394.8, 4.35, -3.2 + i * 1.5, 405.2, 4.62, -2.85 + i * 1.5, M.ironDark);
      b.add(quad(V(394.8, 4.64, -3.6), V(405.2, 4.64, -3.6), V(405.2, 4.64, 8), V(394.8, 4.64, 8), 4, 5), M.stone);
      // small barred window with light
      box(398.7, 2.75, -3.14, 401.3, 4.05, -3.05, solid("cellWin", "#cfe6f2"));
      for (let i = 0; i < 5; i++) cyl(M.ironDark, 398.95 + i * 0.525, 3.4, -3.0, 0.04, 1.3, 8);
      box(398.7, 3.36, -3.04, 401.3, 3.44, -2.96, M.ironDark);
      const shaft = lam("lightShaft", () => ({ color: "#ffe9b8", transparent: true, opacity: 0.32, side: THREE.DoubleSide, depthWrite: false }));
      b.add(quad(V(398.9, 3.9, -2.95), V(401.1, 3.9, -2.95), V(402.6, 0.02, 0.9), V(400.1, 0.02, 0.9)), shaft);
      // bunk bed right, sink + stool + table left
      for (const [lx, lz] of [[401.15, -2.85], [403.35, -2.85], [401.15, -1.75], [403.35, -1.75]] as const)
        cyl(M.ironDark, lx, 0.85, lz, 0.055, 1.7, 8);
      box(401.05, 0.52, -2.95, 403.45, 0.72, -1.65, solid("mattress", "#8a94a2"));
      box(401.05, 1.48, -2.95, 403.45, 1.66, -1.65, solid("mattress", "#8a94a2"));
      box(401.05, 0.72, -2.95, 402.5, 0.82, -1.65, solid("blanket", "#5e6a7a"));
      box(401.12, 1.66, -2.88, 401.85, 1.8, -1.78, M.white);
      box(401.12, 0.72, -2.88, 401.85, 0.86, -1.78, M.white);
      cyl(M.white, 396.35, 0.95, -2.6, 0.34, 0.22, 14);
      cyl(M.ironDark, 396.35, 0.45, -2.6, 0.07, 0.9, 8);
      cyl(M.glass, 396.35, 1.28, -2.92, 0.045, 0.42, 8);
      box(396.1, 0.78, -1.35, 397.15, 0.86, -0.55, M.wood);
      cyl(M.wood, 396.62, 0.39, -0.95, 0.06, 0.78, 8);
      cyl(M.wood, 397.7, 0.52, -0.75, 0.3, 0.09, 14);
      cyl(M.wood, 397.7, 0.26, -0.75, 0.06, 0.52, 8);
      box(396.35, 0.86, -1.2, 396.85, 0.94, -0.82, M.red); // book on table
      // bars in front (Victor stands behind at z=-0.65, bars z=0.85: never intersect)
      for (let i = 0; i < 11; i++) cyl(M.ironDark, 397.55 + i * 0.49, 1.68, 0.85, 0.047, 3.36, 9);
      for (const ry of [0.62, 1.86, 3.12]) box(397.3, ry - 0.07, 0.78, 402.7, ry + 0.07, 0.92, M.ironDark);
      box(397.18, 0, 0.72, 397.42, 3.5, 0.98, M.iron);
      box(402.58, 0, 0.72, 402.82, 3.5, 0.98, M.iron);
      box(397.18, 3.36, 0.72, 402.82, 3.58, 0.98, M.iron);
      cyl(M.gold, 402.32, 1.62, 0.98, 0.11, 0.1, 12, Math.PI / 2); // lock
      sign("ALCATRAZ", 400, 3.98, 0.9, 3.6, 0.85, "#2e2a36", "#ffffff");
      // corridor hints either side of the cell
      box(394.8, 0, 1.4, 395.25, 4.6, 7, M.stone, 1.6);
      box(404.75, 0, 1.4, 405.2, 4.6, 7, M.stone, 1.6);
      for (const sx of [395.6, 404.4]) { cyl(M.gold, sx, 2.9, 2.6, 0.04, 0.4, 8); sph(solid("lampGlow", "#ffd98a"), sx, 3.2, 2.6, 0.14); }
    }
    b.build(R);
    // ---- foreground framing props ----
    for (const fg of FOREGROUND) {
      const g = new THREE.Group();
      const fb = new Batch();
      const s = fg.s ?? 1;
      if (fg.kit === "lamp") {
        fb.add(cylBetween(V(0, 0, 0), V(0, 3 * s, 0), 0.055 * s), M.ironDark);
        const glow = new THREE.SphereGeometry(0.21 * s, 14, 11);
        fb.add(glow, solid("lampGlow", "#ffd98a"), new THREE.Matrix4().makeTranslation(0, 3.18 * s, 0));
        const cap = new THREE.ConeGeometry(0.34 * s, 0.3 * s, 10);
        fb.add(cap, M.ironDark, new THREE.Matrix4().makeTranslation(0, 3.48 * s, 0));
      } else {
        const pot = new THREE.CylinderGeometry(0.34 * s, 0.26 * s, 0.52 * s, 12);
        fb.add(pot, M.terra, new THREE.Matrix4().makeTranslation(0, 0.26 * s, 0));
        for (let i = 0; i < 4; i++) {
          const leaf = new THREE.SphereGeometry((0.5 - i * 0.06) * s, 12, 9);
          leaf.scale(1, 0.88, 1);
          fb.add(leaf, i % 2 ? M.leaf2 : M.leaf, new THREE.Matrix4().makeTranslation((hh(i, 31) - 0.5) * 0.7 * s, (0.85 + i * 0.3) * s, (hh(i, 33) - 0.5) * 0.5 * s));
        }
      }
      fb.build(g);
      g.position.set(...fg.pos); g.rotation.y = fg.yaw ?? 0;
      R.add(g);
      this.fgs.push({ o: g, a: fg.a, b: fg.b });
    }
    // ---- dynamic train (local origin at track centre; Victor window at local x=-0.4) ----
    this.train = new THREE.Group();
    {
      const tb = new Batch();
      const tbox = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, mat: THREE.Material) =>
        tb.add(boxGeo(V(x0, y0, z0), V(x1, y1, z1), 0), mat);
      const tcyl = (mat: THREE.Material, x: number, y: number, z: number, r: number, h: number, seg = 14, rx = 0, rz = 0) => {
        const g = new THREE.CylinderGeometry(r, r, h, seg);
        tb.add(g, mat, new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, rz)), V(1, 1, 1)));
      };
      const carriage = (cx: number, hero: boolean) => {
        const body = solid("carriage", "#5e2c34"), trim = solid("carriageTrim", "#e8c45a");
        tbox(cx - 2.9, 1.02, -0.92, cx + 2.9, 3.32, 0.34, body); // main shell behind the card plane
        tbox(cx - 3.05, 3.32, -1.0, cx + 3.05, 3.58, 1.0, M.slate); // roof
        tbox(cx - 2.9, 0.78, -0.85, cx + 2.9, 1.05, 0.9, M.ironDark); // chassis
        // front facade segments (z 0.34..0.92): lower panel hides legs, pillars frame windows
        tbox(cx - 2.9, 1.02, 0.34, cx + 2.9, 1.98, 0.92, body);
        tbox(cx - 2.9, 3.02, 0.34, cx + 2.9, 3.32, 0.92, body);
        tbox(cx - 2.9, 1.9, 0.9, cx + 2.9, 2.02, 0.98, trim);
        const wins = hero ? [-2.25, -1.25, 0.95, 1.95] : [-2.25, -1.25, -0.25, 0.75, 1.75];
        for (const wx of wins) {
          tbox(cx + wx - 0.36, 2.06, 0.4, cx + wx + 0.36, 2.98, 0.9, solid("trainWin", "#ffe9b8"));
          tbox(cx + wx - 0.42, 2.0, 0.88, cx + wx + 0.42, 2.08, 0.96, trim);
          tbox(cx + wx - 0.42, 2.96, 0.88, cx + wx + 0.42, 3.04, 0.96, trim);
        }
        if (hero) { // open window Victor waves from (local x=-0.4): dark interior + gold frame
          tbox(cx - 1.18, 1.98, 0.3, cx + 0.38, 3.04, 0.36, solid("trainDark", "#2a1e22"));
          tbox(cx - 1.24, 1.94, 0.86, cx + 0.44, 2.04, 0.98, trim);
          tbox(cx - 1.24, 2.98, 0.86, cx + 0.44, 3.08, 0.98, trim);
          tbox(cx - 1.24, 1.98, 0.86, cx - 1.12, 3.04, 0.98, trim);
          tbox(cx + 0.32, 1.98, 0.86, cx + 0.44, 3.04, 0.98, trim);
        }
        for (const wx of [-2.1, -0.7, 0.7, 2.1]) for (const wz of [-0.72, 0.72]) {
          tcyl(M.ironDark, cx + wx, 0.42, wz, 0.42, 0.14, 18, Math.PI / 2);
          tcyl(M.gold, cx + wx, 0.42, wz, 0.13, 0.18, 10, Math.PI / 2);
        }
      };
      carriage(-0.4, true);
      carriage(-6.55, false);
      // tender with coal
      tbox(2.75, 1.0, -0.9, 4.55, 2.5, 0.9, solid("tender", "#2e3438"));
      const coal = new THREE.SphereGeometry(0.85, 12, 9); coal.scale(1.05, 0.42, 0.95);
      tb.add(coal, solid("coal", "#1d1b22"), new THREE.Matrix4().makeTranslation(3.65, 2.52, 0));
      for (const wx of [3.15, 4.15]) for (const wz of [-0.72, 0.72]) tcyl(M.ironDark, wx, 0.42, wz, 0.42, 0.14, 18, Math.PI / 2);
      // locomotive
      const loco = solid("loco", "#24382e"), locoRed = solid("locoRed", "#8a2f2c");
      tcyl(loco, 6.85, 2.18, 0, 0.88, 3.7, 20, 0, Math.PI / 2); // boiler along x
      tcyl(M.ironDark, 8.72, 2.18, 0, 0.92, 0.22, 20, 0, Math.PI / 2);
      for (const bx of [5.6, 6.85, 8.1]) tcyl(M.gold, bx, 2.18, 0, 0.905, 0.12, 20, 0, Math.PI / 2);
      tcyl(M.ironDark, 8.15, 3.45, 0, 0.24, 0.95, 14); // chimney (steam fx at local x=8.15)
      tcyl(M.ironDark, 8.15, 3.98, 0, 0.36, 0.22, 14);
      const dome = new THREE.SphereGeometry(0.42, 14, 11); dome.scale(1, 0.8, 1);
      tb.add(dome, M.gold, new THREE.Matrix4().makeTranslation(6.7, 3.05, 0));
      tcyl(M.gold, 5.75, 3.2, 0, 0.09, 0.55, 10); // whistle
      tbox(4.7, 1.02, -0.95, 6.15, 3.55, 0.95, loco); // cab
      tbox(4.55, 3.55, -1.08, 6.3, 3.78, 1.08, M.slate);
      tbox(5.05, 2.35, 0.9, 5.85, 3.2, 0.98, solid("trainWin", "#ffe9b8"));
      tbox(4.7, 0.78, -0.9, 9.0, 1.08, 0.9, locoRed); // frame
      for (const [wx, wr] of [[5.35, 0.68], [6.85, 0.68], [8.35, 0.46]] as const) for (const wz of [-0.78, 0.78]) {
        tcyl(locoRed, wx, wr, wz, wr, 0.16, 20, Math.PI / 2);
        tcyl(M.gold, wx, wr, wz, 0.16, 0.2, 10, Math.PI / 2);
      }
      tb.add(cylBetween(V(5.35, 0.68, 0.9), V(6.85, 0.68, 0.9), 0.07), M.gold); // coupling rod
      // cowcatcher wedge + headlamp
      tb.add(quad(V(8.95, 1.05, -0.85), V(8.95, 1.05, 0.85), V(9.85, 0.18, 0.85), V(9.85, 0.18, -0.85)), locoRed);
      for (let i = -3; i <= 3; i++) tb.add(cylBetween(V(8.98, 1.02, i * 0.24), V(9.82, 0.22, i * 0.24), 0.045), M.ironDark);
      tbox(8.78, 2.95, -0.24, 9.12, 3.42, 0.24, M.ironDark);
      const lampBall = new THREE.SphereGeometry(0.17, 12, 10);
      tb.add(lampBall, solid("lampGlow", "#ffd98a"), new THREE.Matrix4().makeTranslation(9.16, 3.18, 0));
      tb.build(this.train);
      this.train.position.set(200, 0, -2.9);
      R.add(this.train);
    }
    // ---- fireplace flames (hotel) ----
    this.flames = new THREE.Group();
    {
      const fb = new Batch();
      const cols = ["#e85a1e", "#ffb03a", "#ffd84a"];
      for (let i = 0; i < 5; i++) {
        const cone = new THREE.ConeGeometry(0.17 - Math.abs(i - 2) * 0.03, 0.62 - Math.abs(i - 2) * 0.09, 9);
        fb.add(cone, solid("flame" + i, cols[i % 3]), new THREE.Matrix4().makeTranslation((i - 2) * 0.19, 0.3, 0));
      }
      fb.build(this.flames, false);
      this.flames.position.set(106.9, 0.18, -5.26);
      R.add(this.flames);
    }
    // ---- chandelier (hotel), sways gently ----
    this.chandelier = new THREE.Group();
    {
      const cb = new Batch();
      cb.add(cylBetween(V(0, 0, 0), V(0, -0.85, 0), 0.035), M.gold);
      const ring = new THREE.TorusGeometry(0.85, 0.055, 8, 32);
      cb.add(ring, M.gold, new THREE.Matrix4().compose(V(0, -0.95, 0), new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0)), V(1, 1, 1)));
      const ring2 = new THREE.TorusGeometry(0.52, 0.045, 8, 26);
      cb.add(ring2, M.gold, new THREE.Matrix4().compose(V(0, -0.62, 0), new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0)), V(1, 1, 1)));
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2, x = Math.cos(a) * 0.85, z = Math.sin(a) * 0.85;
        cb.add(cylBetween(V(x, -0.95, z), V(x, -0.66, z), 0.04), M.white);
        const fl = new THREE.SphereGeometry(0.065, 10, 8); fl.scale(0.8, 1.4, 0.8);
        cb.add(fl, solid("flame", "#ffb03a"), new THREE.Matrix4().makeTranslation(x, -0.56, z));
        const drop = new THREE.SphereGeometry(0.055, 8, 7); drop.scale(0.75, 1.5, 0.75);
        cb.add(drop, M.glass, new THREE.Matrix4().makeTranslation(x, -1.14, z));
      }
      const orb = new THREE.SphereGeometry(0.16, 12, 10);
      cb.add(orb, M.gold, new THREE.Matrix4().makeTranslation(0, -1.22, 0));
      cb.build(this.chandelier, false);
      this.chandelier.position.set(100, 5.42, -2.7); this.chandelier.scale.setScalar(0.82);
      R.add(this.chandelier);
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
    // dynamic train / flames / chandelier
    this.train.position.x = 200 + trainAt(t);
    this.flames.scale.set(1, 1 + 0.13 * Math.sin(t * 11.3) + 0.07 * Math.sin(t * 23.7), 1);
    this.chandelier.rotation.z = 0.028 * Math.sin(t * 0.9);
    this.chandelier.rotation.x = 0.018 * Math.sin(t * 0.73 + 1.2);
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
