import React, {useLayoutEffect, useRef} from 'react';
import {AbsoluteFill, continueRender, delayRender, useCurrentFrame} from 'remotion';
import * as THREE from 'three';
import '@fontsource/baloo-2/800.css';
import wordsJson from './words.json';

// Hujan Es Malang — Ngubekin id, cartoon-3d-short-indo ORIGINAL (bean-head
// cards three.js di world kampung/kota Malang rapat, engine ditiru dari
// proyek Sapi Zebra/Hajatan). words.json dari SRT VO bubub hujan_es.mp3
// (66,93 dtk), timing asli tidak diubah/dipercepat; watermark TurboScribe
// dibuang; ejaan caption dibetulkan: dimalang->di Malang,
// kumulonimbus->cumulonimbus. Tanpa merek.
export const FPS = 30;
type Word = {w: string; s: number; e: number};
const WORDS = wordsJson as Word[];
export const DURATION_FRAMES = Math.ceil((WORDS[WORDS.length - 1].e + 1.0) * FPS);

const INK = '#241726';
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const smooth = (v: number) => { const t = clamp01(v); return t * t * t * (t * (t * 6 - 15) + 10); };
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

// ---------- canvas texture helpers ----------
const texCache = new Map<string, THREE.CanvasTexture>();
function canvasTex(key: string, w: number, h: number, draw: (c: CanvasRenderingContext2D, w: number, h: number) => void) {
  const hit = texCache.get(key);
  if (hit) return hit;
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const ctx = cv.getContext('2d')!;
  draw(ctx, w, h);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  texCache.set(key, t);
  return t;
}
function rr(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath();
  c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}

// ---------- characters (bean-head cards, costumed, acting) ----------
// GERAKAN = AKSI CERITA (perbaikan 2026-12-14 malam, permintaan bubub):
// tidak ada bounce/joget generik. Setiap pose aksi digambar dengan tangan,
// kaki, sandaran badan (lean) dan arah kepala yang berbeda di kartu 512x820;
// varian pose (variant) memberi fase langkah/tangan, dan posisi aktor
// berpindah nyata di adegan (lihat mesin segmen di bawah).
type Expr = 'smile' | 'open' | 'laugh' | 'panic' | 'stern' | 'sad' | 'sleepy' | 'annoyed' | 'proud';
type Pose = 'stand' | 'wave' | 'handsup' | 'hold' | 'paint' | 'laugh' | 'point' | 'think' | 'shrug' | 'thumbs' | 'sit'
  | 'hang' | 'reach' | 'startle' | 'cover' | 'coverWalk' | 'duck' | 'bow' | 'pull' | 'pointSky' | 'lookUp'
  | 'present' | 'shake' | 'sitWait' | 'sitCover' | 'peek' | 'grip' | 'hug' | 'write' | 'pointDown'
  | 'walk' | 'run' | 'carryWalk';
type CharSpec = {skin: string; body: string; accent: string; hair: string; kind: 'hair' | 'hijab' | 'peci'; pattern?: 'dots' | 'stripe' | 'sarung' | 'lab' | 'almamater'};
const CHARS: Record<string, CharSpec> = {
  sinta:    {skin: '#f2c79b', body: '#e4572e', accent: '#ffd84a', hair: '#2e6fb7', kind: 'hijab', pattern: 'dots'},
  tetangga: {skin: '#e8b98a', body: '#2e8b6e', accent: '#ffffff', hair: '#17120e', kind: 'peci', pattern: 'stripe'},
  ibu2:     {skin: '#f7d3ac', body: '#c94f7c', accent: '#ffffff', hair: '#7a3b6e', kind: 'hijab', pattern: 'stripe'},
  anak:     {skin: '#f7d3ac', body: '#ffd84a', accent: '#2e6fb7', hair: '#1c1410', kind: 'hair', pattern: 'stripe'},
  petugas:  {skin: '#e8b98a', body: '#1e3a6e', accent: '#ffd84a', hair: '#17120e', kind: 'hair', pattern: 'stripe'},
};
const POSE_ARMS: Record<Pose, [number, number, number, number]> = {
  // [leftHandX, leftHandY, rightHandX, rightHandY] in 512x820 card space
  stand: [128, 570, 384, 570], wave: [130, 560, 424, 232], handsup: [106, 222, 406, 222],
  hold: [196, 500, 316, 500], paint: [150, 580, 408, 438], laugh: [168, 548, 344, 548],
  point: [140, 565, 432, 360], think: [140, 565, 330, 372], shrug: [92, 392, 420, 392],
  thumbs: [140, 565, 408, 330], sit: [150, 545, 362, 545],
  hang: [150, 150, 362, 150], reach: [140, 170, 372, 170], startle: [104, 300, 408, 300],
  cover: [152, 128, 360, 128], coverWalk: [152, 128, 360, 128], duck: [150, 150, 362, 150],
  bow: [188, 660, 324, 660], pull: [168, 250, 344, 270], pointSky: [138, 565, 428, 150],
  lookUp: [140, 560, 360, 205], present: [196, 452, 316, 452], shake: [140, 565, 404, 330],
  sitWait: [170, 545, 342, 545], sitCover: [138, 215, 374, 215], peek: [118, 430, 394, 430],
  grip: [92, 440, 420, 440], hug: [330, 470, 182, 500], write: [176, 486, 306, 438],
  pointDown: [140, 565, 420, 640], walk: [150, 545, 362, 600], run: [180, 470, 340, 545],
  carryWalk: [150, 585, 372, 540],
};
// varian fase: tangan/kaki/lean/kepala berubah nyata antar varian
type PoseVar = {arms?: [number, number, number, number]; lean?: number; hipDrop?: number;
  headDx?: number; headDy?: number; eyeDx?: number; eyeDy?: number; elbow?: number};
