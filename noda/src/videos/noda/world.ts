// Loxus Fabric Cleaner (Bima) — painted 3D room (template world: LOOK lights, painted textures, two-tone; ink/DOF in Bridge).
import * as THREE from "three";
import { Batch, Strand, boxGeo, quad, tri, V, lam, Kit } from "./build";
import { beam, ctex, planksHD, beamHD, cloudHD } from "./paint";
import { LIGHTS, LOOK, LightPreset } from "./lights";
import { TONE, CHAR, twoTone, untone } from "./shade";
import { NOINK } from "./ink";
import { Pool, Actor, Fx, stage } from "./cast";
import { FPS, SHOTS, camAt, ShotDef, nodaAt, ACT, seg } from "./story";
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

  private basin = new THREE.Group(); private bottle = new THREE.Group(); private shirt = new THREE.Group();
  private bubbles: THREE.InstancedMesh; private jemur = new THREE.Group();
  private stool: THREE.Mesh; private bowlG = new THREE.Group(); private doorG = new THREE.Group();
  private basinStain: THREE.Mesh; private basinWater: THREE.Mesh;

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
    C("green", "#5d9a3a"); C("purple", "#7b5ac9"); C("brown", "#6a4a2c"); C("skin", "#d9a877");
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

    // ---- room shell: plank floor, rug krem (tanpa blok teal foreground), walls, window + door ----
    b.add(quadUp(-7,7,-6,5,7,5.5,0), M.plank);
    box(-2.0,0.005,-1.3,2.4,0.03,2.1,M.cream); box(-1.85,0.03,-1.15,2.25,0.045,1.95,lam("rugIn",()=>({color:"#e8d3ae"})));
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
    // door (right): frame statis; panel berengsel di doorG (membuka saat Bima berangkat, shot 6)
    box(2.55,0,3.28,3.75,3.1,3.36,M.brown);
    // poster + clock + pendant lamp
    box(-0.55,2.55,3.3,0.75,3.6,3.35,M.teal); box(-0.42,2.68,3.28,0.62,3.47,3.32,M.yellow);
    sph(0.1,3.18,3.26,0.2,M.coral,0.85);
    cyl(1.55,3.15,3.28,0.34,0.07,M.white,24); cyl(1.55,3.15,3.24,0.05,0.05,M.dark,12);
    box(1.53,3.15,3.2,1.57,3.42,3.24,M.dark); box(1.55,3.13,3.2,1.78,3.17,3.24,M.dark);
    cyl(0,4.05,0.7,0.025,0.7,M.dark,8); cone(0,3.62,0.7,0.42,0.34,M.yellow); sph(0,3.44,0.7,0.09,M.white);
    // counter dapur SOLID sampai lantai (v5): kabinet x-1,38..1,08 z0,26..0,95, top slab
    // x-1,45..1,15 y0,72..0,80 z0,18..0,98. Badan bawah Bima (z>=1,18 di belakang) tertutup
    // wajar oleh kabinet; tidak ada lagi kaki terlihat menembus meja terbuka.
    box(-1.45,0.72,0.18,1.15,0.80,0.98,M.beamHD);                    // top slab kayu
    box(-1.38,0,0.26,1.08,0.72,0.95,M.teal);                         // badan kabinet solid
    box(-1.38,0,0.30,1.08,0.09,0.95,M.dark);                         // plinth bawah
    box(-1.38,0.60,0.24,1.08,0.72,0.27,M.wood);                      // garis laci sisi kamera
    for (const dx of [-1.22,-0.40,0.42]) {                           // 3 pintu kabinet sisi kamera
      box(dx,0.14,0.225,dx+0.68,0.56,0.26,M.wallLow);
      box(dx+0.07,0.21,0.215,dx+0.61,0.49,0.23,M.teal);
      sph(dx+0.60,0.36,0.20,0.035,M.yellow,1); }
    box(1.08,0.14,0.34,1.11,0.56,0.88,M.wallLow);                    // panel ujung kanan (jalur jalan)
    box(-1.41,0.14,0.34,-1.38,0.56,0.88,M.wallLow);                  // panel ujung kiri
    // back counter + shelves with jars
    box(-1.5,0,2.55,1.5,0.86,3.25,M.wood); box(-1.6,0.86,2.5,1.6,0.94,3.3,M.white);
    for (const sy of [1.85,2.35]) { box(-1.45,sy,3.02,1.45,sy+0.07,3.3,M.wood);
      const cols=[M.red,M.yellow,M.teal,M.blue,M.pink,M.coral,M.green,M.purple];
      for (let i=0;i<8;i++){ const jx=-1.25+i*0.36; cyl(jx,sy+0.22,3.16,0.11,0.3,cols[i%8],12); cyl(jx,sy+0.4,3.16,0.12,0.06,M.dark,12);} }

    // ---- kamar Bima extras: lemari pakaian (gantung ber-hanger + lipatan), cermin, rak sepatu ----
    box(-3.65,0,3.08,-1.95,3.25,3.28,M.brown); box(-3.65,0,2.42,-3.5,3.25,3.28,M.brown);
    box(-2.1,0,2.42,-1.95,3.25,3.28,M.brown); box(-3.65,0,2.42,-1.95,0.16,3.28,M.brown);
    box(-3.65,3.25,2.38,-1.95,3.42,3.32,M.wood); box(-3.5,1.32,2.5,-2.1,1.4,3.15,M.wood); // rak tengah
    box(-3.5,0.16,3.0,-2.1,3.25,3.06,M.cream); // panel dalam terang: baju gantung kontras
    const clothCols=[lam("clothA",()=>({color:"#7fb2d9"})),lam("clothB",()=>({color:"#e8e2d2"})),
      lam("clothC",()=>({color:"#9db98a"})),lam("clothD",()=>({color:"#d9a0a8"})),lam("clothE",()=>({color:"#e3c878"}))];
    for (let i=0;i<5;i++){ const cx=-3.32+i*0.3, cm=clothCols[i];
      // hanger: kait + segitiga; kemeja: badan lebar, lengan miring, kerah, kancing
      cyl(cx,3.02,2.62,0.018,0.16,M.metal,6);
      box(cx-0.15,2.86,2.6,cx+0.15,2.9,2.64,M.metal);
      box(cx-0.145,1.74,2.56,cx+0.145,2.88,2.66,cm);
      box(cx-0.24,2.4,2.56,cx-0.145,2.82,2.66,cm); box(cx+0.145,2.4,2.56,cx+0.24,2.82,2.66,cm);
      box(cx-0.07,2.8,2.52,cx+0.07,2.92,2.58,M.white);
      if (i===1||i===3) for (let j=0;j<6;j++) // bintik apek hanya di dua baju, halus
        sph(cx+(hh(i*7+j,3)-0.5)*0.18,1.95+hh(i*7+j,4)*0.75,2.54,0.018,lam("spot",()=>({color:"#5a5148"})),0.5);
    }
    // tumpukan pakaian terlipat di rak bawah: balok tumpul berlapis + garis lipatan
    for (let sIdx=0;sIdx<3;sIdx++) for (let i=0;i<3;i++){
      const fx=-3.38+sIdx*0.48, fy=0.24+i*0.3;
      box(fx,fy,2.58,fx+0.4,fy+0.24,3.05,clothCols[(sIdx+i)%5]);
      box(fx+0.03,fy+0.1,2.55,fx+0.37,fy+0.14,2.58,M.white);
    }
    cyl(-2.8,3.08,2.62,0.022,1.35,M.metal,8);
    box(1.45,0.75,3.22,2.35,2.95,3.3,M.brown); box(1.57,0.88,3.18,2.23,2.82,3.24,M.glass); // cermin (tidak lagi menimpa pintu)
    for (let sIdx=0;sIdx<3;sIdx++){ box(3.35,0.25+sIdx*0.42,2.6,4.45,0.32+sIdx*0.42,3.25,M.wood);
      for (let i=0;i<3;i++){ const sx=3.55+i*0.36; box(sx,0.32+sIdx*0.42,2.78,sx+0.26,0.44+sIdx*0.42,3.12,[M.red,M.blue,M.dark][i]);
        box(sx,0.44+sIdx*0.42,3.0,sx+0.26,0.56+sIdx*0.42,3.12,[M.red,M.blue,M.dark][i]); } }
        b.build(R);
    // panel pintu berengsel (engsel di x=2,68)
    this.doorG.position.set(2.68,0,3.27);
    const panel=new THREE.Mesh(boxGeo(V(0,0.06,-0.03),V(0.94,2.98,0.03),0),M.wood); this.doorG.add(panel);
    for (const py of [0.4,1.72]) { const inset=new THREE.Mesh(boxGeo(V(0.16,py,-0.055),V(0.78,py+0.98,-0.03),0),M.beamHD); this.doorG.add(inset); }
    const knob=new THREE.Mesh(new THREE.SphereGeometry(0.06,12,10),M.yellow); knob.position.set(0.82,1.42,-0.09); this.doorG.add(knob);
    R.add(this.doorG);
    // ---- baskom (kecil, di bangku kayu; hanya tampil saat rendam/bilas) + kemeja + botol Loxus ----
    this.stool=new THREE.Mesh(boxGeo(V(-0.46,0,-0.44),V(0.5,0.72,0.48),0),M.wood); R.add(this.stool);
    const basinWall=new THREE.Mesh(new THREE.CylinderGeometry(0.33,0.26,0.22,26,1,true),lam("basinBlue",()=>({color:"#2f5f9a",side:THREE.DoubleSide}))); basinWall.position.y=0.11; this.basin.add(basinWall);
    const basinRim=new THREE.Mesh(new THREE.TorusGeometry(0.33,0.028,10,32),M.teal); basinRim.rotation.x=Math.PI/2; basinRim.position.y=0.22; this.basin.add(basinRim);
    const basinFloor=new THREE.Mesh(new THREE.CylinderGeometry(0.26,0.26,0.04,26),M.blue); basinFloor.position.y=0.02; this.basin.add(basinFloor);
    this.basinWater=new THREE.Mesh(new THREE.CylinderGeometry(0.30,0.30,0.05,26),new THREE.MeshBasicMaterial({color:"#9fdcf0",transparent:true,opacity:0.88})); this.basinWater.position.y=0.17; this.basin.add(this.basinWater);
    const clothMat=lam("kemejaPutih",()=>({color:"#fbf7ec"}));
    const mound=new THREE.Mesh(new THREE.SphereGeometry(0.3,18,12),clothMat); mound.scale.set(0.74,0.34,0.74); mound.position.y=0.185; this.shirt.add(mound);
    const sleeve=new THREE.Mesh(new THREE.CylinderGeometry(0.08,0.1,0.38,12),clothMat);
    sleeve.rotation.z=1.25; sleeve.position.set(0.18,0.22,0.07); this.shirt.add(sleeve);
    // bercak di baskom memudar mengikuti nodaAt dan disembunyikan total di shot hasil/penutup
    this.basinStain=new THREE.Mesh(new THREE.SphereGeometry(0.12,14,10),
      new THREE.MeshBasicMaterial({color:"#c1271b",transparent:true,opacity:0.95}));
    this.basinStain.scale.set(1,0.3,1); this.basinStain.position.set(-0.06,0.27,0.04); this.shirt.add(this.basinStain);
    this.basin.add(this.shirt);
    this.basin.position.set(0.34,0.80,0.68); // duduk di atas counter (top y0,80), di depan Bima
    R.add(this.basin); // v5: sebelumnya R.add tertelan komentar sehingga baskom tak pernah tampil
    { const g=new THREE.SphereGeometry(0.042,10,8);
      this.bubbles=new THREE.InstancedMesh(g,new THREE.MeshBasicMaterial({color:"#ffffff",transparent:true,opacity:0.92}),60);
      R.add(this.bubbles); }
    // mangkuk sambal 3D di meja (tampil setelah ditaruh saat kucek), sendok miring di bibirnya
    const bowlWall=new THREE.Mesh(new THREE.CylinderGeometry(0.3,0.19,0.2,24,1,true),M.teal); bowlWall.position.y=0.1; this.bowlG.add(bowlWall);
    const bowlBase=new THREE.Mesh(new THREE.CylinderGeometry(0.19,0.19,0.04,24),M.teal); bowlBase.position.y=0.02; this.bowlG.add(bowlBase);
    const sambalTop=new THREE.Mesh(new THREE.CylinderGeometry(0.27,0.27,0.05,24),lam("sambal",()=>({color:"#c1271b"})));
    sambalTop.position.y=0.18; this.bowlG.add(sambalTop);
    const spoonH=new THREE.Mesh(new THREE.CylinderGeometry(0.022,0.022,0.52,8),M.metal);
    spoonH.rotation.z=1.05; spoonH.position.set(0.3,0.3,0); this.bowlG.add(spoonH);
    const spoonHead=new THREE.Mesh(new THREE.SphereGeometry(0.075,12,8),M.metal);
    spoonHead.scale.set(1,0.35,0.75); spoonHead.position.set(0.08,0.21,0); this.bowlG.add(spoonHead);
    this.bowlG.position.set(0.52,0.80,0.78); this.bowlG.scale.setScalar(0.72); // sejajar posisi mangkuk di tangan saat ditaruh
    R.add(this.bowlG);
    // botol Loxus di meja: label datar kontras penuh (LOXUS / FABRIC / CLEANER), menghadap kamera
    const botBody=new THREE.Mesh(new THREE.CylinderGeometry(0.17,0.19,0.52,20),lam("botolTeal",()=>({color:"#0e7c86"})));
    botBody.position.y=0.26; this.bottle.add(botBody);
    const botNeck=new THREE.Mesh(new THREE.CylinderGeometry(0.07,0.12,0.14,14),lam("botolTeal",()=>({color:"#0e7c86"})));
    botNeck.position.y=0.59; this.bottle.add(botNeck);
    const botCap=new THREE.Mesh(new THREE.CylinderGeometry(0.085,0.085,0.1,14),M.yellow); botCap.position.y=0.7; this.bottle.add(botCap);
    const labelTex=ctex("loxusLabelV4",512,640,(g)=>{ g.fillStyle="#ffffff"; g.fillRect(0,0,512,640);
      g.strokeStyle="#241726"; g.lineWidth=14; g.strokeRect(10,10,492,620);
      g.fillStyle="#0e7c86"; g.fillRect(24,24,464,128); g.fillStyle="#ffffff"; g.textAlign="center";
      g.font="800 92px 'Baloo 2', Arial, sans-serif"; g.fillText("LOXUS",256,122);
      g.fillStyle="#ffd84a"; g.fillRect(24,168,464,26);
      g.fillStyle="#241726"; g.font="800 72px 'Baloo 2', Arial, sans-serif";
      g.fillText("FABRIC",256,318); g.fillText("CLEANER",256,432);
      g.fillStyle="#0e7c86"; g.font="700 44px Arial"; g.fillText("rendam • bilas",256,540); });
    const label=new THREE.Mesh(new THREE.PlaneGeometry(0.34,0.425),
      new THREE.MeshBasicMaterial({map:labelTex}));
    label.position.set(0,0.27,-0.196); label.rotation.y=Math.PI; this.bottle.add(label);
    this.bottle.position.set(-0.86,0.80,0.40); this.bottle.scale.setScalar(1.0); R.add(this.bottle);
    // jemuran kemeja bersih (shot 5)
    const line=new THREE.Mesh(new THREE.CylinderGeometry(0.015,0.015,3.4,6),M.dark);
    line.rotation.z=Math.PI/2; line.position.set(0.4,2.38,2.2); this.jemur.add(line);
    const cleanShirt=new THREE.Group();
    const torso=new THREE.Mesh(boxGeo(V(-0.34,-0.85,-0.05),V(0.34,0,0.05),0),clothMat); cleanShirt.add(torso);
    for (const sx of [-1,1]){ const sl=new THREE.Mesh(boxGeo(V(sx*0.34,-0.55,-0.05),V(sx*0.58,-0.08,0.05),0),clothMat); cleanShirt.add(sl); }
    const collar=new THREE.Mesh(boxGeo(V(-0.16,-0.06,-0.06),V(0.16,0.08,0.06),0),M.white); cleanShirt.add(collar);
    cleanShirt.position.set(1.05,2.35,2.2); cleanShirt.scale.setScalar(0.88); this.jemur.add(cleanShirt);
    const towel=new THREE.Mesh(boxGeo(V(-1.75,1.62,2.16),V(-1.15,2.35,2.24),0),M.pink); this.jemur.add(towel);
    R.add(this.jemur);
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

    const nd = nodaAt(id, f);
    // baskom+stool hanya saat rendam (shot 4) dan awal bilas (shot 5); penutup tanpa baskom raksasa
    this.basin.visible = id === 4 || (id === 5 && f < ACT.cleanWear[0]);
    this.stool.visible = false; // baskom di atas meja; stool tidak dipakai (tanpa blok foreground)
    // botol meja: sesudah takaran dituang, latar bilas, dan awal tes; saat dipegang overlay disembunyikan
    this.bottle.visible = (id === 4 && f >= ACT.pourBasin[0]) || (id === 5 && f < ACT.cleanWear[0]) ||
      (id === 6 && f < ACT.testDab[0]);
    if (this.bottle.visible) // label selalu menghadap kamera
      this.bottle.rotation.y = Math.atan2(-(cam.position.x - this.bottle.position.x), -(cam.position.z - this.bottle.position.z));
    this.bowlG.visible = id === 2 && f >= ACT.kucek[0]; // mangkuk sudah ditaruh di meja saat kucek
    if (this.bowlG.visible) this.bowlG.rotation.z = 0.03 * Math.sin(t * 7) * (1 - seg(f, ACT.kucek[0], ACT.kucek[0] + 40));
    this.jemur.visible = false; // jemuran blob putih mengganggu bilas; kemeja di tangan sudah bercerita
    this.shirt.visible = id === 4 && f >= 762;
    this.doorG.rotation.y = id === 6 ? -0.55 * seg(f, 1152, 1196) * (1 - seg(f, 1218, 1252)) : 0;
    if (this.basin.visible) {
      this.shirt.position.y = -0.05 + nd.soak * 0.05 + 0.012 * Math.sin(t * 2.2);
      this.shirt.rotation.y = 0.15 * Math.sin(t * 0.9);
      const sk = id === 4 ? Math.max(0, nd.stain / 1.35) : 0; // shot hasil: tanpa bercak merah
      this.basinStain.visible = sk > 0.04;
      this.basinStain.scale.set(Math.max(0.2, sk), 0.3, Math.max(0.2, sk));
      (this.basinStain.material as THREE.MeshBasicMaterial).opacity = 0.25 + 0.7 * sk;
    }
    this.bubbles.visible = id === 4 && nd.bubbles > 0.02; // bilas tanpa busa bintik
    if (this.bubbles.visible) {
      for (let i = 0; i < 60; i++) {
        const ang = hh(i, 21) * Math.PI * 2, rr = Math.sqrt(hh(i, 22)) * 0.26;
        const sc = nd.bubbles * 0.72 * (0.6 + hh(i, 23) * 0.9) * (0.85 + 0.15 * Math.sin(t * 3 + i));
        this.m4.compose(this.v.set(0.34 + Math.cos(ang) * rr, 1.0 + hh(i, 24) * 0.05, 0.68 + Math.sin(ang) * rr),
          this.q.identity(), this.v2.set(sc, sc * 0.7, sc));
        this.bubbles.setMatrixAt(i, this.m4);
      }
      this.bubbles.instanceMatrix.needsUpdate = true;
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
