// Chopper LUNALIFE 700ml (Raka anak kos) — painted 3D room (template world: LOOK lights, painted textures, two-tone; ink/DOF in Bridge).
import * as THREE from "three";
import { Batch, Strand, boxGeo, quad, tri, V, lam, Kit } from "./build";
import { beam, ctex, planksHD, beamHD, cloudHD } from "./paint";
import { LIGHTS, LOOK, LightPreset } from "./lights";
import { TONE, CHAR, twoTone, untone } from "./shade";
import { NOINK } from "./ink";
import { Pool, Actor, Fx, stage } from "./cast";
import { FPS, SHOTS, camAt, ShotDef, clamp01, chopAt } from "./story";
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
  private frustum = new THREE.Frustum();
  private m4 = new THREE.Matrix4(); private v = new THREE.Vector3(); private v2 = new THREE.Vector3();
  private q = new THREE.Quaternion(); private sph = new THREE.Sphere();

  private chop = new THREE.Group(); private lid = new THREE.Group(); private blade = new THREE.Group();
  private bahan: THREE.Mesh[] = []; private paste: THREE.Mesh;
  private steam: THREE.Points; private steamMat: THREE.PointsMaterial;
  private manual = new THREE.Group(); private knife = new THREE.Group(); private manualOnions: THREE.Mesh[] = [];
  // Putaran 2: TIDAK ada lengan/tangan 3D. Lengan papan teal + tangan terpisah di putaran 1
  // berasal dari grup hand/holdHand di sini; sekarang lengan kartu cast.ts yang menjangkau prop.

  constructor(_kit: Kit) {
    const R = this.root;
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


    const M: Mats = {};
    const C = (key: string, color: string, extra: object = {}) => { M[key] = lam(key, () => ({ color, ...extra })); };
    C("wall", "#f2dfba"); C("wallLow", "#3aa6a0"); C("white", "#f7f1e1"); C("cream", "#f2dfba");
    C("wood", "#8f5d3b"); C("dark", "#2c2430"); C("red", "#c23b2e"); C("teal", "#2f8a8a");
    C("blue", "#2f5f9a"); C("yellow", "#e8b93a"); C("pink", "#e88bb0"); C("coral", "#f26d5b");
    C("green", "#5d9a3a"); C("cab", "#6f9e7a"); C("cabDoor", "#7fb08a"); C("cabInset", "#a8c8ae"); C("purple", "#7b5ac9"); C("brown", "#6a4a2c"); C("skin", "#d9a877");
    C("glass", "#bfe6f2", { transparent: true, opacity: 0.30, side: THREE.DoubleSide });
    C("water", "#7fd4e8", { transparent: true, opacity: 0.75 });
    M.plank = lam("planksHD", () => ({ map: planksHD() }));
    M.beamHD = lam("beamHD", () => ({ map: beamHD() }));
    M.metal = twoTone(new THREE.MeshPhongMaterial({ color: "#9aa4ae", specular: "#c8d2da", shininess: 55 }), 0.15);
    const b = new Batch();
    const box = (x0:number,y0:number,z0:number,x1:number,y1:number,z1:number,mat:THREE.Material,tile=0) =>
      b.add(boxGeo(V(x0,y0,z0),V(x1,y1,z1),tile),mat);
    const cyl = (x:number,y:number,z:number,r:number,h:number,mat:THREE.Material,seg=14,r2?:number) => {
      const g=new THREE.CylinderGeometry(r2??r,r,h,seg); b.add(g,mat,new THREE.Matrix4().makeTranslation(x,y,z)); };
    const sph = (x:number,y:number,z:number,r:number,mat:THREE.Material,sy=1) => {
      const g=new THREE.SphereGeometry(r,16,12); g.scale(1,sy,1); b.add(g,mat,new THREE.Matrix4().makeTranslation(x,y,z)); };
    const cone = (x:number,y:number,z:number,r:number,h:number,mat:THREE.Material) => {
      const g=new THREE.ConeGeometry(r,h,16); b.add(g,mat,new THREE.Matrix4().makeTranslation(x,y,z)); };

    // ---- room shell: plank floor, rug, walls with teal wainscot, window + door on back wall ----
    b.add(quadUp(-7,7,-6,5,7,5.5,0), M.plank);
    box(-2.2,0.005,-1.6,2.2,0.03,2.2,M.teal); box(-2.0,0.03,-1.4,2.0,0.045,2.0,M.cream);
    box(-4.8,0,3.35,4.8,4.4,3.6,M.wall); box(-4.8,0,3.3,4.8,1.05,3.36,M.wallLow);
    box(-4.85,0,-4, -4.6,4.4,3.6,M.cream); box(4.6,0,-4,4.85,4.4,3.6,M.cream);
    box(-4.8,4.35,-4,4.8,4.6,3.6,M.white);
    // window (left) with sky, frame, curtains, laundry silhouette outside
    box(-3.75,1.45,3.28,-1.75,3.35,3.34,lam('skyWin',()=>({color:'#a8d8f0'}))); sph(-3.2,2.95,3.26,0.28,M.white,0.55); sph(-2.2,2.7,3.26,0.34,M.green,0.6);
    box(-3.85,1.38,3.24,-1.65,1.5,3.3,M.white); box(-3.85,3.3,3.24,-1.65,3.42,3.3,M.white);
    box(-3.85,1.38,3.24,-3.72,3.42,3.3,M.white); box(-1.78,1.38,3.24,-1.65,3.42,3.3,M.white);
    box(-2.8,1.45,3.26,-2.7,3.35,3.3,M.white); box(-3.75,2.35,3.26,-1.75,2.45,3.3,M.white);
    box(-4.0,1.3,3.18,-3.68,3.55,3.26,M.coral); box(-1.82,1.3,3.18,-1.5,3.55,3.26,M.coral);
    cyl(-2.75,3.62,3.2,0.035,2.9,M.metal); // curtain rod (vertical cyl rotated below via scale trick not needed)
    // door (right) slightly ajar look: frame + panel + knob
    box(2.55,0,3.28,3.75,3.1,3.36,M.brown); box(2.68,0.08,3.24,3.62,2.98,3.3,M.wood);
    box(2.85,1.7,3.2,3.45,2.75,3.26,M.beamHD); box(2.85,0.35,3.2,3.45,1.45,3.26,M.beamHD);
    sph(3.5,1.45,3.16,0.06,M.yellow);
    // poster + clock + pendant lamp
    box(-0.55,2.55,3.3,0.75,3.6,3.35,M.teal); box(-0.42,2.68,3.28,0.62,3.47,3.32,M.yellow);
    sph(0.1,3.18,3.26,0.2,M.coral,0.85);
    cyl(1.55,3.15,3.28,0.34,0.07,M.white,24); cyl(1.55,3.15,3.24,0.05,0.05,M.dark,12);
    box(1.53,3.15,3.2,1.57,3.42,3.24,M.dark); box(1.55,3.13,3.2,1.78,3.17,3.24,M.dark);
    cyl(0,4.05,0.7,0.025,0.7,M.dark,8); cone(0,3.62,0.7,0.42,0.34,M.yellow); sph(0,3.44,0.7,0.09,M.white);
    // v5 COUNTER DAPUR SOLID (ganti meja terbuka): badan kabinet sampai lantai menutup badan
    // bawah/kaki Raka (x0,48,z1,45) & teman (x-0,62,z1,45-1,5) secara wajar — kartu di belakang
    // tepi belakang top (z1,38), prop di atas top y0,65 tetap terlihat, tangan kartu di atas
    // y0,65 (cast.ts) tetap terlihat. Pintu/laci di sisi kamera (depan z~0,46-0,52).
    box(-1.45,0.02,0.52,1.45,0.56,1.35,M.cab);            // carcass
    box(-1.4,0,0.58,1.4,0.1,1.35,M.dark);                  // kick plate recessed
    box(-1.52,0.56,0.42,1.52,0.65,1.38,M.beamHD);          // top kayu, overhang depan/samping
    for (const cx of [-1.09,-0.36,0.36,1.09]) {
      box(cx-0.33,0.43,0.46,cx+0.33,0.545,0.52,M.cabDoor); // laci
      box(cx-0.26,0.455,0.44,cx+0.26,0.52,0.465,M.cabInset);
      box(cx-0.09,0.478,0.415,cx+0.09,0.5,0.445,M.dark);   // handle laci
      box(cx-0.33,0.13,0.46,cx+0.33,0.41,0.52,M.cabDoor);  // pintu
      box(cx-0.26,0.17,0.44,cx+0.26,0.37,0.465,M.cabInset);
      box(cx-0.025,0.335,0.415,cx+0.025,0.395,0.445,M.dark); // handle pintu
    }
    // back counter + shelves with jars
    box(-1.5,0,2.55,1.5,0.9,3.25,M.teal); box(-1.6,0.9,2.5,1.6,0.98,3.3,M.white);
    for (const sy of [1.85,2.35]) { box(-1.45,sy,3.02,1.45,sy+0.07,3.3,M.wood);
      const cols=[M.red,M.yellow,M.teal,M.blue,M.pink,M.coral,M.green,M.purple];
      for (let i=0;i<8;i++){ const jx=-1.25+i*0.36; cyl(jx,sy+0.22,3.16,0.11,0.3,cols[i%8],12); cyl(jx,sy+0.4,3.16,0.12,0.06,M.dark,12);} }

    // ---- dapur kos extras: kulkas, kompor+wajan, rice cooker, galon, piring ----
    box(-4.45,0,1.7,-3.55,2.5,2.75,M.teal); box(-4.45,1.65,1.68,-3.55,1.72,2.77,M.white);
    box(-3.62,0.5,1.85,-3.55,1.35,1.95,M.dark);
    for (let i=0;i<6;i++) sph(-4.15+ (i%3)*0.28, 2.05-Math.floor(i/3)*0.3, 1.66, 0.055, [M.red,M.yellow,M.pink][i%3], 0.4);
    box(1.75,0,2.5,3.3,0.88,3.25,M.dark); box(1.7,0.88,2.45,3.35,0.96,3.3,M.metal);
    cyl(2.15,1.0,2.85,0.3,0.07,M.dark,20); cyl(2.9,1.0,2.85,0.24,0.07,M.dark,20);
    cyl(2.15,1.14,2.85,0.42,0.16,M.dark,24,0.34); cyl(2.15,1.24,2.85,0.36,0.05,M.yellow,24); // wajan + nasi goreng
    for (let i=0;i<14;i++) sph(2.15+(hh(i,5)-0.5)*0.55,1.28,2.85+(hh(i,6)-0.5)*0.55,0.045,[M.red,M.green,M.white][i%3],0.7);
    box(2.15,1.12,3.28,2.5,1.18,3.36,M.brown); // gagang wajan
    cyl(-1.05,1.22,2.9,0.3,0.48,M.white,20); cyl(-1.05,1.5,2.9,0.31,0.09,M.red,20); sph(-1.05,1.58,2.9,0.07,M.dark); // rice cooker
    cyl(3.95,0.55,1.15,0.34,1.1,M.blue,18); cyl(3.95,1.28,1.15,0.16,0.36,M.glass,14); // galon
    // v5: stack piring dipindah ke counter belakang (di top depan ia terpotong tepi kanan
    // dan menembus talenan shot 3); top depan bersih untuk talenan/chopper/tutup.
    for (let i=0;i<5;i++) cyl(0.95,1.02+i*0.055,2.9,0.26,0.045,M.white,22);
    cyl(0.45,1.1,2.9,0.22,0.22,M.blue,20); sph(0.45,1.24,2.9,0.2,M.white,0.45); // mangkuk nasi di belakang
    box(-4.55,1.5,-0.6,-4.42,2.7,0.9,M.pink); box(-4.55,1.65,-0.45,-4.4,2.55,0.75,M.white); // poster kiri
    b.build(R);
    // ---- manual chopping props (shots 1-2): talenan, bawang, pisau ----
    // Talenan di depan Raka (pusat x=0,10, z=1,03 di atas meja y=0,65), dalam jangkauan lengan kartu.
    const mb = new Batch();
    mb.add(boxGeo(V(-0.25,0.65,0.78),V(0.45,0.71,1.28),0), M.beamHD);
    mb.build(this.manual); R.add(this.manual);
    const onionMat = lam("bawangMerah", () => ({ color: "#b565a7" }));
    const chiliMat = lam("cabai", () => ({ color: "#d92b2b" }));
    const garlicMat = lam("bawangPutih", () => ({ color: "#f2e6d0" }));
    for (let i=0;i<5;i++){ const g=new THREE.SphereGeometry(0.085,14,10); g.scale(1,0.85,1);
      const m=new THREE.Mesh(g,onionMat); m.position.set(-0.12+i*0.11,0.78,0.92+(i%2)*0.2); m.castShadow=true; this.manualOnions.push(m); this.manual.add(m); }
    // Pisau terbaca sebagai pisau: bilah perak lebar + mata gelap di bawah + gagang cokelat besar,
    // gagang ke arah Raka (kiri layar, +x dunia), ujung bilah ke bawang (kanan layar, -x dunia).
    const knife=new THREE.Group();
    const kb=new THREE.Mesh(boxGeo(V(0,0.02,-0.02),V(0.42,0.11,0.02),0),M.metal); // bilah metal terbaca knife.add(kb);
    const ke=new THREE.Mesh(boxGeo(V(0.01,0,-0.023),V(0.42,0.025,0.023),0),M.dark); knife.add(ke);
    const kh=new THREE.Mesh(new THREE.CylinderGeometry(0.045,0.05,0.34,10),M.brown); kh.rotation.z=Math.PI/2; kh.position.set(-0.19,0.055,0); knife.add(kh);
    knife.position.set(0.06,0.74,0.86); // v5: strip depan talenan sisi kamera (z kecil), bilah di depan bawang
    knife.rotation.y=Math.PI-0.38; knife.scale.setScalar(0.8); this.knife=knife; this.manual.add(knife);
    // ---- chopper LUNALIFE: base, wadah transparan, pisau di dalam, bahan, pasta, tutup motor ----
    const base=new THREE.Mesh(new THREE.CylinderGeometry(0.34,0.38,0.16,26),M.brown); base.position.y=0.08; this.chop.add(base);
    const wall=new THREE.Mesh(new THREE.CylinderGeometry(0.36,0.33,0.52,26,1,true),M.glass); wall.position.y=0.42; this.chop.add(wall);
    const rim=new THREE.Mesh(new THREE.TorusGeometry(0.36,0.028,10,30),M.white); rim.rotation.x=Math.PI/2; rim.position.y=0.68; this.chop.add(rim);
    const floor=new THREE.Mesh(new THREE.CylinderGeometry(0.33,0.33,0.04,26),M.white); floor.position.y=0.18; this.chop.add(floor);
    const shaft=new THREE.Mesh(new THREE.CylinderGeometry(0.045,0.045,0.42,10),M.metal); shaft.position.y=0.4; this.blade.add(shaft);
    for (const ry of [0.26,0.44]) for (let i=0;i<3;i++){ const bl=new THREE.Mesh(boxGeo(V(0,ry-0.02,-0.045),V(0.27,ry+0.02,0.045),0),M.metal);
      const holder=new THREE.Group(); holder.rotation.y=i*Math.PI*2/3+(ry>0.3?0.5:0); holder.add(bl); this.blade.add(holder); }
    this.chop.add(this.blade);
    const pasteMat=lam("bumbuHalus",()=>({color:"#c94f30"}));
    this.paste=new THREE.Mesh(new THREE.CylinderGeometry(0.3,0.3,0.2,22),pasteMat); this.paste.position.y=0.3; this.chop.add(this.paste);
    const bahanMats=[onionMat,chiliMat,garlicMat,onionMat,chiliMat,garlicMat,onionMat,chiliMat,garlicMat,onionMat];
    for (let i=0;i<10;i++){ const isChili=i%3===1;
      const g=isChili?new THREE.ConeGeometry(0.05,0.24,10):new THREE.SphereGeometry(0.085,14,10);
      if(!isChili) g.scale(1,0.85,1);
      const m=new THREE.Mesh(g,bahanMats[i]); m.castShadow=true; this.bahan.push(m); this.chop.add(m); }
    const lidBody=new THREE.Mesh(new THREE.CylinderGeometry(0.3,0.38,0.34,26),M.white); lidBody.position.y=0.17; this.lid.add(lidBody);
    const lidBand=new THREE.Mesh(new THREE.CylinderGeometry(0.385,0.385,0.09,26),M.brown); lidBand.position.y=0.03; this.lid.add(lidBand);
    const btn=new THREE.Mesh(new THREE.CylinderGeometry(0.11,0.13,0.07,18),M.red); btn.position.y=0.37; this.lid.add(btn);
    this.chop.add(this.lid);
    this.chop.scale.setScalar(0.55); this.chop.position.set(0.1,0.65,1.0); R.add(this.chop);
    // steam points over wajan
    { const n=90,pos=new Float32Array(n*3);
      for(let i=0;i<n;i++) pos.set([0.1+(hh(i,8)-0.5)*0.34,1.3+hh(i,9)*0.75,1.0+(hh(i,10)-0.5)*0.34],i*3); // v5: di atas chopper (wajan x2,15 tak pernah masuk frame)
      const g=new THREE.BufferGeometry(); g.setAttribute("position",new THREE.BufferAttribute(pos,3));
      this.steamMat=new THREE.PointsMaterial({color:"#ffffff",size:0.11,map:discTex(),transparent:true,opacity:0,depthWrite:false}); // v5: puff bulat lembut
      this.steam=new THREE.Points(g,this.steamMat); R.add(this.steam); }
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
    const Rr = THREE.MathUtils.clamp(dist * 1.15 + 7, 12, 95);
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
    }
    const right = V(0, 0, 0).setFromMatrixColumn(cam.matrixWorld, 0); right.y = 0; right.normalize();

    const ch = chopAt(id, f);
    const tips = id === 6 && f < 1210; // ekor tips: potong bahan kecil di talenan lagi
    // talenan tampil saat memotong (1-2), sumber bahan (3, digeser ke kanan layar agar chopper
    // punya tempat di depan Raka), tips (6 awal); pisau+bawang manual hanya saat memotong
    this.manual.visible = id <= 3 || tips;
    // v5: shot3 talenan kanan (x-0,81..-0,11) tangent chopper, tak ditembus base/tutup;
    // tips talenan di depan Raka (x0,37..1,07) bebas dari chopper (x-0,11..0,31) — sebelumnya
    // talenan & chopper sama-sama di x0,10 dan base menembus papan.
    this.manual.position.x = id === 3 ? -0.56 : tips ? 0.62 : 0;
    this.knife.visible = id <= 2 || tips;
    for (const m of this.manualOnions) m.visible = id <= 2 || tips;
    // pisau naik-turun ritmis 2,2 Hz di atas talenan (sinkron lengan kartu cast.ts),
    // mata pisau tak menembus papan (y>=0,72 > permukaan papan 0,71)
    if (this.knife.visible) {
      const kb = Math.abs(Math.sin(t * Math.PI * 2.2));
      this.knife.position.y = 0.74 + kb * 0.08;
      this.knife.rotation.z = -0.04 + kb * 0.2;
    }
    this.chop.visible = ch.show;
    if (ch.show) {
      // meluncur masuk di atas meja dari samping Raka (x=0,72, utuh dalam frame sejak awal
      // shot 3) ke depan Raka x=0,10, lalu diam di sana semua shot (skala 0,55 tetap)
      const cx = 0.72 + (0.1 - 0.72) * ch.slide;
      this.chop.position.x = cx + (ch.spin > 0 ? 0.006 * Math.sin(t * 70) * ch.spin : 0);
      // bahan: dari talenan (kanan layar) melengkung masuk mulut wadah, mendarat di dalam
      // (radius target 0,17-0,21 < dinding 0,33; di atas dasar, tak menembus dinding/pisau)
      this.bahan.forEach((m, i) => {
        const u = clamp01(ch.masuk * 1.55 - i * 0.055); // v5: semua bahan mendarat (dulu bahan terakhir u maks 0,76, melayang saat tutup turun)
        const e = u * u * (3 - 2 * u);
        const ang = i * 2.4, rr = 0.17 + (i % 3) * 0.02;
        const tx = Math.cos(ang) * rr, tz = Math.sin(ang) * rr, ty = 0.34 + (i % 3) * 0.07;
        // titik awal dunia di talenan shot 3 (pusat x=-0,25) -> lokal chopper; memakai cx
        // berjalan supaya bahan tetap di talenan selama chopper masih meluncur
        const sx = (-0.64 + (i % 5) * 0.1 - cx) / 0.55, sy = (0.8 - 0.65) / 0.55, sz = (0.92 + Math.floor(i / 5) * 0.2 - 1.0) / 0.55; // di atas talenan shot3 (pusat x-0,46)
        m.position.set(sx + (tx - sx) * e, sy + (ty - sy) * e + Math.sin(e * Math.PI) * 0.34, sz + (tz - sz) * e);
        m.rotation.set(e * (i % 3), i, e * 0.7);
        m.scale.setScalar(Math.max(0.001, 1 - ch.halus * 0.92));
      });
      this.paste.scale.set(1, Math.max(0.02, ch.halus), 1);
      this.paste.visible = ch.halus > 0.03;
      // tutup: di samping wadah (kanan layar, -x) di atas meja -> duduk di bibir wadah (y lokal 0,68)
      const tu = ch.tutup;
      this.lid.position.set(-0.75 * (1 - tu), 0.02 + tu * 0.66, -0.55 * (1 - tu)); // v5: istirahat di top depan talenan (dunia x-0,31,z0,70), tak menembus papan
      this.lid.rotation.z = (1 - tu) * 0.12;
      this.blade.rotation.y = ch.spin > 0 ? t * 55 * ch.spin : (id > 4 ? 2.2 : 0);
      // tombol ditekan lengan kartu cast.ts (tombol dunia: x=0,10, y=0,65+0,55*1,09=1,25, z=1,0)
    }
    this.steamMat.opacity = 0.14 * ch.steam; // v5: uap halus, bukan kotak glitch
    if (ch.steam > 0) this.steam.position.y = 0.12 * Math.sin(t * 1.6);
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