const POSE_VARS: Partial<Record<Pose, PoseVar[]>> = {
  hang: [ // angkat baju ke tali, tangan bergantian membetulkan
    {arms: [150, 150, 362, 150], lean: -0.03, headDy: -10, eyeDy: -8},
    {arms: [150, 150, 338, 330], lean: 0.05, headDx: 8, headDy: -6, eyeDy: -6},
    {arms: [174, 330, 362, 150], lean: -0.05, headDx: -8, headDy: -6, eyeDy: -6},
  ],
  reach: [
    {arms: [140, 170, 372, 170], lean: -0.04, headDy: -12, eyeDy: -9},
    {arms: [162, 138, 350, 138], lean: -0.06, headDy: -14, eyeDy: -9},
  ],
  startle: [ // kaget: tangan naik di samping kepala, badan mundur
    {arms: [104, 300, 408, 300], lean: -0.09, headDy: -6, eyeDy: -4, elbow: 60},
    {arms: [96, 205, 416, 205], lean: -0.12, headDy: -8, eyeDy: -5, elbow: 66},
  ],
  cover: [ // tutup kepala / tutup telinga dari es jatuh
    {arms: [152, 128, 360, 128], lean: 0.07, hipDrop: 20, headDy: 16, eyeDy: -3, elbow: 86},
    {arms: [138, 215, 374, 215], lean: 0.05, hipDrop: 14, headDy: 12, elbow: 92},
  ],
  coverWalk: [
    {arms: [152, 128, 360, 128], lean: 0.1, hipDrop: 18, headDy: 16, eyeDy: -3, elbow: 86},
    {arms: [138, 215, 374, 215], lean: 0.08, hipDrop: 12, headDy: 12, elbow: 92},
  ],
  duck: [ // merunduk berlindung, tangan di kepala, lutut menekuk
    {arms: [150, 150, 362, 150], lean: 0.24, hipDrop: 58, headDy: 22, elbow: 84},
    {arms: [146, 176, 366, 176], lean: 0.3, hipDrop: 72, headDy: 28, elbow: 88},
  ],
  bow: [ // nunduk memungut jemuran/es: makin dalam per varian
    {arms: [176, 560, 336, 580], lean: 0.14, hipDrop: 14, headDy: 14, eyeDy: 8},
    {arms: [188, 660, 324, 660], lean: 0.24, hipDrop: 30, headDy: 20, eyeDy: 9},
    {arms: [196, 716, 316, 716], lean: 0.32, hipDrop: 44, headDy: 24, eyeDy: 10},
  ],
  pull: [ // menarik jemuran turun dari tali, badan condong ke belakang
    {arms: [168, 250, 344, 270], lean: -0.07, headDy: -8, eyeDy: -6},
    {arms: [160, 302, 352, 322], lean: -0.13, headDy: -4, eyeDy: -4},
  ],
  pointSky: [ // mendongak menunjuk langit/awan/lift, sudut tangan mengikuti
    {arms: [138, 565, 428, 150], lean: -0.05, headDx: 10, headDy: -14, eyeDx: 6, eyeDy: -10},
    {arms: [138, 565, 398, 116], lean: -0.07, headDx: 12, headDy: -16, eyeDx: 6, eyeDy: -10},
    {arms: [138, 565, 448, 208], lean: -0.03, headDx: 8, headDy: -12, eyeDx: 7, eyeDy: -8},
  ],
  lookUp: [ // mendongak, satu tangan menaungi mata
    {arms: [140, 560, 360, 205], lean: -0.05, headDx: 8, headDy: -14, eyeDy: -10, elbow: 70},
    {arms: [140, 560, 372, 560], lean: -0.06, headDx: 6, headDy: -15, eyeDy: -10},
  ],
  present: [ // menunjukkan es dua tangan ke kamera
    {arms: [196, 452, 316, 452], lean: 0.04, headDy: 4, eyeDy: 3},
    {arms: [190, 428, 322, 428], lean: 0.02, headDy: -2, eyeDy: 0},
  ],
  shake: [ // geleng menolak + tangan "bukan!" bergoyang
    {arms: [140, 565, 404, 330], headDx: -30, eyeDx: -10, lean: -0.03},
    {arms: [140, 565, 420, 318], headDx: 0, eyeDx: 0},
    {arms: [140, 565, 436, 330], headDx: 30, eyeDx: 10, lean: 0.03},
  ],
  sitWait: [ // duduk menunggu, menoleh ke jendela
    {arms: [170, 545, 342, 545], headDx: 0},
    {arms: [170, 545, 342, 545], headDx: 18, eyeDx: 9, lean: 0.03},
    {arms: [166, 545, 346, 545], headDx: 26, eyeDx: 11, lean: 0.05, headDy: -4, eyeDy: -4},
  ],
  sitCover: [ // duduk tutup telinga saat atap bunyi
    {arms: [138, 215, 374, 215], lean: 0.09, headDy: 14, elbow: 90},
    {arms: [152, 140, 360, 140], lean: 0.12, headDy: 18, elbow: 84},
  ],
  peek: [ // mengintip dari balik tirai/kusen, kepala menjulur
    {arms: [118, 430, 394, 430], lean: 0.13, headDx: 34, eyeDx: 10, elbow: 40},
    {arms: [112, 446, 400, 446], lean: 0.18, headDx: 50, eyeDx: 12, elbow: 44},
  ],
  grip: [ // berpegangan di kabin lift yang turun ngebut, lutut menekuk
    {arms: [92, 440, 420, 440], lean: 0.04, hipDrop: 16, elbow: 58},
    {arms: [88, 462, 424, 462], lean: -0.02, hipDrop: 26, headDy: 8, elbow: 62},
  ],
  hug: [ // kedinginan di puncak awan: memeluk diri, tangan menggosok lengan
    {arms: [330, 470, 182, 500], lean: 0.06, hipDrop: 8, headDy: 8},
    {arms: [322, 502, 190, 468], lean: 0.08, hipDrop: 10, headDy: 10},
  ],
  write: [ // petugas mencatat di clipboard, pulpen bergerak
    {arms: [176, 486, 306, 438], lean: 0.07, headDy: 12, eyeDy: 8},
    {arms: [176, 486, 326, 460], lean: 0.08, headDy: 13, eyeDy: 8},
    {arms: [176, 486, 298, 466], lean: 0.07, headDy: 12, eyeDx: -4, eyeDy: 8},
  ],
  pointDown: [{arms: [140, 565, 420, 640], lean: 0.12, headDx: 10, headDy: 12, eyeDx: 6, eyeDy: 9}],
  walk: [ // ayunan tangan berlawanan dengan langkah kaki
    {arms: [156, 520, 356, 606], lean: 0.05},
    {arms: [140, 566, 372, 566], lean: 0.04},
    {arms: [356 - 200, 606, 356, 520], lean: 0.05},
    {arms: [140, 566, 372, 566], lean: 0.04},
  ],
  run: [
    {arms: [188, 452, 332, 556], lean: 0.14, hipDrop: 6},
    {arms: [172, 540, 348, 448], lean: 0.16, hipDrop: 10},
  ],
  carryWalk: [ // satu tangan membawa keranjang, tangan lain mengayun
    {arms: [150, 585, 374, 528], lean: 0.05},
    {arms: [150, 585, 348, 602], lean: 0.04},
  ],
};
// kaki per pose/varian: [lututX,lututY,kakiX,kakiY] kiri & kanan.
// Kaki yang menapak selalu di y~776-786 (tanah); kaki melangkah terangkat.
type Legs = [[number, number, number, number], [number, number, number, number]];
const LEGS_STAND: Legs = [[206, 692, 196, 772], [306, 692, 316, 772]];
const LEGS_WALK: Legs[] = [
  [[168, 692, 140, 776], [332, 688, 368, 746]], // kiri menapak depan, kanan terangkat belakang
  [[204, 694, 198, 780], [322, 676, 302, 722]], // lewat: kanan terangkat melangkah
  [[180, 688, 144, 746], [344, 692, 372, 776]], // kanan menapak depan, kiri terangkat
  [[190, 676, 210, 722], [308, 694, 314, 780]], // lewat: kiri terangkat melangkah
];
const LEGS_RUN: Legs[] = [
  [[156, 676, 118, 762], [348, 664, 396, 716]],
  [[186, 688, 168, 780], [330, 656, 356, 700]],
  [[164, 664, 116, 716], [356, 676, 394, 762]],
  [[182, 656, 156, 700], [326, 688, 344, 780]],
];
function legsFor(pose: Pose, variant: number): Legs {
  if (pose === 'walk' || pose === 'carryWalk' || pose === 'coverWalk') return LEGS_WALK[variant % 4];
  if (pose === 'run') return LEGS_RUN[variant % 4];
  if (pose === 'sit' || pose === 'sitWait' || pose === 'sitCover')
    return [[158, 646, 168, 772], [354, 646, 344, 772]];
  if (pose === 'duck' || pose === 'grip') // lutut menekuk lebar
    return [[150, 668, 146, 776], [362, 668, 366, 776]];
  if (pose === 'cover') return [[176, 684, 162, 776], [336, 684, 350, 776]];
  if (pose === 'startle') return [[196, 690, 172, 776], [322, 684, 356, 762]]; // satu kaki mundur
  if (pose === 'bow') return [[200, 690, 186, 776], [318, 686, 340, 770]];
  if (pose === 'peek') return [[196, 690, 178, 776], [330, 688, 352, 772]];
  if (pose === 'hang' || pose === 'reach') return [[210, 692, 202, 778], [302, 692, 312, 778]]; // jinjit
  if (pose === 'pull') return [[198, 690, 176, 776], [314, 688, 338, 772]];
  return LEGS_STAND;
}
function charTex(name: string, pose: Pose, expr: Expr, prop?: string, variant = 0) {
  return canvasTex(`char-${name}-${pose}-${expr}-${prop ?? ''}-${variant}`, 512, 820, (c) => {
    const s = CHARS[name];
    c.lineJoin = 'round'; c.lineCap = 'round';
    const pv = POSE_VARS[pose]?.[variant % (POSE_VARS[pose]?.length ?? 1)] ?? {};
    const [lx, ly, rx, ry] = pv.arms ?? POSE_ARMS[pose];
    const lean = pv.lean ?? 0, hipDrop = pv.hipDrop ?? 0;
    const headDx = pv.headDx ?? 0, headDy = pv.headDy ?? 0;
    const eyeDx = pv.eyeDx ?? 0, eyeDy = pv.eyeDy ?? 0, elbow = pv.elbow ?? 26;
    const hx = 256 + headDx, hy = headDy; // pusat kepala bergeser (menoleh/mendongak)
    // legs + sandals (stick limbs, planted / stepping per variant)
    const legs = legsFor(pose, variant);
    const legPath = () => {
      c.beginPath();
      const hipY = 600 + hipDrop * 0.55;
      c.moveTo(222, hipY); c.lineTo(legs[0][0], legs[0][1]); c.lineTo(legs[0][2], legs[0][3]);
      c.moveTo(290, hipY); c.lineTo(legs[1][0], legs[1][1]); c.lineTo(legs[1][2], legs[1][3]);
      c.stroke();
    };
    c.strokeStyle = INK; c.lineWidth = 26; legPath();
    c.strokeStyle = '#33304a'; c.lineWidth = 15; legPath();
    c.fillStyle = '#5c3d24';
    c.beginPath();
    c.ellipse(legs[0][2] - 8, legs[0][3] + 13, 42, 15, 0, 0, 7);
    c.ellipse(legs[1][2] + 8, legs[1][3] + 13, 42, 15, 0, 0, 7);
    c.fill();
    // badan atas berputar di pinggul (lean) + turun saat merunduk (hipDrop)
    c.save();
    c.translate(256, 626); c.rotate(lean); c.translate(-256, -626 + hipDrop);
    // arms (sleeve + ink), drawn before body so shoulders tuck in
    for (const [hx2, hy2, sx] of [[lx, ly, 176], [rx, ry, 336]] as const) {
      const mx = (sx + hx2) / 2 + (hx2 < 256 ? -elbow : elbow), my = (380 + hy2) / 2 + 30;
      c.strokeStyle = INK; c.lineWidth = 34;
      c.beginPath(); c.moveTo(sx, 380); c.quadraticCurveTo(mx, my, hx2, hy2); c.stroke();
      c.strokeStyle = s.body; c.lineWidth = 22;
      c.beginPath(); c.moveTo(sx, 380); c.quadraticCurveTo(mx, my, hx2, hy2); c.stroke();
      c.fillStyle = s.skin; c.strokeStyle = INK; c.lineWidth = 7;
      c.beginPath(); c.arc(hx2, hy2, 21, 0, 7); c.fill(); c.stroke();
    }
    // body costume
    c.beginPath();
    c.moveTo(168, 348); c.quadraticCurveTo(256, 316, 344, 348);
    c.lineTo(356, 626); c.quadraticCurveTo(256, 652, 156, 626);
    c.closePath();
    c.fillStyle = s.body; c.fill(); c.strokeStyle = INK; c.lineWidth = 11; c.stroke();
    c.save(); c.clip();
    if (s.pattern === 'dots') { c.fillStyle = s.accent; for (let i = 0; i < 18; i++) { c.beginPath(); c.arc(150 + (i * 67) % 220, 380 + (i * 53) % 240, 9, 0, 7); c.fill(); } }
    if (s.pattern === 'stripe') { c.fillStyle = s.accent; c.fillRect(140, 470, 232, 26); c.fillRect(140, 540, 232, 14); }
    if (s.pattern === 'sarung') { // kotak-kotak sarung di separuh bawah
      c.fillStyle = '#8e4a2e'; c.fillRect(140, 492, 232, 150);
      c.strokeStyle = 'rgba(255,216,120,0.75)'; c.lineWidth = 6;
      for (let x = 156; x < 372; x += 34) { c.beginPath(); c.moveTo(x, 492); c.lineTo(x, 642); c.stroke(); }
      for (let y = 510; y < 642; y += 30) { c.beginPath(); c.moveTo(140, y); c.lineTo(372, y); c.stroke(); }
      c.fillStyle = '#ffd84a'; c.fillRect(140, 482, 232, 14);
    }
    if (s.pattern === 'lab') { // jas lab: kemeja dalam, kantong, badge
      c.fillStyle = s.accent; c.beginPath(); c.moveTo(216, 336); c.lineTo(256, 470); c.lineTo(296, 336); c.quadraticCurveTo(256, 358, 216, 336); c.fill();
      c.strokeStyle = '#b9c4cc'; c.lineWidth = 8;
      c.beginPath(); c.moveTo(216, 340); c.lineTo(252, 470); c.lineTo(252, 640); c.moveTo(296, 340); c.lineTo(262, 470); c.lineTo(262, 640); c.stroke();
      c.strokeStyle = INK; c.lineWidth = 6; c.fillStyle = 'rgba(0,0,0,0.06)';
      rr(c, 176, 520, 54, 58, 8); c.fill(); c.stroke(); rr(c, 284, 520, 54, 58, 8); c.fill(); c.stroke();
      c.fillStyle = '#ffd84a'; rr(c, 292, 404, 46, 34, 6); c.fill(); c.stroke();
      c.fillStyle = '#c0392b'; c.fillRect(318, 540, 8, 30); // pulpen di kantong
    }
    if (s.pattern === 'almamater') { // jas almamater + logo dada
      c.fillStyle = '#ffffff'; c.beginPath(); c.moveTo(222, 336); c.lineTo(256, 440); c.lineTo(290, 336); c.quadraticCurveTo(256, 356, 222, 336); c.fill();
      c.fillStyle = s.accent; c.beginPath(); c.arc(196, 424, 24, 0, 7); c.fill();
      c.strokeStyle = INK; c.lineWidth = 6; c.stroke();
      c.fillStyle = '#1e3a6e'; c.font = '800 30px "Baloo 2", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText('IPB', 196, 426);
      c.strokeStyle = 'rgba(255,255,255,0.5)'; c.lineWidth = 7;
      c.beginPath(); c.moveTo(252, 446); c.lineTo(252, 640); c.stroke();
    }
    c.fillStyle = 'rgba(0,0,0,0.13)'; c.fillRect(300, 330, 90, 320); // painted shade side
    c.restore();
    // collar (skip for lab/almamater, already drawn)
    if (s.pattern !== 'lab' && s.pattern !== 'almamater') {
      c.fillStyle = s.accent; c.beginPath(); c.moveTo(214, 336); c.lineTo(256, 392); c.lineTo(298, 336); c.quadraticCurveTo(256, 356, 214, 336); c.fill();
      c.strokeStyle = INK; c.lineWidth = 7; c.stroke();
    }
    if (prop === 'jemur') { // baju basah direntang di antara dua tangan, diangkat ke tali
      const topY = Math.min(ly, ry), drop = Math.min(196, 796 - Math.max(ly, ry));
      c.fillStyle = '#7fb3d5'; c.strokeStyle = INK; c.lineWidth = 9;
      c.beginPath();
      c.moveTo(lx, ly); c.quadraticCurveTo(256, topY + 26, rx, ry); // tepi atas melengkung di tali
      c.lineTo(rx - 14, ry + drop - 30);
      c.quadraticCurveTo(256, Math.max(ly, ry) + drop + 16, lx + 14, ly + drop - 30);
      c.closePath(); c.fill(); c.stroke();
      // lengan kaos menjulur ke tangan
      c.beginPath(); c.moveTo(lx + 6, ly + 8); c.lineTo(lx - 52, ly + 66); c.lineTo(lx + 8, ly + 104); c.closePath(); c.fill(); c.stroke();
      c.beginPath(); c.moveTo(rx - 6, ry + 8); c.lineTo(rx + 52, ry + 66); c.lineTo(rx - 8, ry + 104); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = '#ffffff'; c.fillRect(196, topY + 96, 120, 24);
      c.strokeStyle = 'rgba(36,23,38,0.45)'; c.lineWidth = 6;
      c.beginPath(); c.moveTo(lx + 22, ly + drop - 52); c.quadraticCurveTo(256, Math.max(ly, ry) + drop - 24, rx - 22, ry + drop - 52); c.stroke();
      // tetes air dari kelim baju basah
      c.fillStyle = '#7fd4ff';
      for (const dx of [-70, 0, 70]) { c.beginPath(); c.ellipse(256 + dx, Math.max(ly, ry) + drop + 26, 8, 13, 0, 0, 7); c.fill(); }
      c.fillStyle = s.skin; c.strokeStyle = INK; c.lineWidth = 7;
      c.beginPath(); c.arc(lx, ly, 20, 0, 7); c.arc(rx, ry, 20, 0, 7); c.fill(); c.stroke();
    }
    // head (bean) — bergeser mengikuti arah pandang/aksi
    if (s.kind === 'hijab') {
      c.fillStyle = s.hair; c.strokeStyle = INK; c.lineWidth = 11;
      c.beginPath(); c.ellipse(hx, 216 + hy, 140, 164, 0, 0, 7); c.fill(); c.stroke();
      c.beginPath(); c.moveTo(hx - 126, 300 + hy); c.quadraticCurveTo(hx, 420 + hy, hx + 126, 300 + hy);
      c.lineTo(hx + 126, 400 + hy); c.quadraticCurveTo(hx, 486 + hy, hx - 126, 400 + hy); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = s.skin; c.beginPath(); c.ellipse(hx, 206 + hy, 96, 108, 0, 0, 7); c.fill(); c.stroke();
    } else {
      c.fillStyle = s.skin; c.beginPath(); c.ellipse(hx, 196 + hy, 116, 130, 0, 0, 7); c.fill(); c.strokeStyle = INK; c.lineWidth = 11; c.stroke();
      if (s.kind === 'hair') {
        c.fillStyle = s.hair; c.beginPath();
        c.moveTo(hx - 114, 196 + hy); c.quadraticCurveTo(hx - 118, 66 + hy, hx, 62 + hy);
        for (let i = 0; i < 5; i++) c.lineTo(hx - 60 + i * 34, 44 + hy + (i % 2) * 26);
        c.quadraticCurveTo(hx + 120, 80 + hy, hx + 114, 196 + hy);
        c.quadraticCurveTo(hx + 64, 128 + hy, hx, 132 + hy); c.quadraticCurveTo(hx - 66, 128 + hy, hx - 114, 196 + hy);
        c.closePath(); c.fill(); c.stroke();
      }
      if (s.kind === 'peci') {
        c.fillStyle = '#17120e'; c.strokeStyle = INK; c.lineWidth = 9;
        c.beginPath(); c.moveTo(hx - 94, 140 + hy); c.lineTo(hx - 78, 52 + hy);
        c.quadraticCurveTo(hx, 30 + hy, hx + 78, 52 + hy); c.lineTo(hx + 94, 140 + hy);
        c.quadraticCurveTo(hx, 112 + hy, hx - 94, 140 + hy); c.closePath(); c.fill(); c.stroke();
      }
    }
    // face — mata/mulut mengikuti arah pandang (eyeDx/eyeDy)
    const fx = hx + eyeDx, eyeY = 212 + hy + eyeDy, ex = 44;
    c.strokeStyle = INK; c.fillStyle = INK; c.lineWidth = 9;
    const brow = (dx: number, tilt: number) => { c.beginPath(); c.moveTo(fx + dx - 30, eyeY - 52 + tilt); c.quadraticCurveTo(fx + dx, eyeY - 66 - tilt, fx + dx + 30, eyeY - 52 - tilt); c.stroke(); };
    if (expr === 'panic') { brow(-ex, -8); brow(ex, -8); }
    else if (expr === 'stern' || expr === 'annoyed') { brow(-ex, 14); brow(ex, 14); }
    else if (expr === 'sad') { brow(-ex, -12); brow(ex, -12); }
    else { brow(-ex, 0); brow(ex, 0); }
    if (expr === 'sleepy' || expr === 'laugh') { // mata merem senang
      c.lineWidth = 9;
      c.beginPath(); c.moveTo(fx - ex - 24, eyeY + 4); c.quadraticCurveTo(fx - ex, eyeY - 16, fx - ex + 24, eyeY + 4);
      c.moveTo(fx + ex - 24, eyeY + 4); c.quadraticCurveTo(fx + ex, eyeY - 16, fx + ex + 24, eyeY + 4); c.stroke();
    } else {
      const r = expr === 'panic' ? 15 : 12;
      c.beginPath(); c.arc(fx - ex, eyeY, r, 0, 7); c.arc(fx + ex, eyeY, r, 0, 7); c.fill();
    }
    c.lineWidth = 10;
    const my = hy + eyeDy * 0.4;
    if (expr === 'smile' || expr === 'proud') { c.beginPath(); c.arc(fx, 260 + my, 44, 0.2, Math.PI - 0.2); c.stroke(); }
    else if (expr === 'laugh') { c.beginPath(); c.ellipse(fx, 288 + my, 40, 34, 0, 0, Math.PI); c.fillStyle = '#7a2e22'; c.fill(); c.stroke(); c.fillStyle = '#ffffff'; c.fillRect(fx - 34, 262 + my, 68, 14); }
    else if (expr === 'open') { c.beginPath(); c.ellipse(fx, 282 + my, 34, 42, 0, 0, 7); c.fillStyle = '#7a2e22'; c.fill(); c.stroke(); }
    else if (expr === 'panic') { c.beginPath(); c.ellipse(fx, 284 + my, 22, 30, 0, 0, 7); c.fillStyle = '#7a2e22'; c.fill(); c.stroke(); }
    else if (expr === 'sad') { c.beginPath(); c.arc(fx, 318 + my, 36, Math.PI + 0.4, -0.4); c.stroke(); }
    else if (expr === 'stern' || expr === 'annoyed') { c.beginPath(); c.moveTo(fx - 34, 292 + my); c.lineTo(fx + 34, 292 + my); c.stroke(); }
    else { c.beginPath(); c.arc(fx, 272 + my, 20, 0.2, Math.PI - 0.2); c.stroke(); }
    c.fillStyle = 'rgba(240,130,110,0.4)';
    c.beginPath(); c.ellipse(fx - 78, 262 + my, 24, 14, 0, 0, 7); c.ellipse(fx + 78, 262 + my, 24, 14, 0, 0, 7); c.fill();
    // hand props — selalu kontak tangan
    if (prop === 'kuas') { // kuas cat di tangan kanan, ujung cat hitam
      c.save(); c.translate(rx, ry); c.rotate(0.55);
      c.fillStyle = '#b07a45'; c.strokeStyle = INK; c.lineWidth = 7; rr(c, -14, -96, 28, 104, 10); c.fill(); c.stroke();
      c.fillStyle = '#c9ccd6'; rr(c, -20, -138, 40, 46, 6); c.fill(); c.stroke();
      c.fillStyle = '#1c1410'; c.beginPath(); c.moveTo(-20, -138); c.lineTo(20, -138); c.lineTo(10, -196); c.quadraticCurveTo(0, -208, -10, -196); c.closePath(); c.fill(); c.stroke();
      c.restore();
    }
    if (prop === 'ember') { // ember cat menggantung di tangan kiri
      c.strokeStyle = INK; c.lineWidth = 8;
      c.beginPath(); c.arc(lx, ly + 44, 52, Math.PI, 0); c.stroke();
      c.fillStyle = '#8a93a8'; c.beginPath(); c.moveTo(lx - 58, ly + 44); c.lineTo(lx + 58, ly + 44); c.lineTo(lx + 44, ly + 140); c.lineTo(lx - 44, ly + 140); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = '#1c1410'; c.beginPath(); c.ellipse(lx, ly + 46, 56, 14, 0, 0, 7); c.fill();
      c.fillStyle = '#ffffff'; c.font = '800 34px "Baloo 2", sans-serif'; c.textAlign = 'center';
      c.fillText('CAT', lx, ly + 108);
    }
    if (prop === 'clipboard' || prop === 'clipboardL' || prop === 'tulis') {
      const bx = prop === 'clipboard' ? rx : lx, by = prop === 'clipboard' ? ry : ly;
      c.save(); c.translate(bx, by); c.rotate(prop === 'clipboard' ? 0.12 : -0.1);
      c.fillStyle = '#a86a3a'; c.strokeStyle = INK; c.lineWidth = 8; rr(c, -72, -150, 144, 196, 10); c.fill(); c.stroke();
      c.fillStyle = '#fffdf4'; rr(c, -58, -132, 116, 164, 6); c.fill(); c.stroke();
      c.fillStyle = '#c9ccd6'; rr(c, -28, -164, 56, 34, 8); c.fill(); c.stroke();
      c.strokeStyle = '#3a5a8c'; c.lineWidth = 7;
      for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(-40, -88 + i * 34); c.lineTo(40, -88 + i * 34); c.stroke(); }
      c.strokeStyle = '#c0392b'; c.lineWidth = 9;
      c.beginPath(); c.moveTo(-42, 8); c.lineTo(-14, 34); c.lineTo(44, -28); c.stroke();
      c.restore();
      if (prop === 'tulis') { // pulpen di tangan kanan, ujung menyentuh kertas
        c.save(); c.translate(rx, ry); c.rotate(-0.7);
        c.fillStyle = '#c0392b'; c.strokeStyle = INK; c.lineWidth = 6; rr(c, -9, -78, 18, 86, 7); c.fill(); c.stroke();
        c.fillStyle = '#241726'; c.beginPath(); c.moveTo(-9, 8); c.lineTo(9, 8); c.lineTo(0, 30); c.closePath(); c.fill();
        c.restore();
        c.fillStyle = s.skin; c.strokeStyle = INK; c.lineWidth = 7;
        c.beginPath(); c.arc(rx, ry, 19, 0, 7); c.fill(); c.stroke();
      }
    }
    if (prop === 'piala') { // piala emas di tangan kanan terangkat
      c.save(); c.translate(rx, ry);
      c.fillStyle = '#ffd84a'; c.strokeStyle = INK; c.lineWidth = 8;
      c.beginPath(); c.moveTo(-52, -170); c.lineTo(52, -170); c.quadraticCurveTo(48, -84, 0, -74); c.quadraticCurveTo(-48, -84, -52, -170); c.fill(); c.stroke();
      c.beginPath(); c.arc(-62, -138, 26, Math.PI * 0.5, Math.PI * 1.6); c.stroke();
      c.beginPath(); c.arc(62, -138, 26, -Math.PI * 0.6, Math.PI * 0.5); c.stroke();
      c.fillRect(-13, -76, 26, 40); c.strokeRect(-13, -76, 26, 40);
      rr(c, -44, -38, 88, 30, 6); c.fill(); c.stroke();
      c.fillStyle = '#fff3b0'; c.beginPath(); c.arc(0, -128, 17, 0, 7); c.fill();
      c.restore();
    }
    if (prop === 'medali') { // medali di dada
      c.strokeStyle = '#c0392b'; c.lineWidth = 13;
      c.beginPath(); c.moveTo(218, 348); c.lineTo(256, 452); c.lineTo(294, 348); c.stroke();
      c.fillStyle = '#ffd84a'; c.strokeStyle = INK; c.lineWidth = 7;
      c.beginPath(); c.arc(256, 486, 36, 0, 7); c.fill(); c.stroke();
      c.fillStyle = '#b8862e'; c.font = '800 40px "Baloo 2", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText('★', 256, 490);
    }
    if (prop === 'baju') { // kaos LEBAR dipegang dua tangan di bahu, lengan+kerah jelas
      c.fillStyle = '#7fb3d5'; c.strokeStyle = INK; c.lineWidth = 9;
      c.beginPath(); c.moveTo(176, 336); c.lineTo(lx + 8, ly + 34); c.lineTo(lx + 58, ly + 78); c.lineTo(196, 430); c.closePath(); c.fill(); c.stroke();
      c.beginPath(); c.moveTo(336, 336); c.lineTo(rx - 8, ry + 34); c.lineTo(rx - 58, ry + 78); c.lineTo(316, 430); c.closePath(); c.fill(); c.stroke();
      c.beginPath();
      c.moveTo(164, 322); c.quadraticCurveTo(256, 292, 348, 322);
      c.lineTo(362, 596); c.quadraticCurveTo(256, 622, 150, 596);
      c.closePath(); c.fill(); c.stroke();
      c.fillStyle = '#5c94c4'; c.beginPath(); c.arc(256, 318, 46, 0.08, Math.PI - 0.08); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = '#ffffff'; c.fillRect(158, 452, 196, 30); c.fillRect(158, 502, 196, 16);
      c.strokeStyle = INK; c.lineWidth = 6; rr(c, 292, 382, 48, 44, 8); c.stroke();
      c.strokeStyle = 'rgba(36,23,38,0.45)'; c.lineWidth = 6;
      c.beginPath(); c.moveTo(156, 566); c.quadraticCurveTo(256, 588, 356, 566); c.stroke();
      c.fillStyle = s.skin; c.strokeStyle = INK; c.lineWidth = 7;
      c.beginPath(); c.arc(lx, ly, 20, 0, 7); c.arc(rx, ry, 20, 0, 7); c.fill(); c.stroke();
    }
    if (prop === 'es') { // bongkahan es: pose present = dua tangan di bawah es besar
      const ex2 = pose === 'present' ? 256 : rx, ey2 = pose === 'present' ? 392 : ry - 34;
      const sc2 = pose === 'present' ? 1.35 : 1;
      c.save(); c.translate(ex2, ey2); c.rotate(0.3); c.scale(sc2, sc2);
      c.fillStyle = '#cfeeff'; c.strokeStyle = INK; c.lineWidth = 8;
      c.beginPath(); c.moveTo(-46, 30); c.lineTo(-30, -42); c.lineTo(28, -56); c.lineTo(52, 6); c.lineTo(30, 46); c.lineTo(-22, 50); c.closePath(); c.fill(); c.stroke();
      c.strokeStyle = '#7fb3d5'; c.lineWidth = 7;
      c.beginPath(); c.moveTo(-30, -42); c.lineTo(2, 4); c.lineTo(30, 46); c.moveTo(2, 4); c.lineTo(52, 6); c.stroke();
      c.fillStyle = 'rgba(255,255,255,0.9)'; c.beginPath(); c.ellipse(-14, -26, 14, 7, -0.5, 0, 7); c.fill();
      c.restore();
      c.fillStyle = s.skin; c.strokeStyle = INK; c.lineWidth = 7;
      c.beginPath(); c.arc(rx, ry, 20, 0, 7); c.fill(); c.stroke();
      if (pose === 'present') { c.beginPath(); c.arc(lx, ly, 20, 0, 7); c.fill(); c.stroke(); }
    }
    if (prop === 'keranjang') { // keranjang cucian di tangan kiri
      c.strokeStyle = INK; c.lineWidth = 8;
      c.beginPath(); c.arc(lx, ly + 40, 56, Math.PI, 0); c.stroke();
      c.fillStyle = '#e4572e'; c.beginPath(); c.moveTo(lx - 66, ly + 40); c.lineTo(lx + 66, ly + 40);
      c.lineTo(lx + 50, ly + 146); c.lineTo(lx - 50, ly + 146); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = '#ffd84a'; c.beginPath(); c.ellipse(lx - 22, ly + 38, 34, 20, -0.3, 0, 7); c.fill(); c.stroke();
      c.fillStyle = '#7fb3d5'; c.beginPath(); c.ellipse(lx + 26, ly + 36, 30, 18, 0.3, 0, 7); c.fill(); c.stroke();
      c.strokeStyle = 'rgba(36,23,38,0.55)'; c.lineWidth = 6;
      for (let i = -2; i <= 2; i++) { c.beginPath(); c.moveTo(lx + i * 24, ly + 48); c.lineTo(lx + i * 19, ly + 140); c.stroke(); }
    }
    c.restore(); // lean/hipDrop
  });
}

// ---------- world & coat textures ----------
const skyTex = (top: string, mid: string, low: string) => canvasTex(`sky-${top}`, 64, 512, (c, w, h) => {
  const g = c.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, top); g.addColorStop(0.55, mid); g.addColorStop(1, low);
  c.fillStyle = g; c.fillRect(0, 0, w, h);
});
const groundTex = () => canvasTex('ground-farm', 1024, 1024, (c, w, h) => {
  c.fillStyle = '#7d9c52'; c.fillRect(0, 0, w, h);
  const cols = ['#6e8c48', '#8fae5c', '#a87c50', '#b98a5a', '#5da868'];
  for (let i = 0; i < 260; i++) {
    c.fillStyle = cols[i % cols.length]; c.globalAlpha = 0.32 + (i % 5) * 0.1;
    c.beginPath(); c.ellipse((i * 173) % w, (i * 269) % h, 34 + (i % 7) * 24, 18 + (i % 5) * 13, (i % 9) * 0.35, 0, 7); c.fill();
  }
  c.globalAlpha = 1;
  for (let i = 0; i < 800; i++) {
    c.fillStyle = i % 3 ? 'rgba(90,64,40,0.45)' : 'rgba(240,220,190,0.5)';
    c.beginPath(); c.arc((i * 197) % w, (i * 311) % h, 2 + (i % 4), 0, 7); c.fill();
  }
  c.strokeStyle = 'rgba(70,120,50,0.85)'; c.lineWidth = 3;
  for (let i = 0; i < 320; i++) {
    const x = (i * 149) % w, y = (i * 227) % h;
    c.beginPath(); c.moveTo(x, y); c.lineTo(x - 5, y - 13); c.moveTo(x, y); c.lineTo(x + 2, y - 16); c.moveTo(x, y); c.lineTo(x + 7, y - 11); c.stroke();
  }
});
const pathTex = () => canvasTex('dirt-path', 256, 1024, (c, w, h) => {
  c.fillStyle = '#b98a5a'; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 120; i++) {
    c.fillStyle = ['#a87c50', '#c79a68', '#9c7248'][i % 3]; c.globalAlpha = 0.5;
    c.beginPath(); c.ellipse((i * 67) % w, (i * 113) % h, 26 + (i % 5) * 12, 16 + (i % 4) * 9, i * 0.4, 0, 7); c.fill();
  }
  c.globalAlpha = 1;
  for (let i = 0; i < 200; i++) { c.fillStyle = 'rgba(90,64,40,0.3)'; c.beginPath(); c.arc((i * 89) % w, (i * 137) % h, 2 + (i % 3), 0, 7); c.fill(); }
});
const plankTex = (base: string, dark: string) => canvasTex(`plank-${base}`, 512, 512, (c, w, h) => {
  c.fillStyle = base; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 6; i++) {
    c.fillStyle = i % 2 ? dark : base; c.fillRect(0, i * h / 6, w, h / 6);
    c.fillStyle = 'rgba(36,23,38,0.65)'; c.fillRect(0, i * h / 6, w, 5);
    c.strokeStyle = 'rgba(60,38,20,0.4)'; c.lineWidth = 3;
    for (let k = 0; k < 3; k++) { c.beginPath(); c.moveTo(0, i * h / 6 + 22 + k * 24); c.quadraticCurveTo(w / 2, i * h / 6 + 14 + k * 24, w, i * h / 6 + 24 + k * 24); c.stroke(); }
  }
});
const thatchTex = () => canvasTex('thatch', 512, 512, (c, w, h) => {
  c.fillStyle = '#a8873f'; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 700; i++) {
    c.strokeStyle = ['#8e6f30', '#c2a355', '#96783a', '#d4b96a'][i % 4]; c.lineWidth = 4;
    const x = (i * 71) % w, y = (i * 97) % h;
    c.beginPath(); c.moveTo(x, y); c.lineTo(x + 8, y + 52); c.stroke();
  }
  for (let r = 0; r < 5; r++) { c.fillStyle = 'rgba(70,50,18,0.35)'; c.fillRect(0, r * h / 5, w, 9); }
});
function boardTex(key: string, lines: [string, number, string][], bg = '#fffdf4', border = '#241726') {
  return canvasTex(`board-${key}`, 768, 512, (c, w, h) => {
    c.fillStyle = bg; c.fillRect(0, 0, w, h);
    c.strokeStyle = border; c.lineWidth = 18; c.strokeRect(12, 12, w - 24, h - 24);
    c.textAlign = 'center'; c.textBaseline = 'middle';
    const total = lines.reduce((n, l) => n + l[1] * 1.18, 0);
    let y = h / 2 - total / 2;
    for (const [txt, size, col] of lines) {
      c.fillStyle = col;
      let fs = size;
      c.font = `800 ${fs}px "Baloo 2", sans-serif`;
      const tw = c.measureText(txt).width;
      if (tw > w - 90) { fs = Math.floor(size * (w - 90) / tw); c.font = `800 ${fs}px "Baloo 2", sans-serif`; }
      c.fillText(txt, w / 2, y + size * 0.59); y += size * 1.18;
    }
  });
}
const heartTex = () => canvasTex('heart', 160, 160, (c) => {
  c.fillStyle = '#e4577a'; c.strokeStyle = INK; c.lineWidth = 7;
  c.beginPath(); c.moveTo(80, 138);
  c.bezierCurveTo(6, 84, 22, 18, 58, 22); c.bezierCurveTo(74, 24, 80, 38, 80, 48);
  c.bezierCurveTo(80, 38, 86, 24, 102, 22); c.bezierCurveTo(138, 18, 154, 84, 80, 138);
  c.fill(); c.stroke();
});
const glowTex = () => canvasTex('glow', 256, 256, (c) => {
  const g = c.createRadialGradient(128, 128, 8, 128, 128, 128);
  g.addColorStop(0, 'rgba(255,214,140,0.95)'); g.addColorStop(0.4, 'rgba(255,170,90,0.45)'); g.addColorStop(1, 'rgba(255,150,80,0)');
  c.fillStyle = g; c.fillRect(0, 0, 256, 256);
});
const sparkTex = () => canvasTex('spark', 160, 160, (c) => {
  c.fillStyle = '#ffd84a'; c.strokeStyle = INK; c.lineWidth = 6;
  c.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4, r = i % 2 ? 26 : 70;
    const x = 80 + Math.cos(a) * r, y = 80 + Math.sin(a) * r;
    if (i === 0) c.moveTo(x, y); else c.lineTo(x, y);
  }
  c.closePath(); c.fill(); c.stroke();
});

// ---------- 3D building blocks ----------
const matCache = new Map<string, THREE.Material>();
function mat(color: string, tex?: THREE.Texture, emissive = false) {
  const key = `${color}|${tex?.uuid ?? ''}|${emissive}`;
  let m = matCache.get(key);
  if (!m) {
    m = emissive || tex
      ? new THREE.MeshBasicMaterial({color, ...(tex ? {map: tex} : {}), transparent: !!tex && color === 'alpha', alphaTest: tex && color === 'alpha' ? 0.08 : 0, side: THREE.DoubleSide})
      : new THREE.MeshLambertMaterial({color});
    matCache.set(key, m);
  }
  return m;
}
const unitBox = new THREE.BoxGeometry(1, 1, 1);
const unitEdges = new THREE.EdgesGeometry(unitBox);
const edgeMat = new THREE.LineBasicMaterial({color: 0x241726, transparent: true, opacity: 0.5});
type V3 = [number, number, number];
function box(g: THREE.Group, p: V3, s: V3, color: string, rot: V3 = [0, 0, 0], tex?: THREE.Texture, ink = true) {
  const m = new THREE.Mesh(unitBox, mat(tex ? '#ffffff' : color, tex));
  m.position.set(...p); m.scale.set(...s); m.rotation.set(...rot);
  g.add(m);
  if (ink && Math.min(...s) > 0.045) { const e = new THREE.LineSegments(unitEdges, edgeMat); e.position.copy(m.position); e.scale.copy(m.scale); e.rotation.copy(m.rotation); g.add(e); }
  return m;
}
function cyl(g: THREE.Group, p: V3, r: number, h: number, color: string, rot: V3 = [0, 0, 0], seg = 14, r2?: number) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r2 ?? r, r, h, seg), mat(color));
  m.position.set(...p); m.rotation.set(...rot); g.add(m); return m;
}
function ball(g: THREE.Group, p: V3, r: number, color: string, sy = 1, emissive = false, sx = 1, sz = 1) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 15), mat(color, undefined, emissive));
  m.position.set(...p); m.scale.set(sx, sy, sz); g.add(m); return m;
}
function plane(g: THREE.Group, p: V3, w: number, h: number, tex: THREE.Texture, rot: V3 = [0, 0, 0], opacity = 1) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({map: tex, transparent: true, alphaTest: 0.05, side: THREE.DoubleSide, opacity}));
  m.position.set(...p); m.rotation.set(...rot); g.add(m); return m;
}
function shadowBlob(g: THREE.Group, x: number, z: number, r: number, sx = 1) {
  const m = new THREE.Mesh(new THREE.CircleGeometry(r, 22),
    new THREE.MeshBasicMaterial({color: 0x2a1a20, transparent: true, opacity: 0.32}));
  m.rotation.x = -Math.PI / 2; m.position.set(x, 0.02, z); m.scale.set(sx, 0.55, 1); g.add(m);
}
function cable(g: THREE.Group, pts: V3[], color = '#1c1c26', r = 0.022) {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
  g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 40, r, 7), mat(color)));
}

// ---------- set pieces: peternakan kampung ----------
function house(g: THREE.Group, x: number, z: number, w: number, wall: string, roof: string, ry = 0) {
  const hs = new THREE.Group(); hs.position.set(x, 0, z); hs.rotation.y = ry;
  box(hs, [0, 1.25, 0], [w, 2.5, 2.2], '#ffffff', [0, 0, 0], plankTex(wall, wall));
  box(hs, [-w / 4 - 0.1, 3.05, 0], [w / 1.55, 0.16, 2.9], roof, [0, 0, 0.62]);
  box(hs, [w / 4 + 0.1, 3.05, 0], [w / 1.55, 0.16, 2.9], roof, [0, 0, -0.62]);
  box(hs, [0, 0.95, 1.12], [0.72, 1.9, 0.08], '#5c3d24');
  for (const dx of [-w / 2 + 0.62, w / 2 - 0.62]) {
    box(hs, [dx, 1.55, 1.12], [0.78, 0.92, 0.07], '#ffe2ae');
    box(hs, [dx, 1.55, 1.17], [0.07, 0.92, 0.04], '#5c3d24', [0, 0, 0], undefined, false);
    box(hs, [dx, 1.55, 1.17], [0.78, 0.07, 0.04], '#5c3d24', [0, 0, 0], undefined, false);
  }
  box(hs, [0, 2.62, 1.0], [w + 0.5, 0.14, 0.7], roof);
  g.add(hs);
}
function pagarBambu(g: THREE.Group, x0: number, z0: number, x1: number, z1: number, h = 1.05) {
  const len = Math.hypot(x1 - x0, z1 - z0), n = Math.max(2, Math.round(len / 0.34));
  for (let i = 0; i <= n; i++) {
    const t = i / n, x = lerp(x0, x1, t), z = lerp(z0, z1, t);
    cyl(g, [x, h / 2, z], 0.045, h + (i % 3) * 0.05, i % 2 ? '#c9b06a' : '#b89c54', [0, 0, (i % 5 - 2) * 0.012], 9);
    cyl(g, [x, h * 0.62, z], 0.052, 0.05, '#9c8145', [0, 0, 0], 9);
  }
  const ang = Math.atan2(z1 - z0, x1 - x0);
  for (const y of [h * 0.34, h * 0.78]) {
    const rail = cyl(g, [(x0 + x1) / 2, y, (z0 + z1) / 2], 0.035, len, '#a8873f', [0, 0, Math.PI / 2], 9);
    rail.rotation.order = 'YXZ'; rail.rotation.y = -ang;
  }
}
function ember3d(g: THREE.Group, x: number, z: number, isi: string, s = 1) {
  cyl(g, [x, 0.26 * s, z], 0.24 * s, 0.52 * s, '#8a93a8', [0, 0, 0], 16, 0.3 * s);
  cyl(g, [x, 0.52 * s, z], 0.28 * s, 0.04 * s, isi, [0, 0, 0], 16);
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.28 * s, 0.022 * s, 8, 20, Math.PI), mat('#5c6474'));
  handle.position.set(x, 0.54 * s, z); handle.rotation.z = 0.25; g.add(handle);
  shadowBlob(g, x, z, 0.36 * s);
}
function bananaTree(g: THREE.Group, x: number, z: number, s = 1) {
  cyl(g, [x, 1.1 * s, z], 0.09 * s, 2.2 * s, '#6e9c52', [0, 0, 0.08]);
  for (let i = 0; i < 7; i++) {
    const a = i * Math.PI * 2 / 7;
    const leaf = box(g, [x + Math.cos(a) * 0.85 * s, (2.45 - (i % 3) * 0.22) * s, z + Math.sin(a) * 0.85 * s],
      [1.28 * s, 0.04, 0.5 * s], i % 2 ? '#4c9159' : '#5da868', [Math.sin(a) * 0.5, -a, Math.cos(a) * 0.5], undefined, false);
    leaf.rotation.order = 'YXZ';
  }
  ball(g, [x + 0.25 * s, 1.95 * s, z + 0.15], 0.17 * s, '#ffd84a', 1.5);
  shadowBlob(g, x, z, 0.7 * s);
}
function coconutTree(g: THREE.Group, x: number, z: number, s = 1, lean = 0.16) {
  let px = x, py = 0;
  for (let i = 0; i < 5; i++) {
    const nx = px + lean * s * 0.55, ny = py + 0.85 * s;
    cyl(g, [(px + nx) / 2, (py + ny) / 2, z], 0.1 * s * (1 - i * 0.1), 0.92 * s, '#8a6a48', [0, 0, -Math.atan2(nx - px, ny - py)], 10);
    px = nx; py = ny;
  }
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI * 2 / 8 + 0.4;
    const leaf = box(g, [px + Math.cos(a) * 0.95 * s, py + 0.32 * s - (i % 3) * 0.16 * s, z + Math.sin(a) * 0.95 * s],
      [1.45 * s, 0.035, 0.36 * s], i % 2 ? '#3f7d4e' : '#4c9159', [Math.sin(a) * 0.62, -a, Math.cos(a) * 0.62], undefined, false);
    leaf.rotation.order = 'YXZ';
  }
  for (let i = 0; i < 4; i++) ball(g, [px + Math.cos(i * 1.7) * 0.2 * s, py - 0.12 * s, z + Math.sin(i * 1.7) * 0.2 * s], 0.14 * s, '#7a9c3f');
  shadowBlob(g, x, z, 0.6 * s);
}
function mangoTree(g: THREE.Group, x: number, z: number, s = 1) {
  cyl(g, [x, 0.95 * s, z], 0.15 * s, 1.9 * s, '#5c3d24', [0, 0, 0.06]);
  ball(g, [x, 2.5 * s, z], 1.15 * s, '#3f7d4e', 0.88);
  ball(g, [x - 0.78 * s, 2.05 * s, z + 0.2], 0.78 * s, '#4c9159', 0.88);
  ball(g, [x + 0.8 * s, 2.15 * s, z - 0.15], 0.84 * s, '#356b42', 0.88);
  for (let i = 0; i < 9; i++) ball(g, [x + Math.cos(i * 2.4) * 0.95 * s, (2.0 + (i % 3) * 0.4) * s, z + Math.sin(i * 2.4) * 0.8 * s + 0.3], 0.09 * s, '#f2a65a');
  shadowBlob(g, x, z, 1.0 * s);
}
function clothesline(g: THREE.Group, x: number, z: number, ry: number) {
  const cl = new THREE.Group(); cl.position.set(x, 0, z); cl.rotation.y = ry;
  for (const dx of [-1.1, 1.1]) cyl(cl, [dx, 0.95, 0], 0.035, 1.9, '#8a6a48');
  cable(cl, [[-1.1, 1.86, 0], [0, 1.72, 0], [1.1, 1.86, 0]], '#5c4a38', 0.014);
  const cols = ['#e88bb0', '#7fb3d5', '#ffd84a', '#ffffff', '#a8d8c8'];
  for (let i = 0; i < 5; i++) box(cl, [-0.85 + i * 0.43, 1.42 - Math.sin(i * 1.2) * 0.03, 0], [0.34, 0.52, 0.03], cols[i], [0, 0, (i % 2 ? 0.05 : -0.05)], undefined, false);
  g.add(cl);
}
function motorbike(g: THREE.Group, x: number, z: number, ry: number, color: string) {
  const mb = new THREE.Group(); mb.position.set(x, 0, z); mb.rotation.y = ry;
  for (const dx of [-0.42, 0.42]) {
    const w = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.055, 10, 22), mat('#1c1c26'));
    w.position.set(dx, 0.22, 0); mb.add(w);
    cyl(mb, [dx, 0.22, 0], 0.07, 0.06, '#c9ccd6', [Math.PI / 2, 0, 0]);
  }
  box(mb, [0.02, 0.48, 0], [0.78, 0.2, 0.2], color, [0, 0, 0.1]);
  box(mb, [-0.18, 0.66, 0], [0.52, 0.1, 0.24], '#26262f', [0, 0, 0.06]);
  cyl(mb, [0.48, 0.72, 0], 0.03, 0.55, '#3a3a48', [0, 0, -0.5]);
  box(mb, [0.62, 0.92, 0], [0.08, 0.08, 0.52], '#3a3a48', [0, 0, 0], undefined, false);
  ball(mb, [0.58, 0.8, 0], 0.075, '#ffd98a', 1, true);
  box(mb, [-0.52, 0.62, 0], [0.3, 0.3, 0.34], '#33304a');
  g.add(mb); shadowBlob(g, x, z, 0.62);
}
function signBoard(g: THREE.Group, x: number, z: number, w: number, tex: THREE.Texture, ry = 0, poleH = 1.0) {
  cyl(g, [x - w * 0.32, poleH / 2, z], 0.045, poleH, '#6e4a2a');
  cyl(g, [x + w * 0.32, poleH / 2, z], 0.045, poleH, '#6e4a2a');
  const p = plane(g, [x, poleH + w * 0.33, z], w, w * 0.667, tex, [0, ry, 0]);
  box(g, [x, poleH + w * 0.33, z - 0.045], [w + 0.08, w * 0.667 + 0.08, 0.05], '#7a5432', [0, ry, 0]);
  shadowBlob(g, x, z, w * 0.42);
  return p;
}


// ---------- aktor & adegan ----------
// Mesin aksi per aktor: daftar segmen cerita (frame lokal adegan).
// Tiap segmen = satu aksi terbaca (jemur, kaget mundur, tutup kepala,
// jalan/lari berpindah nyata, nunduk memungut, menunjuk langit, duduk
// menoleh, mengintip, menunjukkan es, geleng). Varian pose berganti
// mengikuti fase aksi (langkah kaki/tangan), bukan bounce ritmis.
type Seg = {
  until: number; pose: Pose; expr?: Expr; prop?: string;
  to?: [number, number]; // posisi akhir segmen (x,z) — berpindah nyata
  cycle?: number; vars?: number[]; progVars?: boolean; // fase varian
  flip?: boolean; y?: number; hop?: number; // hop = lompat kaget sekali
};
type Actor = {char: string; x: number; z: number; y?: number; s?: number; expr: Expr; segs: Seg[]};
const A = (char: string, x: number, z: number, s: number, expr: Expr, segs: Seg[], y = 0): Actor =>
  ({char, x, z, s, expr, segs, y});
type Scene = {
  word: number; camA: V3; camB: V3; lookA: V3; lookB: V3; fov: number; roll: number;
  sky: [string, string, string]; fog: string; mode: string; actors: Actor[];
};
const SIANG: [string, string, string] = ['#3e7fd2', '#7fb3e8', '#d8ecf7'];
const MENDUNG: [string, string, string] = ['#3a4a6e', '#6e7f9e', '#b8c4d4'];
const BADAI: [string, string, string] = ['#2c3550', '#54627e', '#93a3b8'];
const CERAH: [string, string, string] = ['#4a90d9', '#9fd0ee', '#ffe6bc'];
const AWAN: [string, string, string] = ['#5468a8', '#93a8cc', '#e8f0f8'];
const SORE: [string, string, string] = ['#5468b0', '#e89a5c', '#ffd9a0'];
void SIANG;

const SCENES: Scene[] = [
  { // 1 HOOK: Sinta jemur baju -> es jatuh -> kaget mundur -> tutup kepala -> mendongak
    word: 0, camA: [0.25, 1.42, 3.7], camB: [0.02, 1.38, 3.42], lookA: [-0.1, 1.36, -0.8], lookB: [-0.14, 1.34, -0.75], fov: 72, roll: -0.02,
    sky: MENDUNG, fog: '#a8b4c4', mode: 'hook',
    actors: [
      A('sinta', -0.55, -0.15, 1.14, 'smile', [
        {until: 22, pose: 'hang', expr: 'smile', prop: 'jemur', cycle: 8, vars: [0, 1, 0, 2]},
        {until: 34, pose: 'reach', expr: 'open', cycle: 9, vars: [0, 1]},
        {until: 46, pose: 'startle', expr: 'panic', to: [-0.88, -0.05], vars: [1], hop: 0.07},
        {until: 70, pose: 'cover', expr: 'panic', cycle: 14, vars: [0, 1]},
        {until: 96, pose: 'lookUp', expr: 'open', cycle: 13, vars: [0, 1]},
      ]),
      A('anak', 1.75, -2.9, 0.85, 'smile', [
        {until: 30, pose: 'pointSky', expr: 'open', cycle: 12, vars: [0, 2]},
        {until: 42, pose: 'startle', expr: 'panic', vars: [1], hop: 0.06},
        {until: 96, pose: 'coverWalk', expr: 'panic', to: [0.85, -2.55], cycle: 5, vars: [0, 0, 1, 1]},
      ]),
    ],
  },
  { // 2 atap bunyi kayak ditaburi kerikil: mendongak -> tutup telinga -> kaget -> merunduk
    word: 8, camA: [-0.7, 3.3, 3.35], camB: [-0.35, 3.16, 3.1], lookA: [0.1, 2.82, -1.4], lookB: [0.05, 2.77, -1.35], fov: 70, roll: 0.02,
    sky: BADAI, fog: '#8a9ab0', mode: 'atap',
    actors: [A('sinta', -0.8, -0.85, 0.97, 'open', [
      {until: 30, pose: 'lookUp', expr: 'open', cycle: 12, vars: [0, 1]},
      {until: 62, pose: 'cover', expr: 'panic', cycle: 13, vars: [1, 0]},
      {until: 74, pose: 'startle', expr: 'panic', to: [-1.02, -0.7], vars: [1], hop: 0.06},
      {until: 94, pose: 'duck', expr: 'panic', vars: [0], progVars: true},
    ])],
  },
  { // 3 bukan hujan biasa, es dari langit: jalan Malang, tetangga & ibu lari berteduh
    word: 14, camA: [0.9, 1.5, 4.3], camB: [0.45, 1.45, 4.0], lookA: [-0.15, 1.3, -1.0], lookB: [-0.2, 1.28, -0.95], fov: 72, roll: -0.018,
    sky: BADAI, fog: '#8a9ab0', mode: 'jalan',
    actors: [
      A('sinta', -0.75, -0.1, 1.1, 'open', [
        {until: 48, pose: 'pointSky', expr: 'open', to: [-0.45, -0.15], cycle: 12, vars: [0, 1, 2, 1]},
        {until: 99, pose: 'coverWalk', expr: 'panic', to: [-1.15, -0.35], cycle: 5, vars: [0, 0, 1, 1]},
      ]),
      A('tetangga', 0.88, -0.55, 1.02, 'open', [
        {until: 14, pose: 'startle', expr: 'panic', vars: [1], hop: 0.06},
        {until: 68, pose: 'coverWalk', expr: 'panic', to: [1.55, -1.5], cycle: 5, vars: [0, 0, 1, 1]},
        {until: 99, pose: 'duck', expr: 'panic', vars: [0, 1], progVars: true},
      ]),
      A('ibu2', 1.72, -2.45, 0.92, 'open', [
        {until: 18, pose: 'lookUp', expr: 'open', vars: [0]},
        {until: 72, pose: 'coverWalk', expr: 'panic', to: [0.75, -2.6], cycle: 5, vars: [1, 1, 0, 0]},
        {until: 99, pose: 'peek', expr: 'open', flip: true, cycle: 14, vars: [0, 1]},
      ]),
    ],
  },
  { // 4 kok bisa kota tropis kehujanan es: menunjukkan es -> menunjuk langit sambil pegang es
    word: 21, camA: [0.35, 1.55, 3.15], camB: [0.12, 1.5, 2.9], lookA: [-0.25, 1.42, -0.6], lookB: [-0.28, 1.4, -0.55], fov: 68, roll: 0.02,
    sky: MENDUNG, fog: '#a8b4c4', mode: 'kokbisa',
    actors: [A('sinta', -0.55, -0.05, 1.22, 'open', [
      {until: 34, pose: 'present', expr: 'open', prop: 'es', cycle: 12, vars: [0, 1]},
      {until: 68, pose: 'pointSky', expr: 'open', prop: 'es', cycle: 12, vars: [0, 1, 2]},
    ])],
  },
  { // 5 sialnya jemuran setengah kering: menarik jemuran -> memungut -> membawa keranjang pergi
    word: 27, camA: [-0.85, 1.6, 3.9], camB: [-0.45, 1.52, 3.62], lookA: [0.05, 1.35, -0.9], lookB: [0.0, 1.32, -0.85], fov: 71, roll: -0.02,
    sky: BADAI, fog: '#8a9ab0', mode: 'jemuran',
    actors: [A('sinta', -0.95, 0.15, 1.1, 'sad', [
      {until: 32, pose: 'pull', expr: 'sad', prop: 'jemur', cycle: 9, vars: [0, 1, 0, 1]},
      {until: 56, pose: 'bow', expr: 'sad', prop: 'jemur', vars: [0, 1, 2, 1], progVars: true},
      {until: 84, pose: 'carryWalk', expr: 'sad', prop: 'keranjang', to: [-0.1, -0.25], cycle: 5, vars: [0, 1, 0, 1]},
    ])],
  },
  { // 6 angin kencang pohon tumbang: Sinta & tetangga lari menjauh lalu merunduk
    word: 32, camA: [0.75, 1.65, 4.45], camB: [0.35, 1.58, 4.15], lookA: [-0.2, 1.45, -1.1], lookB: [-0.25, 1.42, -1.05], fov: 73, roll: 0.022,
    sky: BADAI, fog: '#8494ac', mode: 'pohon',
    actors: [
      A('sinta', 0.85, 0.05, 1.08, 'panic', [
        {until: 20, pose: 'startle', expr: 'panic', vars: [0, 1], progVars: true},
        {until: 54, pose: 'run', expr: 'panic', to: [1.28, -0.2], cycle: 4, vars: [0, 1, 2, 3]},
        {until: 84, pose: 'duck', expr: 'panic', vars: [0, 1], progVars: true},
      ]),
      A('tetangga', 1.85, -1.6, 0.98, 'open', [
        {until: 24, pose: 'point', expr: 'panic', flip: true},
        {until: 58, pose: 'coverWalk', expr: 'panic', to: [2.2, -1.3], cycle: 5, vars: [0, 0, 1, 1]},
        {until: 84, pose: 'cover', expr: 'panic', cycle: 13, vars: [0, 1]},
      ]),
    ],
  },
  { // 7 untungnya sebentar, berhenti: keluar memeriksa -> mendongak -> memungut es -> menunjukkan
    word: 37, camA: [-0.6, 1.5, 4.1], camB: [-0.25, 1.45, 3.82], lookA: [0.0, 1.32, -0.9], lookB: [-0.04, 1.3, -0.85], fov: 71, roll: -0.016,
    sky: CERAH, fog: '#cfe4d8', mode: 'berhenti',
    actors: [
      A('sinta', -1.55, -0.35, 1.12, 'open', [
        {until: 40, pose: 'walk', expr: 'open', to: [-0.7, -0.05], cycle: 5, vars: [0, 1, 2, 3]},
        {until: 70, pose: 'lookUp', expr: 'smile', cycle: 13, vars: [0, 1]},
        {until: 100, pose: 'bow', expr: 'smile', vars: [0, 1, 2, 1], progVars: true},
        {until: 125, pose: 'present', expr: 'smile', prop: 'es', cycle: 12, vars: [0, 1]},
      ]),
      A('anak', 1.55, -2.4, 0.88, 'open', [
        {until: 14, pose: 'peek', expr: 'open', flip: true, vars: [0]},
        {until: 52, pose: 'walk', expr: 'smile', to: [1.0, -2.05], cycle: 5, vars: [0, 1, 2, 3]},
        {until: 88, pose: 'bow', expr: 'smile', vars: [0, 1, 2, 1], progVars: true},
        {until: 125, pose: 'present', expr: 'laugh', prop: 'es', cycle: 11, vars: [1, 0]},
      ]),
    ],
  },
  { // 8 kenapa es tidak mencair di jalan: nunduk memeriksa es -> menunjukkan -> menunjuk genangan
    word: 45, camA: [0.15, 3.9, 2.6], camB: [-0.1, 3.7, 2.4], lookA: [-0.15, 0.55, -0.9], lookB: [-0.2, 0.5, -0.85], fov: 70, roll: -0.02,
    sky: CERAH, fog: '#c4dcf0', mode: 'aspal',
    actors: [A('sinta', -0.85, 0.45, 1.05, 'open', [
      {until: 38, pose: 'bow', expr: 'open', to: [-0.55, 0.1], vars: [0, 1, 2, 2], progVars: true},
      {until: 58, pose: 'present', expr: 'open', prop: 'es', cycle: 11, vars: [0, 1]},
      {until: 79, pose: 'pointDown', expr: 'open', prop: 'es'},
    ])],
  },
  { // 9 kata BMKG biangnya cumulonimbus: menunjuk awan, petugas mencatat lalu ikut menunjuk
    word: 52, camA: [0.5, 1.35, 4.6], camB: [0.15, 1.3, 4.3], lookA: [-0.15, 1.85, -1.6], lookB: [-0.2, 1.8, -1.55], fov: 74, roll: 0.018,
    sky: BADAI, fog: '#7e8ea8', mode: 'cumulonimbus',
    actors: [
      A('sinta', -0.95, 0.25, 1.08, 'open', [
        {until: 58, pose: 'pointSky', expr: 'open', cycle: 13, vars: [0, 1, 2, 1]},
        {until: 94, pose: 'walk', expr: 'open', to: [-0.3, -0.05], cycle: 5, vars: [0, 1, 2, 3]},
        {until: 130, pose: 'pointSky', expr: 'open', cycle: 13, vars: [2, 1, 0]},
      ]),
      A('petugas', 1.15, -0.5, 1.0, 'stern', [
        {until: 68, pose: 'write', expr: 'stern', prop: 'tulis', cycle: 6, vars: [0, 1, 2, 1]},
        {until: 104, pose: 'pointSky', expr: 'open', prop: 'clipboardL', cycle: 13, vars: [0, 1]},
        {until: 130, pose: 'write', expr: 'stern', prop: 'tulis', cycle: 6, vars: [1, 2, 0]},
      ]),
    ],
  },
  { // 10 di puncaknya suhu di bawah 0: kedinginan memeluk diri -> menunjuk termometer
    word: 60, camA: [0.3, 1.7, 3.8], camB: [0.0, 1.64, 3.52], lookA: [-0.15, 1.6, -0.9], lookB: [-0.18, 1.58, -0.85], fov: 70, roll: -0.02,
    sky: AWAN, fog: '#b8c8dc', mode: 'puncak',
    actors: [A('sinta', -0.8, 0.05, 1.1, 'panic', [
      {until: 46, pose: 'hug', expr: 'panic', cycle: 7, vars: [0, 1]},
      {until: 93, pose: 'point', expr: 'open', cycle: 14, vars: [0]},
    ])],
  },
  { // 11 butiran air terangkat membeku membesar: tangan mengikuti butiran naik
    word: 67, camA: [-0.55, 1.75, 4.15], camB: [-0.2, 1.68, 3.88], lookA: [0.1, 1.7, -1.0], lookB: [0.05, 1.68, -0.95], fov: 72, roll: 0.02,
    sky: AWAN, fog: '#aec0d4', mode: 'arusnaik',
    actors: [A('sinta', -0.92, 0.2, 1.06, 'open', [
      {until: 68, pose: 'pointSky', expr: 'open', to: [-0.62, 0.05], vars: [2, 0, 1, 1], progVars: true},
      {until: 115, pose: 'reach', expr: 'open', cycle: 12, vars: [0, 1]},
    ])],
  },
  { // 12 jatuh didorong angin turun kencang: melawan angin sambil tutup kepala -> merunduk
    word: 75, camA: [0.65, 2.2, 4.2], camB: [0.3, 2.05, 3.92], lookA: [-0.2, 1.55, -1.1], lookB: [-0.25, 1.5, -1.05], fov: 72, roll: -0.022,
    sky: BADAI, fog: '#8494ac', mode: 'anginturun',
    actors: [A('sinta', 0.95, 0.3, 1.04, 'panic', [
      {until: 48, pose: 'coverWalk', expr: 'panic', to: [0.4, 0.05], cycle: 6, vars: [0, 0, 1, 1]},
      {until: 72, pose: 'duck', expr: 'panic', vars: [0, 1], progVars: true},
    ])],
  },
  { // 13 bayangkan lift menuju freezer (Sinta di kabin, lihat liftSet)
    word: 80, camA: [0.4, 2.0, 4.85], camB: [0.1, 1.94, 4.55], lookA: [-0.15, 2.1, -1.0], lookB: [-0.18, 2.07, -0.95], fov: 72, roll: 0.016,
    sky: AWAN, fog: '#b8c8dc', mode: 'liftnaik',
    actors: [],
  },
  { // 14 air naik dibekukan, lift turun ngebut (Sinta berpegangan di kabin)
    word: 84, camA: [-0.45, 2.05, 4.8], camB: [-0.15, 1.98, 4.5], lookA: [0.05, 2.05, -1.0], lookB: [0.0, 2.02, -0.95], fov: 72, roll: -0.02,
    sky: AWAN, fog: '#aec0d4', mode: 'liftturun',
    actors: [],
  },
  { // 15 jatuhnya cepat: mendongak -> kaget mundur saat es mendarat -> merunduk -> kaget lagi
    word: 93, camA: [0.55, 2.6, 3.9], camB: [0.2, 2.3, 3.62], lookA: [-0.25, 1.2, -0.9], lookB: [-0.3, 1.1, -0.85], fov: 71, roll: 0.02,
    sky: MENDUNG, fog: '#a8b4c4', mode: 'jatuhcepat',
    actors: [A('sinta', 0.82, 0.15, 1.06, 'open', [
      {until: 46, pose: 'lookUp', expr: 'open', cycle: 12, vars: [0, 1]},
      {until: 62, pose: 'startle', expr: 'panic', to: [0.98, 0.0], vars: [1], hop: 0.07},
      {until: 98, pose: 'duck', expr: 'panic', vars: [0, 1, 0], progVars: true},
      {until: 124, pose: 'lookUp', expr: 'panic', cycle: 12, vars: [0, 1]},
      {until: 140, pose: 'startle', expr: 'panic', to: [1.05, -0.1], vars: [1], hop: 0.06},
      {until: 152, pose: 'cover', expr: 'panic', vars: [0]},
    ])],
  },
  { // 16 bukan salju, pohon tumbang gara-gara angin: geleng -> menunjuk pohon -> jalan memeriksa
    word: 104, camA: [-0.5, 1.6, 4.4], camB: [-0.15, 1.54, 4.1], lookA: [0.05, 1.5, -1.1], lookB: [0.0, 1.48, -1.05], fov: 73, roll: -0.018,
    sky: MENDUNG, fog: '#9fb0c2', mode: 'bukansalju',
    actors: [A('sinta', -0.35, 0.2, 1.1, 'stern', [
      {until: 54, pose: 'shake', expr: 'stern', cycle: 8, vars: [0, 1, 2, 1]},
      {until: 112, pose: 'point', expr: 'stern', cycle: 15, vars: [0]},
      {until: 150, pose: 'walk', expr: 'open', to: [0.5, -0.15], cycle: 5, vars: [0, 1, 2, 3]},
      {until: 184, pose: 'bow', expr: 'open', vars: [0, 1, 2, 1], progVars: true},
    ])],
  },
  { // 17 Sinta menunggu di dalam: duduk menoleh jendela -> tutup telinga -> menoleh lagi
    word: 117, camA: [0.35, 1.55, 3.85], camB: [0.05, 1.5, 3.58], lookA: [-0.15, 1.35, -0.9], lookB: [-0.18, 1.33, -0.85], fov: 70, roll: 0.014,
    sky: SORE, fog: '#d8b490', mode: 'dalam',
    actors: [A('sinta', -0.85, -1.12, 1.08, 'sleepy', [
      {until: 30, pose: 'sitWait', expr: 'sleepy', cycle: 15, vars: [0, 1, 2, 1]},
      {until: 50, pose: 'sitCover', expr: 'panic', cycle: 11, vars: [0, 1]},
      {until: 76, pose: 'sitWait', expr: 'open', cycle: 13, vars: [2, 1, 2]},
    ], 0.22)],
  },
  { // 18 yang jatuh es dari freezer langit: menunjukkan es -> menunjuk freezer -> anak memungut
    word: 124, camA: [0.6, 1.5, 4.35], camB: [0.25, 1.45, 4.05], lookA: [-0.15, 1.75, -1.2], lookB: [-0.2, 1.7, -1.15], fov: 73, roll: -0.02,
    sky: SORE, fog: '#e0bc94', mode: 'freezerlangit',
    actors: [
      A('sinta', -0.85, 0.15, 1.1, 'proud', [
        {until: 48, pose: 'present', expr: 'proud', prop: 'es', cycle: 12, vars: [0, 1]},
        {until: 98, pose: 'pointSky', expr: 'proud', prop: 'es', cycle: 13, vars: [0, 1, 2]},
        {until: 134, pose: 'present', expr: 'smile', prop: 'es', cycle: 12, vars: [1, 0]},
      ]),
      A('anak', 1.7, -2.5, 0.88, 'open', [
        {until: 44, pose: 'pointSky', expr: 'open', flip: true, cycle: 12, vars: [0, 2]},
        {until: 88, pose: 'walk', expr: 'smile', to: [1.1, -2.1], cycle: 5, vars: [0, 1, 2, 3]},
        {until: 114, pose: 'bow', expr: 'smile', vars: [0, 1, 2], progVars: true},
        {until: 134, pose: 'present', expr: 'laugh', prop: 'es', vars: [0]},
      ]),
    ],
  },
  { // 19 penutup: mengintip jendela -> kaget -> lari -> sembunyi di balik sofa
    word: 135, camA: [-0.35, 1.55, 3.9], camB: [-0.05, 1.5, 3.62], lookA: [0.05, 1.4, -0.9], lookB: [0.0, 1.38, -0.85], fov: 70, roll: 0.018,
    sky: SORE, fog: '#d8b490', mode: 'penutup',
    actors: [A('sinta', 0.08, -1.85, 1.14, 'open', [
      {until: 54, pose: 'peek', expr: 'open', flip: true, cycle: 16, vars: [0, 1, 0]},
      {until: 72, pose: 'startle', expr: 'panic', to: [0.18, -1.4], vars: [1], hop: 0.06},
      {until: 112, pose: 'run', expr: 'panic', to: [0.3, -0.8], cycle: 4, vars: [0, 1, 2, 3]},
      {until: 130, pose: 'walk', expr: 'panic', to: [0.28, -1.95], cycle: 5, vars: [0, 1, 2, 3]},
      {until: 165, pose: 'duck', expr: 'panic', vars: [1, 0, 1], progVars: true},
    ])],
  },
];
export const SCENE_STARTS = SCENES.map((s) => Math.round(WORDS[s.word].s * FPS));
const rnd = (i: number) => { const v = Math.sin(i * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };

// ---------- cuaca & properti cerita ----------
function hail(g: THREE.Group, frame: number, n: number, x0: number, x1: number, z0: number, z1: number, surf: number, top = 5.2, wind = 0) {
  // es jatuh lalu MEMANTUL di permukaan (surf) — tak pernah menembus atap/tanah
  for (let i = 0; i < n; i++) {
    const r = 0.032 + rnd(i * 3 + 1) * 0.032;
    const speed = 0.055 + rnd(i * 7 + 2) * 0.035;
    const p = (frame * speed + rnd(i * 13 + 5)) % 1;
    const xBase = lerp(x0, x1, rnd(i * 17 + 3));
    const z = lerp(z0, z1, rnd(i * 19 + 4));
    let y: number, x = xBase;
    if (p < 0.84) { const q = p / 0.84; y = lerp(top, surf + r, q * q * 0.35 + q * 0.65); x = xBase + wind * q; }
    else { const q = (p - 0.84) / 0.16; y = surf + r + Math.sin(q * Math.PI) * 0.16; x = xBase + wind + q * 0.14; }
    ball(g, [x, y, z], r, i % 3 ? '#eaf7ff' : '#bfe6ff', 0.92, true);
  }
}
function iceBox(g: THREE.Group, p: V3, s: V3, rot: V3 = [0, 0, 0], col = '#dff3ff') {
  const m = new THREE.Mesh(unitBox, new THREE.MeshBasicMaterial({color: col}));
  m.position.set(...p); m.scale.set(...s); m.rotation.set(...rot); g.add(m); return m;
}
function iceOnGround(g: THREE.Group, n: number, x0: number, x1: number, z0: number, z1: number, y = 0.05) {
  for (let i = 0; i < n; i++) {
    const s = 0.08 + rnd(i * 23 + 7) * 0.1;
    iceBox(g, [lerp(x0, x1, rnd(i * 29 + 1)), y + s * 0.3, lerp(z0, z1, rnd(i * 31 + 2))],
      [s, s * 0.7, s], [rnd(i) * 0.5, rnd(i * 3) * 1.2, rnd(i * 5) * 0.5], i % 2 ? '#eaf7ff' : '#bfe6ff');
  }
}
function jemuran(g: THREE.Group, x: number, z: number, ry: number, frame: number, sway: number, wet = false) {
  const cl = new THREE.Group(); cl.position.set(x, 0, z); cl.rotation.y = ry;
  for (const dx of [-1.35, 1.35]) {
    cyl(cl, [dx, 1.05, 0], 0.04, 2.1, '#8a6a48');
    box(cl, [dx, 2.02, 0], [0.06, 0.06, 0.85], '#8a6a48', [0, 0, 0], undefined, false);
  }
  const cols = wet ? ['#c96a92', '#5c94c4', '#d9b45c', '#dfe8ee', '#6eb89a'] : ['#e88bb0', '#7fb3d5', '#ffd84a', '#ffffff', '#a8d8c8'];
  for (const zz of [-0.32, 0.32]) {
    cable(cl, [[-1.35, 2.06, zz], [0, 1.94, zz], [1.35, 2.06, zz]], '#5c4a38', 0.014);
    for (let i = 0; i < 5; i++) {
      const pivot = new THREE.Group();
      const px = -1.05 + i * 0.53;
      pivot.position.set(px, 2.0 - Math.sin((i + 1) / 6 * Math.PI) * 0.1, zz);
      pivot.rotation.x = Math.sin(frame * 0.09 + i * 1.7 + zz * 4) * sway;
      pivot.rotation.z = Math.sin(frame * 0.07 + i * 2.3) * sway * 0.55;
      const col = cols[(i + (zz > 0 ? 2 : 0)) % 5];
      box(pivot, [0, -0.3, 0], [0.4, 0.56, 0.02], col, [0, 0, 0], undefined, false); // badan baju
      box(pivot, [-0.27, -0.14, 0], [0.16, 0.3, 0.02], col, [0, 0, 0.5], undefined, false); // lengan
      box(pivot, [0.27, -0.14, 0], [0.16, 0.3, 0.02], col, [0, 0, -0.5], undefined, false);
      box(pivot, [0, -0.42, 0.012], [0.4, 0.09, 0.04], '#ffffff', [0, 0, 0], undefined, false);
      cyl(pivot, [0, 0.05, 0], 0.016, 0.12, '#5c4a38', [0, 0, 0], 6); // gantungan ke tali
      if (wet) for (let d = 0; d < 3; d++)
        ball(pivot, [-0.14 + d * 0.14, -0.62 - ((frame * 0.03 + d * 0.33 + i * 0.21) % 0.3), 0.03], 0.028, '#7fd4ff', 1.5, true);
      cl.add(pivot);
    }
  }
  g.add(cl); shadowBlob(g, x, z, 1.25, 1.5);
}
function roofTiles(g: THREE.Group, cx: number, cy: number, cz: number, w: number, ang: number) {
  // deret genting di lereng atap depan — permukaan pantul es terlihat jelas
  for (let row = 0; row < 5; row++) for (let i = 0; i < 11; i++) {
    const lx = -w / 2 + (i + 0.5) * w / 11, ly = (row - 2) * 0.34;
    const m = box(g, [cx + lx, cy + Math.sin(ang) * ly + 0.05, cz + Math.cos(ang) * ly],
      [w / 11 - 0.035, 0.07, 0.36], (row + i) % 2 ? '#a84a38' : '#8e3b2e', [ang, 0, 0], undefined, false);
    m.rotation.order = 'YXZ';
  }
}
function yardBase(g: THREE.Group, idx: number, wetGround = false) {
  house(g, -2.9, -4.6, 4.4, '#f0e0c0', '#8e4a3a', 0.18);
  house(g, 3.4, -5.2, 4.2, '#d8e2ee', '#5c4a6e', -0.2);
  house(g, 0.4, -7.6, 5.0, '#e8d8b8', '#7a3b2e');
  bananaTree(g, -3.6, -2.6, 1.0); mangoTree(g, 3.7, -2.8, 1.05); coconutTree(g, 4.6, -4.2, 1.0, -0.18);
  pagarBambu(g, -2.85, -2.9, -2.85, 1.4); pagarBambu(g, 2.85, -2.9, 2.85, 1.4);
  ember3d(g, 2.05, -0.7, wetGround ? '#7fd4ff' : '#7fd4ff');
  for (let i = 0; i < 6; i++) ball(g, [-2.3 + i * 0.92, 0.32, -3.15 - (i % 2) * 0.25], 0.42, i % 2 ? '#3f7d4e' : '#4c9159', 0.78);
  for (let i = 0; i < 8; i++) ball(g, [-2.45 + (i % 4) * 0.28, 0.2, 0.95 - Math.floor(i / 4) * 0.3], 0.09, ['#ffd84a', '#e88bb0', '#ffffff'][i % 3], 0.85, true);
  if (wetGround) for (let i = 0; i < 5; i++) {
    const pud = new THREE.Mesh(new THREE.CircleGeometry(0.3 + (i % 3) * 0.1, 20),
      new THREE.MeshBasicMaterial({color: 0x9fd0ee, transparent: true, opacity: 0.55}));
    pud.rotation.x = -Math.PI / 2; pud.position.set(-1.9 + i * 0.95, 0.035, 0.35 - (i % 2) * 0.75); g.add(pud);
  }
  void idx;
}
function streetSet(g: THREE.Group, frame: number) {
  const aspal = new THREE.Mesh(new THREE.PlaneGeometry(11, 3.4),
    new THREE.MeshLambertMaterial({map: canvasTex('aspal', 512, 256, (c, w, h) => {
      c.fillStyle = '#3c3f4a'; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 500; i++) { c.fillStyle = i % 3 ? 'rgba(255,255,255,0.14)' : 'rgba(0,0,0,0.3)'; c.beginPath(); c.arc((i * 89) % w, (i * 137) % h, 2 + (i % 3), 0, 7); c.fill(); }
      c.fillStyle = '#ffd84a'; for (let i = 0; i < 6; i++) c.fillRect(16 + i * 88, h / 2 - 6, 48, 12);
    })}));
  aspal.rotation.x = -Math.PI / 2; aspal.position.set(0, 0.04, -0.55); g.add(aspal);
  box(g, [0, 0.09, -2.55], [11, 0.18, 0.85], '#b8a888'); // trotoar
  box(g, [0, 0.07, 1.85], [11, 0.14, 0.7], '#a89a80');
  house(g, -3.4, -4.9, 4.0, '#f0e0c0', '#8e4a3a', 0.14);
  house(g, 3.6, -5.1, 4.2, '#d8e2ee', '#5c4a6e', -0.16);
  house(g, 0.2, -7.8, 5.2, '#e8d8b8', '#7a3b2e');
  // warung kecil + awning (tanpa merek)
  box(g, [-3.15, 0.95, -3.15], [1.9, 1.9, 1.1], '#ffffff', [0, 0.12, 0], plankTex('#c9a86a', '#b08a50'));
  box(g, [-3.15, 2.05, -2.95], [2.25, 0.1, 1.5], '#2e8b6e', [0.32, 0.12, 0]);
  for (let i = 0; i < 5; i++) box(g, [-3.85 + i * 0.36, 1.32, -2.52], [0.28, 0.34, 0.24], ['#e4572e', '#ffd84a', '#7fb3d5', '#a8d8c8', '#e88bb0'][i], [0, 0.12, 0], undefined, false);
  // tiang listrik + kabel + lampu jalan
  for (const tx of [-2.6, 2.7]) {
    cyl(g, [tx, 2.1, -3.0], 0.07, 4.2, '#5c4a38');
    box(g, [tx, 3.95, -3.0], [1.15, 0.09, 0.09], '#5c4a38', [0, 0, 0], undefined, false);
    cyl(g, [tx + (tx < 0 ? 0.55 : -0.55), 3.55, -2.85], 0.035, 0.7, '#3a3a48', [0.7, 0, tx < 0 ? -0.7 : 0.7], 8);
    ball(g, [tx + (tx < 0 ? 0.78 : -0.78), 3.38, -2.62], 0.11, '#ffd98a', 1, true);
  }
  cable(g, [[-2.6, 4.05, -3.0], [0, 3.62, -3.1], [2.7, 4.05, -3.0]], '#1c1c26', 0.022);
  cable(g, [[-2.6, 3.82, -2.9], [0, 3.42, -3.0], [2.7, 3.82, -2.9]], '#1c1c26', 0.018);
  mangoTree(g, 3.35, -2.7, 0.95); bananaTree(g, -4.3, -2.5, 0.9);
  motorbike(g, 2.35, -1.75, -0.55, '#c0392b'); motorbike(g, -2.15, 0.55, 2.6, '#2e6fb7');
  signBoard(g, 1.32, -3.05, 1.28, boardTex('malang', [['MALANG', 150, '#1e3a6e']], '#fff6dd', '#1e3a6e'), -0.06, 1.95);
  void frame;
}
function cloudTower(g: THREE.Group, frame: number, cx: number, baseY: number, cz: number, s: number, dark = true) {
  const cols = dark ? ['#5c6a84', '#6e7f9e', '#8494ac', '#e8eef4'] : ['#93a8cc', '#aec0d4', '#cfe0ee', '#ffffff'];
  const puffs: [number, number, number, number][] = [
    [0, 0, 0, 1.25], [-0.95, 0.18, 0.1, 0.92], [0.95, 0.15, -0.05, 0.98], [-0.45, 0.75, 0, 1.05],
    [0.5, 0.8, 0.05, 1.0], [0, 1.45, 0, 1.12], [-0.7, 1.95, 0, 0.92], [0.68, 2.0, 0, 0.95],
    [0, 2.55, 0, 1.05], [-1.25, 2.85, 0, 0.95], [1.25, 2.85, 0, 0.95], [0, 3.0, 0, 1.3],
  ];
  puffs.forEach(([dx, dy, dz, r], i) => {
    const bob = Math.sin(frame * 0.035 + i * 1.4) * 0.045;
    ball(g, [cx + dx * s, baseY + (dy + bob) * s, cz + dz], r * s, cols[Math.min(3, Math.floor(dy / 1.05))], 0.78, true, 1.25, 0.85);
  });
  // landasan hujan tembus pandang di bawah awan
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(1.35 * s, 1.7 * s, baseY + 0.4, 20, 1, true),
    new THREE.MeshBasicMaterial({color: 0x9fd0ee, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide}));
  shaft.position.set(cx, (baseY + 0.4) / 2 - 0.15, cz); g.add(shaft);
  // petir kecil di sisi awan (jauh dari tokoh)
  if (dark && (frame % 90) < 26) {
    const bolt = plane(g, [cx + 1.55 * s, baseY + 0.55 * s, cz + 0.5], 0.42 * s, 1.05 * s,
      canvasTex('petir', 96, 240, (c) => {
        c.fillStyle = '#ffd84a'; c.strokeStyle = INK; c.lineWidth = 6;
        c.beginPath(); c.moveTo(58, 4); c.lineTo(22, 118); c.lineTo(48, 118); c.lineTo(30, 236);
        c.lineTo(84, 96); c.lineTo(54, 96); c.lineTo(80, 4); c.closePath(); c.fill(); c.stroke();
      }), [0, 0, 0.12], 0.95);
    void bolt;
  }
}
function windArrows(g: THREE.Group, frame: number, y: number, dir: 1 | -1, n = 4, col = '#ffffff') {
  for (let i = 0; i < n; i++) {
    const p = ((frame * 0.016 + i / n) % 1);
    const x = dir > 0 ? lerp(-2.9, 2.9, p) : lerp(2.9, -2.9, p);
    const yy = y + (i % 3) * 0.42 + Math.sin(frame * 0.11 + i * 2.1) * 0.07;
    const zz = -1.7 + (i % 2) * 0.85;
    const sway = Math.sin(frame * 0.09 + i * 2.4) * 0.09;
    cable(g, [[x - dir * 0.62, yy - 0.05, zz], [x - dir * 0.32, yy + 0.1 + sway, zz],
      [x, yy - 0.02 - sway, zz], [x + dir * 0.26, yy + 0.05, zz]], col, 0.013);
    const head = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.17, 10), mat(col, undefined, true));
    head.position.set(x + dir * 0.36, yy + 0.05, zz); head.rotation.z = dir > 0 ? -Math.PI / 2 - 0.18 : Math.PI / 2 + 0.18; g.add(head);
    ball(g, [x - dir * 0.75, yy - 0.16, zz + 0.12], 0.075, i % 2 ? '#5da868' : '#d9b45c', 0.5, true, 1.5, 0.7); // daun terbawa
  }
}
function fallingTree(g: THREE.Group, x: number, z: number, local: number, total: number) {
  // pohon tumbang MENJAUHI Sinta (ke kiri-belakang), pivot di pangkal,
  // tajuk berhenti di atas tanah, tak menembus tokoh/bangunan
  const p = smooth(clamp01((local - 14) / Math.max(30, total - 44)));
  const settle = p >= 1 ? Math.sin(Math.max(0, local - total + 30) * 0.3) * 0.012 : 0;
  const pivot = new THREE.Group(); pivot.position.set(x, 0.06, z);
  pivot.rotation.z = p * 1.12 + settle; pivot.rotation.x = -p * 0.14;
  cyl(pivot, [0, 1.15, 0], 0.15, 2.3, '#5c3d24', [0, 0, 0.05]);
  cyl(pivot, [0.35, 1.95, 0.1], 0.07, 1.05, '#6e4a2a', [0, 0, -0.75], 9);
  cyl(pivot, [-0.32, 2.05, -0.08], 0.06, 0.95, '#6e4a2a', [0.2, 0, 0.8], 9);
  ball(pivot, [0, 2.85, 0], 1.08, '#3f7d4e', 0.88);
  ball(pivot, [-0.72, 2.42, 0.18], 0.74, '#4c9159', 0.88);
  ball(pivot, [0.74, 2.5, -0.14], 0.8, '#356b42', 0.88);
  for (let i = 0; i < 8; i++) ball(pivot, [Math.cos(i * 2.4) * 0.9, 2.5 + (i % 3) * 0.36, Math.sin(i * 2.4) * 0.72 + 0.28], 0.085, '#f2a65a');
  g.add(pivot);
  // akar terangkat + tanah bongkar di pangkal
  const root = new THREE.Mesh(new THREE.CircleGeometry(0.55, 18), mat('#6e4a2a'));
  root.rotation.x = -Math.PI / 2 + p * 0.5; root.position.set(x + p * 0.32, 0.05 + p * 0.22, z); g.add(root);
  for (let i = 0; i < 6; i++) ball(g, [x + 0.3 + rnd(i * 7) * 0.7, 0.07, z - 0.4 + rnd(i * 11) * 0.8], 0.1 + (i % 3) * 0.035, '#7a5432', 0.6);
  shadowBlob(g, x - p * 1.5, z, 1.0, 1.6);
}
function thermometer(g: THREE.Group, x: number, y: number, z: number, frame: number) {
  const th = new THREE.Group(); th.position.set(x, y + Math.sin(frame * 0.06) * 0.05, z); th.rotation.z = 0.08;
  box(th, [0, 0, -0.05], [0.52, 1.9, 0.09], '#fffdf4');
  cyl(th, [0, 0.08, 0.04], 0.085, 1.5, '#cfeeff', [0, 0, 0], 12);
  cyl(th, [0, -0.52, 0.05], 0.062, 0.34, '#2e6fb7', [0, 0, 0], 12); // kolom biru rendah = dingin
  ball(th, [0, -0.78, 0.05], 0.17, '#2e6fb7');
  for (let i = 0; i < 6; i++) box(th, [0.17, -0.62 + i * 0.27, 0.03], [0.13, 0.028, 0.03], i === 2 ? '#c0392b' : '#5c6474', [0, 0, 0], undefined, false);
  plane(th, [0, 1.18, 0.03], 0.95, 0.42, boardTex('suhu0', [['< 0°C', 150, '#2e6fb7']], '#eaf7ff', '#2e6fb7'));
  g.add(th);
}
function liftY(mode: string, local: number, total: number) {
  if (mode === 'liftnaik') return lerp(0, 1.28, smooth(clamp01(local / Math.max(1, total - 6))));
  const q = clamp01(local / Math.max(1, total - 10));
  return lerp(1.28, 0.02, q * q * 0.72 + q * 0.28); // turun makin ngebut
}
function liftSet(g: THREE.Group, frame: number, local: number, total: number, mode: string, camPos: THREE.Vector3) {
  // menara lift kaca menuju freezer raksasa di awan; Sinta di dalam kabin
  const cx = -0.55, cz = -1.15;
  for (const dx of [-0.92, 0.92]) for (const dz of [-0.55, 0.55])
    cyl(g, [cx + dx, 2.15, cz + dz], 0.055, 4.3, '#5c6474', [0, 0, 0], 10);
  for (const yy of [0.25, 1.55, 2.85, 4.18]) {
    box(g, [cx, yy, cz - 0.55], [1.95, 0.09, 0.09], '#8a93a8', [0, 0, 0], undefined, false);
    box(g, [cx, yy, cz + 0.55], [1.95, 0.09, 0.09], '#8a93a8', [0, 0, 0], undefined, false);
  }
  box(g, [cx, 0.14, cz], [2.3, 0.28, 1.7], '#b8c4cc'); // landasan bawah
  // freezer raksasa di puncak menara (pintu terbuka ke lift)
  const fz = new THREE.Group(); fz.position.set(cx + 0.15, 4.3, cz - 0.35); fz.rotation.y = -0.1;
  box(fz, [0, 0, 0], [2.35, 1.4, 1.45], '#eef6fa');
  box(fz, [0, 0.05, 0.72], [2.14, 1.2, 0.1], '#bfe6ff'); // rongga dingin
  for (let i = 0; i < 7; i++) iceBox(fz, [-0.85 + (i % 4) * 0.55, -0.28 + Math.floor(i / 4) * 0.55, 0.8],
    [0.34, 0.3, 0.22], [0.2, i * 0.5, 0.15], i % 2 ? '#eaf7ff' : '#ffffff');
  const door = box(fz, [-1.55, 0.15, 0.95], [0.12, 1.45, 1.25], '#d8ecf7', [0, 0.85, 0]); void door;
  plane(fz, [0, 1.0, 0.55], 1.6, 0.48, boardTex('freezer', [['FREEZER', 140, '#2e6fb7']], '#eaf7ff', '#2e6fb7'));
  for (let i = 0; i < 9; i++) { // uap dingin keluar pintu
    const p = ((frame * 0.014 + i / 9) % 1);
    ball(fz, [(i % 2 ? 0.85 : -0.95) + rnd(i * 7) * 0.3, -0.8 - p * 0.3, 0.85 + p * 0.3], 0.11 + p * 0.09, '#ffffff', 0.7, true);
  }
  g.add(fz);
  cloudTower(g, frame, 2.45, 3.1, -3.4, 0.62, false);
  cloudTower(g, frame, -3.1, 2.7, -3.8, 0.55, false);
  // kabin lift + Sinta (y sama persis, kaki di lantai kabin)
  const ly = liftY(mode, local, total);
  const cab = new THREE.Group(); cab.position.set(cx, 0.28 + ly, cz);
  box(cab, [0, 0.06, 0], [1.62, 0.12, 1.18], '#e4572e');
  box(cab, [0, 2.18, 0], [1.62, 0.14, 1.18], '#c94a24');
  for (const dx of [-0.78, 0.78]) box(cab, [dx, 1.12, 0], [0.09, 2.05, 1.18], '#ffd84a');
  box(cab, [0, 1.12, -0.56], [1.62, 2.05, 0.07], '#ffe2ae');
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(1.48, 1.95),
    new THREE.MeshBasicMaterial({color: 0xbfe6ff, transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide}));
  glass.position.set(0, 1.12, 0.58); cab.add(glass);
  box(cab, [0, 1.12, 0.59], [0.06, 1.95, 0.04], '#8a93a8', [0, 0, 0], undefined, false);
  // tombol + lampu kabin
  ball(cab, [0.62, 1.35, 0.5], 0.055, mode === 'liftnaik' ? '#5da868' : '#c0392b', 1, true);
  ball(cab, [0, 2.02, 0.3], 0.09, '#ffd98a', 1, true);
  g.add(cab);
  // kabel lift dari kabin ke puncak (tak menembus freezer)
  cable(g, [[cx - 0.5, 0.28 + ly + 2.25, cz], [cx - 0.5, 4.35, cz]], '#3a3a48', 0.028);
  cable(g, [[cx + 0.5, 0.28 + ly + 2.25, cz], [cx + 0.5, 4.35, cz]], '#3a3a48', 0.028);
  // butiran air/es ikut di kabin: naik = biru, turun = es putih membesar
  for (let i = 0; i < 6; i++) {
    const bx = cx + (i % 2 ? 0.58 : -0.58), by = 0.28 + ly + 0.55 + Math.floor(i / 3) * 0.85 + Math.sin(frame * 0.12 + i * 2) * 0.05;
    if (mode === 'liftnaik') ball(g, [bx, by, cz + 0.38], 0.075, '#7fd4ff', 1.25, true);
    else iceBox(g, [bx, by, cz + 0.38], [0.18, 0.16, 0.16], [0.3, i, 0.2], '#eaf7ff');
  }
  if (mode === 'liftturun') { // garis kecepatan di sisi kabin
    for (let i = 0; i < 8; i++) {
      const p = ((frame * 0.05 + i / 8) % 1);
      cyl(g, [cx - 1.25 + (i % 2) * 2.5, 0.6 + ly + p * 2.4, cz + 0.3], 0.018, 0.55, '#ffffff', [0, 0, 0], 6);
    }
    plane(g, [cx + 1.55, 0.75 + ly, cz + 0.4], 0.85, 0.5,
      boardTex('ngebut', [['NGEBUT!', 140, '#c0392b']], '#fff6dd', '#c0392b'), [0, -0.15, -0.1]);
  }
  // Sinta di dalam kabin, kaki tepat di lantai kabin
  const h = 1.78 * 1.06;
  // aksi di kabin: naik = menunjuk freezer di atas; turun ngebut =
  // berpegangan dua sisi kabin, lutut menekuk, lalu merunduk saat mendarat.
  // Kaki tepat di lantai kabin (tanpa bounce).
  const lp = clamp01(local / Math.max(1, total));
  const liftPose: Pose = mode === 'liftnaik' ? (lp < 0.72 ? 'pointSky' : 'reach')
    : lp > 0.78 ? 'duck' : 'grip';
  const liftVar = mode === 'liftnaik' ? Math.min(2, Math.floor(lp * 3))
    : Math.floor(local / 9) % 2;
  const card = plane(g, [cx + 0.08, 0.28 + ly + 0.12 + h / 2, cz + 0.18],
    h * 0.625, h, charTex('sinta', liftPose, mode === 'liftnaik' ? 'open' : 'panic', undefined, liftVar));
  card.rotation.order = 'YXZ';
  card.rotation.y = Math.atan2(camPos.x - cx, camPos.z - cz);
  card.rotation.z = 0;
  // tanah jauh di bawah + rumah kecil (skala ketinggian terbaca)
  house(g, 2.9, -3.6, 3.4, '#f0e0c0', '#8e4a3a', -0.2);
  mangoTree(g, -3.3, -2.9, 0.95); bananaTree(g, 3.8, -2.4, 0.85);
  pagarBambu(g, -2.9, -2.6, -2.9, 1.2); pagarBambu(g, 2.9, -2.6, 2.9, 1.2);
  jemuran(g, 2.15, -1.55, -0.3, frame, 0.16);
}
function interiorSet(g: THREE.Group, frame: number, penutup = false) {
  // dinding belakang + lantai papan + jendela (es jatuh DI LUAR kaca)
  box(g, [0, 2.15, -3.1], [10.5, 4.3, 0.35], '#f2e2c4');
  box(g, [0, 3.62, -2.9], [10.5, 0.5, 0.12], '#d8b490', [0, 0, 0], undefined, false);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(11, 8),
    new THREE.MeshLambertMaterial({map: plankTex('#a87c50', '#8a6238')}));
  floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0.03, -0.6); g.add(floor);
  const rug = new THREE.Mesh(new THREE.CircleGeometry(1.45, 26), mat('#c94f7c'));
  rug.rotation.x = -Math.PI / 2; rug.position.set(-0.3, 0.055, -0.7); rug.scale.set(1.25, 0.72, 1); g.add(rug);
  // jendela besar kanan: kusen, kaca, pemandangan hujan es di luar
  const wx = penutup ? -0.85 : 1.35;
  box(g, [wx, 2.0, -2.9], [2.0, 2.3, 0.14], '#7fb3d5');
  box(g, [wx, 2.0, -2.82], [2.16, 0.14, 0.16], '#5c3d24', [0, 0, 0], undefined, false);
  box(g, [wx, 3.12, -2.82], [2.16, 0.14, 0.16], '#5c3d24', [0, 0, 0], undefined, false);
  box(g, [wx, 0.88, -2.82], [2.16, 0.14, 0.16], '#5c3d24', [0, 0, 0], undefined, false);
  box(g, [wx - 1.02, 2.0, -2.82], [0.14, 2.3, 0.16], '#5c3d24', [0, 0, 0], undefined, false);
  box(g, [wx + 1.02, 2.0, -2.82], [0.14, 2.3, 0.16], '#5c3d24', [0, 0, 0], undefined, false);
  box(g, [wx, 2.0, -2.8], [0.08, 2.3, 0.1], '#5c3d24', [0, 0, 0], undefined, false);
  box(g, [wx, 2.0, -2.8], [2.0, 0.08, 0.1], '#5c3d24', [0, 0, 0], undefined, false);
  // tirai
  for (const sx of [-1, 1]) box(g, [wx + sx * 1.22, 2.05, -2.72], [0.42, 2.5, 0.1], '#e88bb0', [0, 0, sx * 0.05], undefined, false);
  cyl(g, [wx, 3.32, -2.7], 0.035, 2.9, '#8a6a48', [0, 0, Math.PI / 2], 10);
  // es di luar jendela (z di belakang kaca, memantul di kusen bawah)
  hail(g, frame, 26, wx - 0.85, wx + 0.85, -2.86, -2.86, 0.98, 3.05, 0.05);
  ball(g, [wx - 0.55, 2.62, -2.88], 0.34, '#5c6a84', 0.7, true, 1.5, 0.5);
  ball(g, [wx + 0.5, 2.78, -2.88], 0.3, '#6e7f9e', 0.7, true, 1.5, 0.5);
  // sofa + bantal (Sinta duduk di atasnya)
  const sx2 = penutup ? 1.55 : -0.85;
  box(g, [sx2, 0.42, -1.55], [2.15, 0.55, 0.95], '#2e8b6e');
  box(g, [sx2, 0.95, -1.95], [2.15, 0.85, 0.32], '#277a60');
  for (const dx of [-1.12, 1.12]) box(g, [sx2 + dx, 0.68, -1.55], [0.34, 0.95, 0.95], '#277a60');
  box(g, [sx2 - 0.55, 0.82, -1.72], [0.52, 0.52, 0.18], '#ffd84a', [0, 0, 0.16], undefined, false);
  box(g, [sx2 + 0.58, 0.82, -1.72], [0.52, 0.52, 0.18], '#e88bb0', [0, 0, -0.14], undefined, false);
  // meja + cangkir mengepul + buku
  box(g, [sx2 + 0.85, 0.34, -0.45], [1.25, 0.09, 0.62], '#7a5432');
  for (const dx of [-0.52, 0.52]) box(g, [sx2 + 0.85 + dx, 0.16, -0.45], [0.09, 0.32, 0.5], '#5c3d24', [0, 0, 0], undefined, false);
  cyl(g, [sx2 + 0.55, 0.47, -0.45], 0.11, 0.16, '#e4572e', [0, 0, 0], 14, 0.09);
  for (let i = 0; i < 3; i++) {
    const p = ((frame * 0.02 + i / 3) % 1);
    ball(g, [sx2 + 0.55 + Math.sin(frame * 0.1 + i * 2) * 0.04, 0.62 + p * 0.4, -0.45], 0.045 + p * 0.04, '#ffffff', 1, true);
  }
  box(g, [sx2 + 1.15, 0.43, -0.45], [0.42, 0.07, 0.32], '#2e6fb7', [0, 0.3, 0], undefined, false);
  // lampu lantai + jam dinding + foto keluarga (tanpa merek)
  cyl(g, [2.55, 0.95, -2.2], 0.04, 1.9, '#5c4a38', [0, 0, 0], 10);
  cyl(g, [2.55, 2.05, -2.2], 0.34, 0.5, '#ffd98a', [0, 0, 0], 16, 0.24);
  ball(g, [2.55, 1.95, -2.05], 0.13, '#fff3c8', 1, true);
  const clock = cyl(g, [-2.35, 2.75, -2.88], 0.42, 0.08, '#fffdf4', [Math.PI / 2, 0, 0], 26); void clock;
  box(g, [-2.35, 2.75, -2.82], [0.05, 0.3, 0.03], '#241726', [0, 0, -frame * 0.004], undefined, false);
  box(g, [-2.35, 2.75, -2.81], [0.04, 0.22, 0.03], '#c0392b', [0, 0, 2.2], undefined, false);
  plane(g, [-2.3, 1.75, -2.9], 1.05, 0.72, boardTex('foto', [['♥ KELUARGA ♥', 92, '#c94f7c']], '#fff6dd', '#a86a3a'));
  // balok atap + busur bunyi kerikil di atas (es menimpa atap dari luar)
  for (let i = 0; i < 4; i++) box(g, [-3 + i * 2, 3.85, -2.2], [0.22, 0.24, 2.6], '#7a5432', [0.28, 0, 0], undefined, false);
  for (let i = 0; i < 3; i++) {
    const p = ((frame * 0.03 + i / 3) % 1);
    const arc = new THREE.Mesh(new THREE.TorusGeometry(0.22 + p * 0.5, 0.028, 8, 24, Math.PI * 0.9),
      new THREE.MeshBasicMaterial({color: 0xffd84a, transparent: true, opacity: 0.85 - p * 0.7}));
    arc.position.set(wx - 0.3 + i * 0.35, 3.35, -2.55); arc.rotation.z = Math.PI * 0.05; g.add(arc);
  }
  if (penutup) {
    signBoard(g, -1.12, -1.9, 1.02, boardTex('intip', [['INTIP?', 150, '#2e6fb7']], '#eaf7ff', '#2e6fb7'), 0.1, 1.15);
    signBoard(g, 1.08, -1.85, 1.08, boardTex('sembunyi', [['SEMBUNYI?', 118, '#c94f7c']], '#fff0f4', '#c94f7c'), -0.1, 1.62);
  }
}
function fgCorners(g: THREE.Group, seed = 0) {
  for (const sx of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.3 + (i % 3) * 0.07, 7), mat(i % 2 ? '#4c9159' : '#5da868'));
      tuft.position.set(sx * (0.85 + (i % 3) * 0.15), 0.14, 1.3 - Math.floor(i / 3) * 0.24);
      tuft.rotation.z = sx * (0.12 + (i % 3) * 0.09) + Math.sin(seed + i) * 0.04; g.add(tuft);
    }
    ball(g, [sx * 0.95, 0.28, 1.05], 0.07, sx < 0 ? '#ffd84a' : '#e88bb0', 0.85, true);
  }
}

function buildScene(idx: number, frame: number, camPos: THREE.Vector3) {
  const sc = SCENES[idx];
  const local = Math.max(0, frame - SCENE_STARTS[idx]);
  const total = (idx + 1 < SCENES.length ? SCENE_STARTS[idx + 1] : DURATION_FRAMES) - SCENE_STARTS[idx];
  const g = new THREE.Group();
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(new THREE.Color(sc.fog), 17, 44);
  plane(g, [0, 8, -15], 64, 28, skyTex(...sc.sky));
  const disc = new THREE.Mesh(new THREE.CircleGeometry(1.3, 36), new THREE.MeshBasicMaterial({color: '#ffdfae'}));
  disc.position.set(-5.4, 4.8, -13.4); g.add(disc);
  ball(g, [-7.5, 0.9, -12.5], 3.4, '#5d8a5e', 0.42, true, 1.6, 0.5);
  ball(g, [7.8, 1.1, -12.8], 3.8, '#4c7a54', 0.4, true, 1.6, 0.5);
  const mendung = ['hook', 'atap', 'jalan', 'jemuran', 'pohon', 'anginturun', 'cumulonimbus'].includes(sc.mode);
  for (const [cx2, cy2, cs] of [[3.8, 5.4, 1.25], [-1.5, 6.1, 0.95], [7.5, 4.6, 0.85], [-5.5, 5.1, 0.8], [0.8, 6.8, 0.75]] as const) {
    ball(g, [cx2, cy2, -13.8], 0.85 * cs, mendung ? '#6e7f9e' : '#ffffff', 0.52, true, 1.7, 0.6);
    ball(g, [cx2 + 0.9 * cs, cy2 + 0.22 * cs, -13.8], 0.62 * cs, mendung ? '#8494ac' : '#fff6ea', 0.55, true, 1.5, 0.6);
  }
  const gtex = groundTex();
  gtex.wrapS = gtex.wrapT = THREE.RepeatWrapping; gtex.repeat.set(3, 2);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(42, 27), new THREE.MeshLambertMaterial({map: gtex}));
  ground.rotation.x = -Math.PI / 2; ground.position.set(0, 0, -4); g.add(ground);
  const path = new THREE.Mesh(new THREE.PlaneGeometry(1.05, 7), new THREE.MeshBasicMaterial({map: pathTex()}));
  path.rotation.x = -Math.PI / 2; path.rotation.z = (idx % 2 ? 1 : -1) * 0.15;
  path.position.set((idx % 2 ? 1 : -1) * 0.85, 0.03, -2.2); g.add(path);

  const m = sc.mode;
  if (m === 'hook') {
    yardBase(g, idx, true);
    jemuran(g, 0.75, -1.85, -0.12, frame, 0.22, true);
    jemuran(g, -2.15, -2.7, 0.35, frame, 0.2, true);
    hail(g, frame, 64, -2.7, 2.7, -2.6, 0.9, 0.02, 5.4, 0.35);
    iceOnGround(g, 26, -2.5, 2.5, -2.2, 0.9);
    windArrows(g, frame, 2.6, 1, 3, '#eaf7ff');
    fgCorners(g, idx);
  } else if (m === 'atap') {
    // rumah besar di tengah, lereng genting menghadap kamera
    box(g, [0.55, 1.15, -2.6], [4.6, 2.3, 2.4], '#ffffff', [0, 0, 0], plankTex('#f0e0c0', '#e0cba2'));
    box(g, [0.55, 2.95, -3.35], [5.3, 0.18, 2.2], '#7a3b2e', [-0.62, 0, 0]);
    box(g, [0.55, 2.95, -1.85], [5.3, 0.18, 2.2], '#8e4a3a', [0.62, 0, 0]);
    roofTiles(g, 0.55, 2.98, -1.82, 5.1, 0.62);
    cyl(g, [0.55, 3.62, -2.6], 0.13, 5.3, '#6e3226', [0, 0, Math.PI / 2], 12);
    box(g, [-0.6, 0.92, -1.36], [0.78, 1.85, 0.09], '#5c3d24');
    for (const dx of [0.75, 1.95]) {
      box(g, [dx, 1.5, -1.36], [0.85, 0.95, 0.08], '#ffe2ae');
      box(g, [dx, 1.5, -1.3], [0.07, 0.95, 0.04], '#5c3d24', [0, 0, 0], undefined, false);
    }
    // es memantul DI ATAS lereng genting (surf mengikuti kemiringan kasar)
    hail(g, frame, 42, -1.7, 2.8, -1.55, -1.15, 2.62, 5.6, 0.3);
    hail(g, frame + 40, 30, -2.6, 2.6, -0.9, 0.9, 0.02, 5.2, 0.35);
    iceOnGround(g, 18, -2.4, 2.6, -1.1, 0.9);
    for (let i = 0; i < 3; i++) { // busur bunyi di atap
      const p = ((frame * 0.035 + i / 3) % 1);
      const arc = new THREE.Mesh(new THREE.TorusGeometry(0.2 + p * 0.55, 0.03, 8, 24, Math.PI * 0.9),
        new THREE.MeshBasicMaterial({color: 0xffd84a, transparent: true, opacity: 0.9 - p * 0.75}));
      arc.position.set(-0.9 + i * 1.15, 3.55, -1.5); g.add(arc);
    }
    plane(g, [0.92, 3.12, -1.15], 1.42, 0.54, boardTex('bunyi', [['BUNYI KERIKIL!', 108, '#c0392b']], '#fff6dd', '#c0392b'), [0, -0.08, 0.05]);
    mangoTree(g, -3.3, -2.4, 1.0); bananaTree(g, 3.6, -2.6, 0.95);
    pagarBambu(g, -2.85, -2.2, -2.85, 1.3); pagarBambu(g, 2.95, -2.2, 2.95, 1.3);
    jemuran(g, 2.25, -1.5, -0.4, frame, 0.26, true);
    fgCorners(g, 2);
  } else if (m === 'jalan') {
    streetSet(g, frame);
    hail(g, frame, 70, -2.9, 2.9, -2.5, 1.0, 0.06, 5.5, 0.4);
    iceOnGround(g, 34, -2.8, 2.8, -2.1, 0.9, 0.07);
    windArrows(g, frame, 2.9, 1, 3, '#eaf7ff');
    fgCorners(g, 3);
    ember3d(g, -1.55, 0.95, '#7fd4ff', 1.15); ember3d(g, 1.75, 1.05, '#bfe6ff', 0.95);
    iceOnGround(g, 14, -2.2, 2.2, 0.75, 1.35, 0.07);
  } else if (m === 'kokbisa') {
    yardBase(g, idx, true);
    jemuran(g, 1.35, -2.1, -0.2, frame, 0.18, true);
    hail(g, frame, 34, -2.6, 2.6, -2.8, 0.4, 0.02, 5.2, 0.3);
    iceOnGround(g, 24, -2.4, 2.4, -2.0, 0.9);
    plane(g, [0.85, 3.15 + Math.sin(frame * 0.1) * 0.08, -1.2], 0.72, 0.72,
      canvasTex('qmark2', 160, 160, (c) => { c.fillStyle = '#ffd84a'; c.strokeStyle = INK; c.lineWidth = 6; c.font = '800 128px "Baloo 2", sans-serif'; c.textAlign = 'center'; c.fillText('?', 80, 128); c.strokeText('?', 80, 128); }),
      [0, 0, Math.sin(frame * 0.12) * 0.18]);
    signBoard(g, 1.42, -2.85, 1.28, boardTex('tropis', [['KOTA TROPIS?!', 104, '#c0392b']], '#fff6dd', '#c0392b'), -0.08, 1.7);
    fgCorners(g, 4);
  } else if (m === 'jemuran') {
    yardBase(g, idx, true);
    jemuran(g, 0.65, -1.7, -0.1, frame, 0.34, true);
    jemuran(g, -2.3, -2.9, 0.4, frame, 0.3, true);
    hail(g, frame, 58, -2.7, 2.7, -2.6, 0.9, 0.02, 5.4, 0.45);
    // es memantul di atas baju jemuran (surf ~1.55, di depan garis jemuran)
    hail(g, frame + 25, 16, -0.5, 1.8, -1.45, -1.3, 1.52, 4.6, 0.3);
    iceOnGround(g, 28, -2.5, 2.5, -2.2, 0.9);
    plane(g, [1.5, 3.12, -2.2], 1.42, 0.55, boardTex('setengah', [['SETENGAH KERING', 96, '#2e6fb7']], '#eaf7ff', '#2e6fb7'), [0, -0.1, 0.04]);
    fgCorners(g, 5);
  } else if (m === 'pohon') {
    yardBase(g, idx, true);
    jemuran(g, 2.2, -2.3, -0.35, frame, 0.42, true);
    fallingTree(g, -1.55, -2.15, local, total);
    hail(g, frame, 46, -2.7, 2.7, -2.8, 0.9, 0.02, 5.4, 0.65);
    iceOnGround(g, 20, -2.4, 2.5, -2.0, 0.9);
    windArrows(g, frame, 2.5, -1, 5, '#ffffff');
    plane(g, [0.2, 4.15, -2.6], 1.7, 0.6, boardTex('anginkencang', [['ANGIN KENCANG!', 112, '#c0392b']], '#fff6dd', '#c0392b'), [0, 0, -0.04]);
    fgCorners(g, 6);
  } else if (m === 'berhenti') {
    yardBase(g, idx, true);
    jemuran(g, 0.85, -1.9, -0.12, frame, 0.1, true);
    iceOnGround(g, 30, -2.5, 2.5, -2.2, 0.9);
    for (let i = 0; i < 5; i++) plane(g, [-1.6 + i * 0.8, 3.1 + Math.sin(frame * 0.1 + i * 2) * 0.09, -1.6], 0.3, 0.3, sparkTex(), [0, 0, frame * 0.04 + i]);
    signBoard(g, 1.55, -2.7, 1.35, boardTex('menit10', [['±10 MENIT', 138, '#2e8b6e'], ['LALU BERHENTI', 92, '#241726']]), -0.08, 1.75);
    fgCorners(g, 7);
  } else if (m === 'aspal') {
    streetSet(g, frame);
    // bongkahan es BESAR utuh di aspal + genangan kecil (belum mencair)
    for (const [ix, iz, s] of [[0.35, -0.75, 0.42], [1.05, -1.25, 0.3], [-0.25, -1.5, 0.26], [0.8, -0.15, 0.24]] as const) {
      iceBox(g, [ix, 0.07 + s * 0.36, iz], [s, s * 0.74, s], [0.25, ix * 2, 0.2], '#eaf7ff');
      const pud = new THREE.Mesh(new THREE.CircleGeometry(s * 0.95, 20),
        new THREE.MeshBasicMaterial({color: 0x9fd0ee, transparent: true, opacity: 0.65}));
      pud.rotation.x = -Math.PI / 2; pud.position.set(ix, 0.065, iz); g.add(pud);
    }
    iceOnGround(g, 36, -2.7, 2.7, -2.0, 0.9, 0.07);
    plane(g, [0.45, 1.65, -1.9], 1.75, 0.62, boardTex('takmencair', [['KOK TAK MENCAIR?', 100, '#2e6fb7']], '#eaf7ff', '#2e6fb7'), [-0.35, -0.05, 0.03]);
    for (let i = 0; i < 4; i++) plane(g, [-0.9 + i * 0.65, 0.95 + Math.sin(frame * 0.12 + i * 1.8) * 0.07, -0.6], 0.26, 0.26, sparkTex(), [-0.6, 0, frame * 0.05 + i]);
    fgCorners(g, 8);
    ember3d(g, 1.6, 0.95, '#7fd4ff', 1.1);
    iceOnGround(g, 12, -2.0, 2.0, 0.8, 1.3, 0.07);
  } else if (m === 'cumulonimbus') {
    yardBase(g, idx, true);
    cloudTower(g, frame, 0.55, 2.95, -4.6, 0.95, true);
    hail(g, frame, 52, -1.6, 2.4, -3.2, 0.6, 0.02, 5.6, 0.4);
    iceOnGround(g, 20, -2.4, 2.5, -2.0, 0.9);
    signBoard(g, 0.35, -2.95, 1.95, boardTex('cumulonimbus', [['CUMULONIMBUS', 118, '#ffffff'], ['AWAN BADAI RAKSASA', 78, '#ffd84a']], '#3a4a6e', '#ffd84a'), 0, 1.45);
    jemuran(g, -2.35, -2.2, 0.4, frame, 0.3, true);
    fgCorners(g, 9);
  } else if (m === 'puncak') {
    // di dalam/puncak awan: lantai awan, kristal es melayang
    cloudTower(g, frame, 2.6, 1.9, -4.2, 0.8, false);
    cloudTower(g, frame, -3.0, 1.6, -4.4, 0.7, false);
    for (let i = 0; i < 9; i++)
      ball(g, [-2.7 + i * 0.68, 0.12 + Math.sin(frame * 0.05 + i * 1.6) * 0.05, -1.15 - (i % 3) * 0.5], 0.62, i % 2 ? '#e8f0f8' : '#ffffff', 0.5, true, 1.35, 0.9);
    thermometer(g, 0.98, 1.7, -1.35, frame);
    for (let i = 0; i < 16; i++) { // kristal es berkilau
      const p = ((frame * 0.012 + i / 16) % 1);
      plane(g, [-2.6 + rnd(i * 13) * 5.2, 0.7 + p * 3.4, -1.9 + rnd(i * 7) * 0.9], 0.2, 0.2, sparkTex(), [0, 0, frame * 0.06 + i * 1.7], 0.95 - p * 0.4);
    }
    for (let i = 0; i < 10; i++)
      iceBox(g, [-2.4 + rnd(i * 17) * 4.8, 1.0 + rnd(i * 19) * 2.6 + Math.sin(frame * 0.07 + i) * 0.08, -2.1],
        [0.17, 0.15, 0.15], [i, frame * 0.02 + i, 0.3], '#eaf7ff');
    plane(g, [-0.2, 3.95, -2.4], 1.9, 0.62, boardTex('puncakawan', [['PUNCAK AWAN', 126, '#2e6fb7']], '#eaf7ff', '#2e6fb7'), [0, 0, 0.03]);
  } else if (m === 'arusnaik') {
    cloudTower(g, frame, 0.85, 2.95, -4.8, 0.88, true);
    for (let i = 0; i < 8; i++)
      ball(g, [-2.8 + i * 0.8, 0.1, -1.5 - (i % 2) * 0.5], 0.6, '#e8f0f8', 0.48, true, 1.3, 0.9);
    // butiran naik spiral, membeku (biru->putih) dan membesar
    for (let i = 0; i < 15; i++) {
      const p = ((frame * 0.011 + i / 15) % 1);
      const ang = p * Math.PI * 4.2 + i * 0.7;
      const x = 0.75 + Math.cos(ang) * (0.85 - p * 0.35), y = 0.55 + p * 3.5, z = -1.7 + Math.sin(ang) * 0.42;
      const r = 0.07 + p * 0.15;
      if (p < 0.45) ball(g, [x, y, z], r, '#7fd4ff', 1.3, true);
      else iceBox(g, [x, y, z], [r * 1.9, r * 1.7, r * 1.7], [p * 3, i, 0.4], '#eaf7ff');
    }
    windArrows(g, frame, 1.15, 1, 2, '#bfe6ff');
    for (const [lx, ly, txt, col] of [[-1.3, 1.15, 'NAIK', '#2e6fb7'], [-1.28, 2.5, 'MEMBEKU', '#2e6fb7'], [1.6, 3.45, 'MEMBESAR', '#c0392b']] as const)
      plane(g, [lx, ly, -1.55], 1.15, 0.44, boardTex(`lbl-${txt}`, [[txt, 128, col]], '#fffdf4', col), [0, lx < 0 ? 0.14 : -0.14, 0.03]);
    // panah naik besar di tengah spiral
    cyl(g, [0.75, 1.7, -2.25], 0.055, 2.3, '#ffd84a', [0, 0, 0], 10);
    const ah = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.5, 12), mat('#ffd84a', undefined, true));
    ah.position.set(0.75, 3.08, -2.25); g.add(ah);
  } else if (m === 'anginturun') {
    yardBase(g, idx, true);
    cloudTower(g, frame, -0.7, 2.7, -4.7, 0.88, true);
    hail(g, frame, 66, -2.6, 2.2, -2.9, 0.7, 0.02, 5.8, -0.55);
    iceOnGround(g, 24, -2.5, 2.4, -2.1, 0.9);
    windArrows(g, frame, 3.1, -1, 4, '#ffffff');
    for (let i = 0; i < 6; i++) { // panah turun dari awan
      const p = ((frame * 0.03 + i / 6) % 1);
      const x = -1.9 + i * 0.62, y = lerp(4.3, 1.1, p);
      cyl(g, [x, y, -2.5], 0.035, 0.55, '#ffd84a', [0, 0, 0.22], 8);
      const hd2 = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.3, 10), mat('#ffd84a', undefined, true));
      hd2.position.set(x - 0.08, y - 0.4, -2.5); hd2.rotation.z = Math.PI + 0.22; g.add(hd2);
    }
    jemuran(g, 2.3, -2.4, -0.4, frame, 0.45, true);
    fgCorners(g, 12);
  } else if (m === 'liftnaik' || m === 'liftturun') {
    liftSet(g, frame, local, total, m, camPos);
    fgCorners(g, 13);
    ember3d(g, -1.7, 1.0, '#7fd4ff', 1.25); ember3d(g, 1.85, 1.1, '#bfe6ff', 1.05);
    iceOnGround(g, 18, -2.3, 2.3, 0.7, 1.4);
    for (let i = 0; i < 4; i++) {
      const pud = new THREE.Mesh(new THREE.CircleGeometry(0.34 + (i % 2) * 0.12, 20),
        new THREE.MeshBasicMaterial({color: 0x9fd0ee, transparent: true, opacity: 0.55}));
      pud.rotation.x = -Math.PI / 2; pud.position.set(-1.5 + i * 1.0, 0.04, 0.85 - (i % 2) * 0.35); g.add(pud);
    }
  } else if (m === 'jatuhcepat') {
    yardBase(g, idx, true);
    jemuran(g, -2.25, -2.5, 0.35, frame, 0.3, true);
    // es raksasa meluncur ke tanah di kiri Sinta, mendarat+memantul, tak menimpa tokoh
    const cyc = (local % 78) / 78;
    let ey: number, ex = -0.85;
    if (cyc < 0.72) { const q = cyc / 0.72; ey = lerp(4.9, 0.34, q * q * 0.6 + q * 0.4); ex = -0.85 + q * 0.18; }
    else { const q = (cyc - 0.72) / 0.28; ey = 0.34 + Math.sin(q * Math.PI) * 0.42; ex = -0.67 + q * 0.3; }
    iceBox(g, [ex, ey, -0.85], [0.62, 0.55, 0.55], [frame * 0.03, 0.6, 0.25], '#eaf7ff');
    ball(g, [ex - 0.14, ey + 0.16, -0.55], 0.13, '#ffffff', 0.8, true);
    for (let i = 0; i < 5; i++) cyl(g, [ex - 0.3 + i * 0.15, ey + 0.75 + (i % 2) * 0.3, -0.85], 0.02, 0.8, '#ffffff', [0, 0, 0.18], 6);
    if (cyc > 0.7 && cyc < 0.92) for (let i = 0; i < 8; i++) { // cipratan tanah/es saat mendarat
      const q = (cyc - 0.7) / 0.22, a = i * Math.PI / 4;
      ball(g, [ex + Math.cos(a) * q * 0.75, 0.14 + Math.sin(q * Math.PI) * 0.34, -0.85 + Math.sin(a) * q * 0.4], 0.06, i % 2 ? '#dff3ff' : '#a87c50', 1, true);
    }
    hail(g, frame, 40, -2.7, 2.7, -2.7, 0.8, 0.02, 5.4, 0.35);
    iceOnGround(g, 26, -2.5, 2.5, -2.1, 0.9);
    plane(g, [-1.55, 3.6, -2.1], 1.6, 0.58, boardTex('cepat', [['JATUHNYA CEPAT!', 108, '#c0392b']], '#fff6dd', '#c0392b'), [0, 0.1, 0.04]);
    fgCorners(g, 15);
  } else if (m === 'bukansalju') {
    yardBase(g, idx, true);
    fallingTree(g, 1.7, -2.6, total, total); // sudah tumbang penuh
    jemuran(g, -2.4, -2.4, 0.4, frame, 0.32, true);
    hail(g, frame, 26, -2.7, 2.7, -2.8, 0.6, 0.02, 5.2, 0.4);
    iceOnGround(g, 24, -2.5, 2.5, -2.1, 0.9);
    windArrows(g, frame, 3.0, -1, 4, '#ffffff');
    // kepingan salju dicoret X merah (bukan salju)
    plane(g, [-0.92, 2.82, -1.7], 0.92, 0.92,
      canvasTex('salju', 200, 200, (c) => {
        c.strokeStyle = '#7fb3d5'; c.lineWidth = 13; c.lineCap = 'round';
        for (let i = 0; i < 6; i++) {
          const a = i * Math.PI / 3;
          c.beginPath(); c.moveTo(100, 100); c.lineTo(100 + Math.cos(a) * 78, 100 + Math.sin(a) * 78); c.stroke();
          c.beginPath(); c.moveTo(100 + Math.cos(a) * 48, 100 + Math.sin(a) * 48);
          c.lineTo(100 + Math.cos(a + 0.6) * 72, 100 + Math.sin(a + 0.6) * 72); c.stroke();
        }
      }), [0, 0.12, frame * 0.01]);
    box(g, [-0.92, 2.82, -1.58], [1.18, 0.15, 0.06], '#e0332a', [0, 0.12, 0.72], undefined, false);
    box(g, [-0.92, 2.82, -1.56], [1.18, 0.15, 0.06], '#e0332a', [0, 0.12, -0.72], undefined, false);
    plane(g, [-0.88, 3.58, -1.8], 1.38, 0.52, boardTex('bukansalju', [['BUKAN SALJU!', 122, '#c0392b']], '#fff6dd', '#c0392b'), [0, 0.1, 0.03]);
    plane(g, [0.92, 1.08, -1.35], 1.58, 0.52, boardTex('garaangin', [['POHON = GARA-GARA ANGIN', 82, '#241726']], '#fffdf4', '#2e8b6e'), [0, -0.1, -0.03]);
    fgCorners(g, 16);
  } else if (m === 'dalam' || m === 'penutup') {
    interiorSet(g, frame, m === 'penutup');
  } else if (m === 'freezerlangit') {
    yardBase(g, idx, true);
    jemuran(g, 2.25, -2.3, -0.35, frame, 0.14, true);
    // freezer raksasa melayang di langit, pintu terbuka, es tumpah keluar
    const fz = new THREE.Group();
    fz.position.set(0.55, 3.85 + Math.sin(frame * 0.045) * 0.09, -3.1); fz.rotation.set(0.22, -0.14, -0.06);
    box(fz, [0, 0, 0], [2.7, 1.7, 1.6], '#eef6fa');
    box(fz, [0, 0.02, 0.76], [2.3, 1.32, 0.1], '#bfe6ff');
    for (let i = 0; i < 9; i++) iceBox(fz, [-0.9 + (i % 4) * 0.58, -0.32 + Math.floor(i / 4) * 0.58, 0.84],
      [0.36, 0.32, 0.24], [0.25, i * 0.55, 0.18], i % 2 ? '#eaf7ff' : '#ffffff');
    box(fz, [-1.72, 0.2, 0.85], [0.13, 1.6, 1.4], '#d8ecf7', [0, 0.9, 0]);
    plane(fz, [0, 1.22, 0.6], 1.85, 0.52, boardTex('freezer2', [['FREEZER LANGIT', 118, '#2e6fb7']], '#eaf7ff', '#2e6fb7'));
    for (let i = 0; i < 8; i++) {
      const p = ((frame * 0.016 + i / 8) % 1);
      ball(fz, [-0.8 + rnd(i * 9) * 1.6, -0.85 - p * 0.7, 0.9 + p * 0.4], 0.14 + p * 0.13, '#ffffff', 0.7, true);
    }
    g.add(fz);
    cloudTower(g, frame, -2.9, 2.9, -4.4, 0.6, false);
    cloudTower(g, frame, 3.3, 3.2, -4.6, 0.55, false);
    hail(g, frame, 48, -1.3, 2.2, -2.7, 0.7, 0.02, 3.3, 0.25);
    iceOnGround(g, 28, -2.5, 2.5, -2.1, 0.9);
    fgCorners(g, 18);
  }
  // aktor bean-head: mesin aksi per segmen cerita (tanpa bounce/joget).
  // Posisi berpindah nyata saat jalan/lari/mundur, bayangan mengikuti,
  // kaki varian langkah menapak, transisi antar aksi potong bersih.
  for (const a of sc.actors) {
    const h = 1.78 * (a.s ?? 1);
    let segStart = 0, fromX = a.x, fromZ = a.z, prev: Seg | null = null;
    let seg: Seg = a.segs[a.segs.length - 1];
    for (const sg of a.segs) {
      if (local < sg.until) { seg = sg; break; }
      segStart = sg.until; prev = sg;
      if (sg.to) { fromX = sg.to[0]; fromZ = sg.to[1]; }
    }
    const segLen = Math.max(1, seg.until - segStart);
    const p = clamp01((local - segStart) / segLen);
    const moving = !!seg.to && (Math.abs(seg.to[0] - fromX) > 0.01 || Math.abs(seg.to[1] - fromZ) > 0.01);
    // jalan/lari: kecepatan tetap agar langkah tak meluncur; aksi lain ease
    const pe = seg.cycle && moving ? p : smooth(p);
    const x = seg.to ? lerp(fromX, seg.to[0], pe) : fromX;
    const z = seg.to ? lerp(fromZ, seg.to[1], pe) : fromZ;
    const vars = seg.vars ?? [0];
    const variant = seg.progVars
      ? vars[Math.min(vars.length - 1, Math.floor(p * vars.length))]
      : seg.cycle ? vars[Math.floor((local - segStart) / seg.cycle) % vars.length] : vars[0];
    const hopY = seg.hop ? Math.sin(p * Math.PI) * seg.hop : 0;
    // bob langkah sangat kecil, terikat fase kaki (bukan joget)
    const stepBob = (seg.pose === 'walk' || seg.pose === 'run' || seg.pose === 'carryWalk' || seg.pose === 'coverWalk')
      ? Math.abs(Math.sin((local - segStart) / (seg.cycle ?? 5) * Math.PI)) * 0.018 : 0;
    const baseY = seg.y ?? a.y ?? 0;
    if (baseY === 0) shadowBlob(g, x, z, 0.42 * (a.s ?? 1) * (1 - hopY * 1.2));
    const flip = seg.flip ?? (moving && seg.to![0] < fromX - 0.05 &&
      (seg.pose === 'walk' || seg.pose === 'run' || seg.pose === 'coverWalk' || seg.pose === 'carryWalk'));
    const drawCard = (pose: Pose, expr: Expr, prop: string | undefined, varnt: number, opacity: number) => {
      const card = plane(g, [x, baseY + h / 2 + hopY + stepBob, z], h * 0.625, h,
        charTex(a.char, pose, expr, prop, varnt), [0, 0, 0], opacity);
      card.rotation.order = 'YXZ';
      card.rotation.y = Math.atan2(camPos.x - x, camPos.z - z);
      // napas mikro hanya untuk diam/duduk menunggu; aksi lain tegak
      card.rotation.z = (pose === 'stand' || pose === 'sitWait')
        ? Math.sin(local * 0.04) * 0.008 : 0;
      if (flip) card.scale.x = -1;
      return card;
    };
    void prev;
    drawCard(seg.pose, seg.expr ?? a.expr, seg.prop, variant, 1);
  }
  for (let i = 0; i < 4; i++) {
    const sx = -1.05 + ((i * 61 + idx * 37) % 21) / 10, sz = 0.55 - (i % 2) * 0.4;
    ball(g, [sx, 0.025, sz], 0.09 + (i % 3) * 0.025, i % 2 ? '#b8a88e' : '#9a8a7a', 0.32, false, 1.25, 0.9);
  }
  for (let i = 0; i < 3; i++) { // god rays emas
    const ray = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 9),
      new THREE.MeshBasicMaterial({color: 0xffd9a8, transparent: true, opacity: 0.08 - i * 0.02, depthWrite: false, side: THREE.DoubleSide}));
    ray.position.set(-2.9 + i * 1.8, 3.4, -4.2 + i * 0.8);
    ray.rotation.z = 0.62; g.add(ray);
  }
  scene.add(g);
  scene.add(new THREE.AmbientLight(0xffe6c4, 1.28));
  const sun = new THREE.DirectionalLight(0xffc98a, 1.65);
  sun.position.set(-6, 9, 7); scene.add(sun);
  const fill = new THREE.DirectionalLight(0xcfe0ff, 0.45);
  fill.position.set(7, 4, 8); scene.add(fill);
  return scene;
}

function sceneAt(frame: number) {
  let idx = 0;
  for (let i = 0; i < SCENES.length; i++) if (frame >= SCENE_STARTS[i]) idx = i;
  const start = SCENE_STARTS[idx];
  const end = idx + 1 < SCENES.length ? SCENE_STARTS[idx + 1] : DURATION_FRAMES;
  return {idx, t: clamp01((frame - start) / Math.max(1, end - start)), local: frame - start};
}
function renderInto(renderer: THREE.WebGLRenderer, frame: number) {
  const {idx, t, local} = sceneAt(frame);
  const sc = SCENES[idx];
  // CUTAWAY dalam tahanan: shot berganti tiap ~2,4 dtk (cut bersih),
  // kamera lebar-dekat selalu bergerak (creep push + drift).
  const shotLen = 72;
  const loc = Math.max(0, local);
  const shot = Math.floor(loc / shotLen) % 4;
  const st = clamp01((loc % shotLen) / shotLen);
  const e = smooth(Math.min(1, st * 1.25));
  const off: [number, number, number, number, number][] = [
    [0, 0, 0, 0, 0],                    // framing utama
    [0.14, 0.58, -0.1, 0.02, -0.14],    // top-down / dari atas
    [-0.3, -0.08, -0.4, -0.16, -0.02],  // close-up rendah
    [0.42, 0.05, -0.2, 0.22, 0.0],      // side-tracking kanan
  ];
  const o = off[shot];
  const drift = (e - 0.5) * (shot === 3 ? -0.36 : 0.15);
  const camPos = new THREE.Vector3(
    lerp(sc.camA[0], sc.camB[0], t) + o[0] + drift,
    lerp(sc.camA[1], sc.camB[1], t) + o[1] - 0.2,
    lerp(sc.camA[2], sc.camB[2], t) + o[2] - 0.16 - e * 0.1);
  const look = new THREE.Vector3(
    lerp(sc.lookA[0], sc.lookB[0], t) + o[3] + drift * 0.55,
    lerp(sc.lookA[1], sc.lookB[1], t) + o[4] + 0.04,
    lerp(sc.lookA[2], sc.lookB[2], t));
  const cam = new THREE.PerspectiveCamera(sc.fov, 1080 / 1920, 0.1, 80);
  cam.position.copy(camPos); cam.lookAt(look); cam.rotateZ(sc.roll);
  renderer.render(buildScene(idx, frame, camPos), cam);
}

// ---------- captions (1-3 kata, kata terucap kuning, ~69%) ----------
type Group = {words: Word[]; s: number; e: number};
const GROUPS: Group[] = (() => {
  const out: Group[] = []; let cur: Word[] = [];
  const flush = () => { if (cur.length) { out.push({words: cur, s: cur[0].s, e: cur[cur.length - 1].e}); cur = []; } };
  for (const w of WORDS) {
    const chars = cur.reduce((n, x) => n + x.w.length + 1, 0) + w.w.length;
    if (cur.length >= 3 || chars > 15) flush();
    cur.push(w);
    if (/[.,?:]$/.test(w.w)) flush();
  }
  flush(); return out;
})();
const Captions: React.FC<{frame: number}> = ({frame}) => {
  const t = frame / FPS;
  const grp = GROUPS.find((gr) => t >= gr.s - 0.03 && t <= gr.e + 0.12);
  if (!grp) return null;
  const text = grp.words.map((w) => w.w.replace(/[.,:;]$/, ''));
  const chars = text.join(' ').length;
  const fontSize = Math.max(56, Math.min(92, Math.floor(920 / (chars * 0.6))));
  return (
    <div style={{position: 'absolute', top: '69%', left: 0, right: 0, display: 'flex', justifyContent: 'center', gap: 46, padding: '0 44px', flexWrap: 'nowrap', whiteSpace: 'nowrap'}}>
      {grp.words.map((w, i) => {
        const active = t >= w.s - 0.03 && t <= w.e + 0.05;
        return (
          <span key={i} style={{
            fontFamily: '"Baloo 2", sans-serif', fontWeight: 800, fontSize, lineHeight: 1.05,
            color: active ? '#ffd84a' : '#ffffff', textTransform: 'uppercase', letterSpacing: 2,
            transform: active ? 'translateY(-6px)' : 'translateY(0)',
            WebkitTextStroke: `8px ${INK}`, paintOrder: 'stroke fill',
            textShadow: `0 8px 0 ${INK}, 0 12px 26px rgba(0,0,0,0.45)`,
          }}>{text[i]}</span>
        );
      })}
    </div>
  );
};
const HookTitle: React.FC<{frame: number; cover?: boolean}> = ({frame, cover}) => {
  const show = cover || frame < 150;
  if (!show) return null;
  const fade = cover ? 1 : frame > 128 ? 1 - (frame - 128) / 22 : 1;
  const pop = cover ? 1 : 0.82 + 0.18 * smooth(frame / 9);
  return (
    <div style={{position: 'absolute', top: 0, left: 0, right: 0, paddingTop: cover ? 104 : 76, opacity: fade,
      background: 'linear-gradient(rgba(20,10,24,0.55), rgba(20,10,24,0))', textAlign: 'center'}}>
      <div style={{transform: `rotate(-3deg) scale(${pop})`, fontFamily: '"Baloo 2", sans-serif', fontWeight: 800, lineHeight: 0.98}}>
        <div style={{fontSize: cover ? 188 : 164, color: '#ffffff', WebkitTextStroke: `14px ${INK}`, paintOrder: 'stroke fill', textShadow: `0 12px 0 ${INK}`}}>ES DARI</div>
        <div style={{fontSize: cover ? 188 : 164, color: '#ffd84a', WebkitTextStroke: `14px ${INK}`, paintOrder: 'stroke fill', textShadow: `0 12px 0 ${INK}`}}>LANGIT?!</div>
      </div>
    </div>
  );
};
const BigStat: React.FC<{frame: number}> = ({frame}) => {
  const s7 = SCENE_STARTS[6], s8 = SCENE_STARTS[7];
  if (frame < s7 + 10 || frame > s8 - 6) return null;
  const pop = 0.7 + 0.3 * smooth((frame - s7 - 10) / 10);
  return (
    <div style={{position: 'absolute', top: 88, left: 0, right: 0, textAlign: 'center',
      background: 'linear-gradient(rgba(20,10,24,0.45), rgba(20,10,24,0))', paddingBottom: 56}}>
      <div style={{transform: `rotate(-2deg) scale(${pop})`, fontFamily: '"Baloo 2", sans-serif', fontWeight: 800, lineHeight: 0.95}}>
        <div style={{fontSize: 205, color: '#ffd84a', WebkitTextStroke: `15px ${INK}`, paintOrder: 'stroke fill', textShadow: `0 12px 0 ${INK}`}}>10 MENIT</div>
      </div>
    </div>
  );
};

export const HujanEs: React.FC<{captions?: boolean; cover?: boolean}> = ({captions = true, cover = false}) => {
  const frame = useCurrentFrame();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const [handle] = React.useState(() => delayRender('hujan-frame'));
  useLayoutEffect(() => {
    const cv = canvasRef.current;
    if (cv) {
      if (!rendererRef.current) {
        const r = new THREE.WebGLRenderer({canvas: cv, antialias: true, preserveDrawingBuffer: true});
        r.setSize(1080, 1920, false); r.setPixelRatio(1);
        rendererRef.current = r;
      }
      renderInto(rendererRef.current, frame);
    }
    continueRender(handle);
  }, [frame, handle]);
  return (
    <AbsoluteFill style={{background: '#1c1420'}}>
      <canvas ref={canvasRef} width={1080} height={1920} style={{position: 'absolute', inset: 0, width: '100%', height: '100%'}} />
      <div style={{position: 'absolute', inset: 0, pointerEvents: 'none',
        background: 'radial-gradient(ellipse at 50% 42%, rgba(255,190,120,0.10) 0%, rgba(0,0,0,0) 55%, rgba(30,14,24,0.34) 100%)'}} />
      <HookTitle frame={frame} cover={cover} />
      {!cover && <BigStat frame={frame} />}
      {captions && !cover && <Captions frame={frame} />}
    </AbsoluteFill>
  );
};
