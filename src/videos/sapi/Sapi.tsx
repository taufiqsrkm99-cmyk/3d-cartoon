import React, {useLayoutEffect, useRef} from 'react';
import {AbsoluteFill, continueRender, delayRender, useCurrentFrame} from 'remotion';
import * as THREE from 'three';
import '@fontsource/baloo-2/800.css';
import wordsJson from './words.json';

// Sapi Zebra — Ngubekin id, cartoon-3d-short-indo ORIGINAL (bean-head cards
// + sapi 3D primitif three.js di world peternakan kampung rapat).
// words.json dari SRT VO bubub sapi_belang.mp3 (68,36 dtk), timing asli
// tidak diubah; watermark TurboScribe dibuang; ejaan caption dibetulkan:
// sati->sapi, musir->mengusir, Manches->MANCEZ, IG Nobel->Ig Nobel.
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
type Expr = 'smile' | 'open' | 'laugh' | 'panic' | 'stern' | 'sad' | 'sleepy' | 'annoyed' | 'proud';
type Pose = 'stand' | 'wave' | 'handsup' | 'hold' | 'paint' | 'laugh' | 'point' | 'think' | 'shrug' | 'thumbs' | 'sit'
  // pose AKSI CERITA (2026-12-14, arahan bubub: bukan joget/bounce) — tangan,
  // kaki, nunduk kepala semua beda per aksi, terbaca di still:
  | 'walkA' | 'walkB' | 'walkWaveA' | 'walkWaveB' | 'walkSwatA' | 'walkSwatB'
  | 'sadWalkA' | 'sadWalkB' | 'bow' | 'inspect' | 'reach' | 'cover' | 'swat' | 'swatLow'
  | 'count' | 'note' | 'install' | 'laughPoint' | 'celebrate' | 'present' | 'presentL'
  | 'sadBow' | 'waveAsk' | 'waveAskB' | 'inspectDeep' | 'inspectPat' | 'presentDown';
type CharSpec = {skin: string; body: string; accent: string; hair: string; kind: 'hair' | 'hijab' | 'peci'; pattern?: 'dots' | 'stripe' | 'sarung' | 'lab' | 'almamater'};
const CHARS: Record<string, CharSpec> = {
  darmo:    {skin: '#d99e6a', body: '#0e7c86', accent: '#7a3b12', hair: '#17120e', kind: 'peci', pattern: 'sarung'},
  tetangga: {skin: '#f2c79b', body: '#e4572e', accent: '#ffffff', hair: '#1c1410', kind: 'hair', pattern: 'stripe'},
  ibu:      {skin: '#f2c79b', body: '#c94f7c', accent: '#ffd84a', hair: '#e88bb0', kind: 'hijab', pattern: 'dots'},
  bapak:    {skin: '#e8b98a', body: '#3a5a8c', accent: '#ffffff', hair: '#17120e', kind: 'peci', pattern: 'stripe'},
  peneliti: {skin: '#f7d3ac', body: '#f4f6f8', accent: '#0e7c86', hair: '#241610', kind: 'hair', pattern: 'lab'},
  peneliti2:{skin: '#f2c79b', body: '#eef2f5', accent: '#c0392b', hair: '#5c6e9e', kind: 'hijab', pattern: 'lab'},
  mahasiswa:{skin: '#e8b98a', body: '#1e3a6e', accent: '#ffd84a', hair: '#1c1410', kind: 'hair', pattern: 'almamater'},
  mahasiswi:{skin: '#f7d3ac', body: '#1e3a6e', accent: '#ffd84a', hair: '#7fb3d5', kind: 'hijab', pattern: 'almamater'},
  anak:     {skin: '#f7d3ac', body: '#ffd84a', accent: '#2e6fb7', hair: '#1c1410', kind: 'hair', pattern: 'stripe'},
};
const POSE_ARMS: Record<Pose, [number, number, number, number]> = {
  // [leftHandX, leftHandY, rightHandX, rightHandY] in 512x820 card space
  stand: [128, 570, 384, 570], wave: [130, 560, 424, 232], handsup: [106, 222, 406, 222],
  hold: [196, 500, 316, 500], paint: [150, 580, 408, 438], laugh: [168, 548, 344, 548],
  point: [140, 565, 432, 360], think: [140, 565, 330, 372], shrug: [92, 392, 420, 392],
  thumbs: [140, 565, 408, 330], sit: [150, 545, 362, 545],
  walkA: [108, 552, 382, 498], walkB: [152, 498, 412, 562], // ayun tangan lawan kaki
  walkWaveA: [108, 552, 398, 190], walkWaveB: [152, 498, 456, 272], // tangan lambai BEROSILASI in-out tiap langkah
  walkSwatA: [120, 566, 434, 238], walkSwatB: [152, 500, 434, 238],
  sadWalkA: [142, 618, 368, 618], sadWalkB: [150, 612, 360, 624], // tangan lunglai
  bow: [172, 612, 348, 612], inspect: [150, 560, 428, 470], // condong, tangan kanan mencapai flank
  inspectDeep: [168, 600, 442, 400], inspectPat: [168, 600, 426, 352], // jongkok: tangan di lutut + telapak di flank / terangkat menepuk
  presentDown: [96, 548, 416, 548], // dua telapak turun: "turun sekitar setengah" 
  reach: [132, 566, 424, 178], cover: [148, 306, 364, 306], // angkat tangan / kaget tutup wajah
  swat: [118, 566, 436, 232], swatLow: [128, 540, 352, 330], // menepis lalat atas / melintang wajah
  count: [146, 580, 434, 332], note: [238, 474, 332, 522], // menunjuk menghitung / mencatat di clipboard
  install: [92, 344, 214, 298], // dua tangan mendorong mantel ke kiri (ke sapi)
  laughPoint: [192, 562, 436, 348], celebrate: [106, 208, 410, 186],
  present: [118, 502, 432, 428], presentL: [82, 424, 382, 562],
  sadBow: [148, 622, 364, 622], waveAsk: [104, 462, 398, 190], waveAskB: [104, 462, 456, 272],
};
// kaki per pose: [kakiKiriX, kakiKiriY, kakiKananX, kakiKananY]; jalan = satu
// kaki menapak jauh, satu terangkat menekuk; nunduk/sedih = kaki rapat.
const POSE_LEGS: Partial<Record<Pose, [number, number, number, number]>> = {
  walkA: [128, 784, 378, 716], walkB: [162, 716, 392, 784],
  walkWaveA: [128, 784, 378, 716], walkWaveB: [162, 716, 392, 784],
  walkSwatA: [128, 784, 378, 716], walkSwatB: [162, 716, 392, 784],
  sadWalkA: [168, 784, 336, 738], sadWalkB: [188, 738, 352, 784], // langkah pelan pendek
  bow: [204, 784, 312, 784], inspect: [196, 784, 330, 784],
  inspectDeep: [150, 784, 368, 784], inspectPat: [150, 784, 368, 784], // kaki lebar jongkok
  presentDown: [188, 784, 336, 784], waveAsk: [176, 784, 344, 784], waveAskB: [196, 784, 328, 784],
  cover: [182, 784, 334, 784], swat: [176, 784, 342, 784], swatLow: [186, 784, 332, 784],
  count: [188, 784, 340, 784], install: [172, 784, 348, 784], // kuda-kuda mendorong
  celebrate: [168, 784, 348, 784], sadBow: [212, 784, 304, 784],
  laughPoint: [190, 784, 336, 784], present: [192, 784, 334, 784], presentL: [192, 784, 334, 784],
};
// badan atas miring + kepala nunduk per pose (rad, px) — bukan cuma geser kartu
const POSE_UPPER: Partial<Record<Pose, [number, number]>> = {
  bow: [0.13, 26], inspect: [0.16, 38], inspectDeep: [0.24, 64], inspectPat: [0.21, 56],
  presentDown: [0.08, 20], waveAskB: [-0.09, 2],
  sadBow: [0.09, 24], sadWalkA: [0.08, 20], sadWalkB: [0.08, 20],
  count: [0.05, 12], note: [0.06, 18], install: [-0.09, 8], laughPoint: [0.07, 6],
  swat: [-0.1, 0], swatLow: [-0.07, 8], cover: [-0.05, 4], reach: [-0.04, -4],
  celebrate: [-0.03, -6], waveAsk: [-0.05, 2], walkA: [0.05, 4], walkB: [-0.05, 4],
  walkWaveA: [0.04, 2], walkWaveB: [-0.04, 2], walkSwatA: [-0.06, 4], walkSwatB: [-0.1, 2],
};
function charTex(name: string, pose: Pose, expr: Expr, prop?: string) {
  return canvasTex(`char-${name}-${pose}-${expr}-${prop ?? ''}`, 512, 820, (c) => {
    const s = CHARS[name];
    c.lineJoin = 'round'; c.lineCap = 'round';
    const [lx, ly, rx, ry] = POSE_ARMS[pose];
    const [flx, fly, frx, fry] = POSE_LEGS[pose] ?? [196, 784, 316, 784];
    // kaki dua ruas (lutut menekuk): langkah jalan terbaca, kaki tumpu menapak
    const leg = (hx: number, fx: number, fy: number, bend: number) => {
      const kx = (hx + fx) / 2 + bend, ky = (600 + fy) / 2 + 12;
      c.strokeStyle = INK; c.lineWidth = 26;
      c.beginPath(); c.moveTo(hx, 600); c.quadraticCurveTo(kx, ky, fx, fy - 12); c.stroke();
      c.strokeStyle = '#33304a'; c.lineWidth = 15;
      c.beginPath(); c.moveTo(hx, 600); c.quadraticCurveTo(kx, ky, fx, fy - 12); c.stroke();
      c.fillStyle = '#5c3d24';
      c.beginPath(); c.ellipse(fx + (fx < 256 ? -10 : 12), fy, 42, 15, 0, 0, 7); c.fill();
    };
    leg(216, flx, fly, flx < 200 ? -16 : 10);
    leg(296, frx, fry, frx > 330 ? 18 : -8);
    // badan atas + kepala + tangan + prop miring/nunduk sebagai satu kesatuan
    const [lean, headDy] = POSE_UPPER[pose] ?? [0, 0];
    c.save(); c.translate(256, 626); c.rotate(lean); c.translate(-256, -626);
    // arms (sleeve + ink), drawn before body so shoulders tuck in
    for (const [hx, hy, sx] of [[lx, ly, 176], [rx, ry, 336]] as const) {
      const mx = (sx + hx) / 2 + (hx < 256 ? -26 : 26), my = (380 + hy) / 2 + 30;
      c.strokeStyle = INK; c.lineWidth = 34;
      c.beginPath(); c.moveTo(sx, 380); c.quadraticCurveTo(mx, my, hx, hy); c.stroke();
      c.strokeStyle = s.body; c.lineWidth = 22;
      c.beginPath(); c.moveTo(sx, 380); c.quadraticCurveTo(mx, my, hx, hy); c.stroke();
      c.fillStyle = s.skin; c.strokeStyle = INK; c.lineWidth = 7;
      c.beginPath(); c.arc(hx, hy, 21, 0, 7); c.fill(); c.stroke();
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
    c.save(); c.translate(0, headDy); // kepala nunduk/mendongak per aksi
    // head (bean)
    if (s.kind === 'hijab') {
      c.fillStyle = s.hair; c.strokeStyle = INK; c.lineWidth = 11;
      c.beginPath(); c.ellipse(256, 216, 140, 164, 0, 0, 7); c.fill(); c.stroke();
      c.beginPath(); c.moveTo(130, 300); c.quadraticCurveTo(256, 420, 382, 300); c.lineTo(382, 400); c.quadraticCurveTo(256, 486, 130, 400); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = s.skin; c.beginPath(); c.ellipse(256, 206, 96, 108, 0, 0, 7); c.fill(); c.stroke();
    } else {
      c.fillStyle = s.skin; c.beginPath(); c.ellipse(256, 196, 116, 130, 0, 0, 7); c.fill(); c.strokeStyle = INK; c.lineWidth = 11; c.stroke();
      if (s.kind === 'hair') {
        c.fillStyle = s.hair; c.beginPath();
        c.moveTo(142, 196); c.quadraticCurveTo(138, 66, 256, 62);
        for (let i = 0; i < 5; i++) c.lineTo(196 + i * 34, 44 + (i % 2) * 26);
        c.quadraticCurveTo(376, 80, 370, 196); c.quadraticCurveTo(320, 128, 256, 132); c.quadraticCurveTo(190, 128, 142, 196);
        c.closePath(); c.fill(); c.stroke();
      }
      if (s.kind === 'peci') {
        c.fillStyle = '#17120e'; c.strokeStyle = INK; c.lineWidth = 9;
        c.beginPath(); c.moveTo(162, 140); c.lineTo(178, 52); c.quadraticCurveTo(256, 30, 334, 52); c.lineTo(350, 140);
        c.quadraticCurveTo(256, 112, 162, 140); c.closePath(); c.fill(); c.stroke();
      }
    }
    // face
    const eyeY = 212, ex = 44;
    c.strokeStyle = INK; c.fillStyle = INK; c.lineWidth = 9;
    const brow = (dx: number, tilt: number) => { c.beginPath(); c.moveTo(256 + dx - 30, eyeY - 52 + tilt); c.quadraticCurveTo(256 + dx, eyeY - 66 - tilt, 256 + dx + 30, eyeY - 52 - tilt); c.stroke(); };
    if (expr === 'panic') { brow(-ex, -8); brow(ex, -8); }
    else if (expr === 'stern' || expr === 'annoyed') { brow(-ex, 14); brow(ex, 14); }
    else if (expr === 'sad') { brow(-ex, -12); brow(ex, -12); }
    else { brow(-ex, 0); brow(ex, 0); }
    if (expr === 'sleepy' || expr === 'laugh') { // mata merem senang
      c.lineWidth = 9;
      c.beginPath(); c.moveTo(256 - ex - 24, eyeY + 4); c.quadraticCurveTo(256 - ex, eyeY - 16, 256 - ex + 24, eyeY + 4);
      c.moveTo(256 + ex - 24, eyeY + 4); c.quadraticCurveTo(256 + ex, eyeY - 16, 256 + ex + 24, eyeY + 4); c.stroke();
    } else {
      const r = expr === 'panic' ? 15 : 12;
      c.beginPath(); c.arc(256 - ex, eyeY, r, 0, 7); c.arc(256 + ex, eyeY, r, 0, 7); c.fill();
    }
    c.lineWidth = 10;
    if (expr === 'smile' || expr === 'proud') { c.beginPath(); c.arc(256, 260, 44, 0.2, Math.PI - 0.2); c.stroke(); }
    else if (expr === 'laugh') { c.beginPath(); c.ellipse(256, 288, 40, 34, 0, 0, Math.PI); c.fillStyle = '#7a2e22'; c.fill(); c.stroke(); c.fillStyle = '#ffffff'; c.fillRect(222, 262, 68, 14); }
    else if (expr === 'open') { c.beginPath(); c.ellipse(256, 282, 34, 42, 0, 0, 7); c.fillStyle = '#7a2e22'; c.fill(); c.stroke(); }
    else if (expr === 'panic') { c.beginPath(); c.ellipse(256, 284, 22, 30, 0, 0, 7); c.fillStyle = '#7a2e22'; c.fill(); c.stroke(); }
    else if (expr === 'sad') { c.beginPath(); c.arc(256, 318, 36, Math.PI + 0.4, -0.4); c.stroke(); }
    else if (expr === 'stern' || expr === 'annoyed') { c.beginPath(); c.moveTo(222, 292); c.lineTo(290, 292); c.stroke(); }
    else { c.beginPath(); c.arc(256, 272, 20, 0.2, Math.PI - 0.2); c.stroke(); }
    c.fillStyle = 'rgba(240,130,110,0.4)';
    c.beginPath(); c.ellipse(178, 262, 24, 14, 0, 0, 7); c.ellipse(334, 262, 24, 14, 0, 0, 7); c.fill();
    c.restore(); // kepala selesai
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
    if (prop === 'clipboard') {
      c.save(); c.translate(rx, ry); c.rotate(0.12);
      c.fillStyle = '#a86a3a'; c.strokeStyle = INK; c.lineWidth = 8; rr(c, -72, -150, 144, 196, 10); c.fill(); c.stroke();
      c.fillStyle = '#fffdf4'; rr(c, -58, -132, 116, 164, 6); c.fill(); c.stroke();
      c.fillStyle = '#c9ccd6'; rr(c, -28, -164, 56, 34, 8); c.fill(); c.stroke();
      c.strokeStyle = '#3a5a8c'; c.lineWidth = 7;
      for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(-40, -88 + i * 34); c.lineTo(40, -88 + i * 34); c.stroke(); }
      c.strokeStyle = '#c0392b'; c.lineWidth = 9;
      c.beginPath(); c.moveTo(-42, 8); c.lineTo(-14, 34); c.lineTo(44, -28); c.stroke();
      c.restore();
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
    if (prop === 'kuasTurun') { // kuas disimpan, ujung ke bawah di tangan lunglai
      c.save(); c.translate(rx, ry); c.rotate(2.75);
      c.fillStyle = '#b07a45'; c.strokeStyle = INK; c.lineWidth = 8; rr(c, -15, -104, 30, 112, 10); c.fill(); c.stroke();
      c.fillStyle = '#c9ccd6'; rr(c, -21, -152, 42, 52, 6); c.fill(); c.stroke();
      c.fillStyle = '#1c1410'; c.beginPath(); c.moveTo(-21, -152); c.lineTo(21, -152); c.lineTo(9, -214); c.quadraticCurveTo(0, -226, -9, -214); c.closePath(); c.fill(); c.stroke();
      c.restore();
    }
    c.restore(); // badan atas selesai
  });
}

// ---------- world & coat textures ----------
type Coat = 'zebra' | 'cokelat' | 'hitam' | 'hitamgaris' | 'pudar' | 'mantel';
function coatTex(coat: Coat) {
  return canvasTex(`coat-${coat}`, 1024, 512, (c, w, h) => {
    if (coat === 'zebra' || coat === 'mantel') {
      c.fillStyle = '#f7f3ea'; c.fillRect(0, 0, w, h);
      c.fillStyle = '#1c1410';
      for (let i = 0; i < 9; i++) { // garis belang melengkung tak beraturan
        const x = 30 + i * (w / 8.4), wd = 46 + (i % 3) * 20;
        c.beginPath(); c.moveTo(x, -10);
        c.quadraticCurveTo(x + wd * 0.9, h * 0.32, x + wd * 0.35, h * 0.62);
        c.quadraticCurveTo(x + wd * 0.1, h * 0.85, x + wd * 0.55, h + 10);
        c.lineTo(x + wd * 1.5, h + 10);
        c.quadraticCurveTo(x + wd * 1.05, h * 0.7, x + wd * 1.45, h * 0.4);
        c.quadraticCurveTo(x + wd * 1.7, h * 0.15, x + wd, -10);
        c.closePath(); c.fill();
      }
    } else if (coat === 'cokelat') {
      c.fillStyle = '#a86a3a'; c.fillRect(0, 0, w, h);
      c.fillStyle = '#8e5527';
      for (let i = 0; i < 14; i++) { c.beginPath(); c.ellipse((i * 173) % w, (i * 131) % h, 60 + (i % 4) * 30, 38 + (i % 3) * 20, i * 0.6, 0, 7); c.fill(); }
      c.fillStyle = 'rgba(247,220,190,0.5)';
      for (let i = 0; i < 8; i++) { c.beginPath(); c.ellipse((i * 229 + 90) % w, (i * 167 + 60) % h, 44, 26, i, 0, 7); c.fill(); }
    } else if (coat === 'hitam') {
      c.fillStyle = '#2a2226'; c.fillRect(0, 0, w, h);
      c.fillStyle = 'rgba(255,255,255,0.07)';
      for (let i = 0; i < 10; i++) { c.beginPath(); c.ellipse((i * 191) % w, (i * 149) % h, 90, 44, i * 0.5, 0, 7); c.fill(); }
    } else if (coat === 'hitamgaris') { // garis hitam di sapi hitam: nyaris tak terlihat
      c.fillStyle = '#2e262a'; c.fillRect(0, 0, w, h);
      c.fillStyle = '#161114';
      for (let i = 0; i < 9; i++) { const x = 30 + i * (w / 8.4); c.fillRect(x, 0, 52 + (i % 3) * 18, h); }
      c.fillStyle = 'rgba(255,255,255,0.06)'; c.fillRect(0, 0, w, h * 0.3);
    } else { // pudar: belang abu-abu putus-putus di atas cokelat kusam
      c.fillStyle = '#b08a5e'; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 9; i++) {
        const x = 30 + i * (w / 8.4);
        c.fillStyle = i % 2 ? 'rgba(240,236,226,0.75)' : 'rgba(60,48,44,0.55)';
        for (let k = 0; k < 5; k++) if ((i + k) % 3 !== 0) c.fillRect(x + k * 6, k * h / 5 + 8, 40, h / 5 - 26);
      }
      c.fillStyle = 'rgba(255,255,255,0.28)';
      for (let i = 0; i < 16; i++) { c.beginPath(); c.ellipse((i * 157) % w, (i * 113) % h, 52, 30, i, 0, 7); c.fill(); }
    }
    c.fillStyle = 'rgba(0,0,0,0.14)'; c.fillRect(0, h * 0.78, w, h * 0.22); // perut lebih gelap
  });
}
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
      c.fillStyle = col; c.font = `800 ${size}px "Baloo 2", sans-serif`;
      c.fillText(txt, w / 2, y + size * 0.59); y += size * 1.18;
    }
  });
}
const tallyTex = () => canvasTex('tally', 640, 512, (c, w, h) => {
  c.fillStyle = '#fffdf4'; c.fillRect(0, 0, w, h);
  c.strokeStyle = INK; c.lineWidth = 16; c.strokeRect(12, 12, w - 24, h - 24);
  c.fillStyle = '#c0392b'; c.fillRect(12, 12, w - 24, 96);
  c.fillStyle = '#ffffff'; c.font = '800 62px "Baloo 2", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText('HITUNG LALAT', w / 2, 62);
  c.strokeStyle = INK; c.lineWidth = 11; c.lineCap = 'round';
  for (let gIdx = 0; gIdx < 3; gIdx++) for (let i = 0; i < 5; i++) {
    const x = 92 + gIdx * 190 + i * 30;
    if (i < 4) { c.beginPath(); c.moveTo(x, 170); c.lineTo(x - 6, 286); c.stroke(); }
    else { c.beginPath(); c.moveTo(x - 118, 282); c.lineTo(x + 8, 176); c.stroke(); }
  }
  c.fillStyle = '#0e7c86'; c.font = '800 72px "Baloo 2", sans-serif';
  c.fillText('6 SAPI', w / 2, 392);
  c.fillStyle = INK; c.font = '800 44px "Baloo 2", sans-serif';
  c.fillText('garis putih', w / 2, 458);
});
const barTex = () => canvasTex('barchart', 640, 512, (c, w, h) => {
  c.fillStyle = '#fffdf4'; c.fillRect(0, 0, w, h);
  c.strokeStyle = INK; c.lineWidth = 16; c.strokeRect(12, 12, w - 24, h - 24);
  c.fillStyle = INK; c.font = '800 54px "Baloo 2", sans-serif'; c.textAlign = 'center';
  c.fillText('LALAT NEMPEL', w / 2, 70);
  c.strokeStyle = INK; c.lineWidth = 8;
  c.beginPath(); c.moveTo(90, 130); c.lineTo(90, 420); c.lineTo(560, 420); c.stroke();
  c.fillStyle = '#8a93a8'; c.fillRect(150, 160, 110, 260); c.strokeRect(150, 160, 110, 260);
  c.fillStyle = '#2e8b6e'; c.fillRect(370, 290, 110, 130); c.strokeRect(370, 290, 110, 130);
  c.fillStyle = INK; c.font = '800 46px "Baloo 2", sans-serif';
  c.fillText('POLOS', 205, 466); c.fillText('BELANG', 425, 466);
  c.fillStyle = '#c0392b'; c.font = '800 64px "Baloo 2", sans-serif';
  c.fillText('-50%', 425, 238);
});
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
function kandang(g: THREE.Group, cx: number, cz: number, w: number, d: number) {
  // kandang kayu beratap jerami: tiang, dinding papan belakang+samping, atap miring
  const k = new THREE.Group(); k.position.set(cx, 0, cz);
  const H = 2.5;
  for (const dx of [-w / 2, w / 2]) for (const dz of [-d / 2, d / 2])
    cyl(k, [dx, H / 2, dz], 0.09, H, '#6e4a2a');
  for (const dx of [-w / 6, w / 6]) cyl(k, [dx, H / 2, d / 2], 0.075, H, '#7a5432');
  box(k, [0, 1.15, -d / 2], [w, 2.3, 0.12], '#ffffff', [0, 0, 0], plankTex('#9c7248', '#8a6238'));
  for (const sx of [-1, 1]) box(k, [sx * w / 2, 1.0, -d / 4], [0.12, 2.0, d / 2], '#ffffff', [0, 0, 0], plankTex('#8a6238', '#7a5432'));
  // palang depan kandang (rel kayu)
  for (const y of [0.55, 1.05]) box(k, [0, y, d / 2], [w, 0.09, 0.07], '#7a5432', [0, 0, 0], undefined, false);
  // atap jerami dua lereng + bubungan
  const slope = Math.sqrt((d / 2 + 0.55) ** 2 + 0.95 ** 2);
  const ang = Math.atan2(0.95, d / 2 + 0.55);
  box(k, [0, H + 0.47, -(d / 4 + 0.14)], [w + 1.0, 0.13, slope], '#ffffff', [-ang, 0, 0], thatchTex());
  box(k, [0, H + 0.47, d / 4 + 0.14], [w + 1.0, 0.13, slope], '#ffffff', [ang, 0, 0], thatchTex());
  cyl(k, [0, H + 0.98, 0], 0.11, w + 1.0, '#8e6f30', [0, 0, Math.PI / 2]);
  // jerami menggantung di tepi atap depan
  for (let i = 0; i < 16; i++) box(k, [-w / 2 - 0.3 + i * (w + 0.6) / 15, H - 0.06, d / 2 + 0.62], [0.3, 0.34, 0.05], i % 2 ? '#c2a355' : '#a8873f', [0.12, 0, (i % 3 - 1) * 0.06], undefined, false);
  g.add(k);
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
function palung(g: THREE.Group, x: number, z: number, ry = 0) {
  const p = new THREE.Group(); p.position.set(x, 0, z); p.rotation.y = ry;
  box(p, [0, 0.34, 0], [1.7, 0.42, 0.62], '#ffffff', [0, 0, 0], plankTex('#8a6238', '#75522e'));
  box(p, [0, 0.58, 0], [1.56, 0.1, 0.5], '#5da868'); // rumput pakan
  for (let i = 0; i < 12; i++) {
    const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.3, 7), mat(i % 2 ? '#6fbf73' : '#4c9159'));
    tuft.position.set(-0.68 + (i % 6) * 0.27, 0.72, (i % 2 ? 0.13 : -0.13));
    tuft.rotation.z = (i % 3 - 1) * 0.3; p.add(tuft);
  }
  for (const dx of [-0.72, 0.72]) for (const dz of [-0.22, 0.22]) box(p, [dx, 0.08, dz], [0.1, 0.18, 0.1], '#5c3d24');
  g.add(p); shadowBlob(g, x, z, 0.85, 1.25);
}
function hayBale(g: THREE.Group, x: number, z: number, s = 1, ry = 0.4) {
  const b = cyl(g, [x, 0.42 * s, z], 0.42 * s, 0.85 * s, '#d9b45c', [Math.PI / 2, 0, ry], 18);
  b.rotation.order = 'YXZ';
  for (const off of [-0.26, 0, 0.26]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.43 * s, 0.025 * s, 8, 24), mat('#a8873f'));
    ring.position.set(x + Math.sin(ry) * off * s, 0.42 * s, z + Math.cos(ry) * off * s);
    ring.rotation.y = ry; g.add(ring);
  }
  shadowBlob(g, x, z, 0.55 * s);
}
function karung(g: THREE.Group, x: number, z: number, color: string, label: string) {
  ball(g, [x, 0.34, z], 0.42, color, 0.82, false, 0.88, 0.78);
  cyl(g, [x, 0.72, z], 0.13, 0.16, color, [0, 0, 0.15], 10, 0.09);
  plane(g, [x, 0.36, z + 0.335], 0.5, 0.3, boardTex(`karung-${label}`, [[label, 150, '#7a3b12']], '#fff6dd', '#a86a3a'));
  shadowBlob(g, x, z, 0.45);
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

// ---------- sapi 3D primitif ----------
type CowSpec = {coat: Coat; x: number; z: number; s?: number; ry?: number; tailAmp?: number; tailSpeed?: number; headDown?: number; walk?: boolean; jitter?: boolean; stamp?: boolean; phase?: number; dropStart?: number};
const COAT_BASE: Record<Coat, string> = {zebra: '#f7f3ea', cokelat: '#a86a3a', hitam: '#2a2226', hitamgaris: '#2e262a', pudar: '#b08a5e', mantel: '#a86a3a'};
function bodyCoatTex(coat: Coat) {
  // tekstur badan kapsul: pita melintang tegak lurus tulang punggung
  return canvasTex(`bodycoat-${coat}`, 512, 1024, (c, w, h) => {
    if (coat === 'zebra') {
      c.fillStyle = '#f7f3ea'; c.fillRect(0, 0, w, h);
      c.fillStyle = '#1c1410';
      for (let i = 0; i < 8; i++) {
        const y = 40 + i * (h / 7.6), wd = 52 + (i % 3) * 22;
        c.beginPath(); c.moveTo(-10, y);
        c.quadraticCurveTo(w * 0.32, y + wd * 0.9, w * 0.62, y + wd * 0.35);
        c.quadraticCurveTo(w * 0.85, y + wd * 0.1, w + 10, y + wd * 0.55);
        c.lineTo(w + 10, y + wd * 1.5);
        c.quadraticCurveTo(w * 0.7, y + wd * 1.05, w * 0.4, y + wd * 1.45);
        c.quadraticCurveTo(w * 0.15, y + wd * 1.7, -10, y + wd);
        c.closePath(); c.fill();
      }
    } else if (coat === 'hitamgaris') {
      c.fillStyle = '#2e262a'; c.fillRect(0, 0, w, h);
      c.fillStyle = '#141013';
      for (let i = 0; i < 8; i++) c.fillRect(0, 40 + i * (h / 7.6), w, 58 + (i % 3) * 20);
      c.fillStyle = 'rgba(255,255,255,0.07)'; c.fillRect(0, 0, w, h * 0.25);
    } else if (coat === 'pudar') {
      c.fillStyle = '#b08a5e'; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 8; i++) {
        const y = 40 + i * (h / 7.6);
        c.fillStyle = i % 2 ? 'rgba(240,236,226,0.8)' : 'rgba(60,48,44,0.55)';
        for (let k = 0; k < 5; k++) if ((i + k) % 3 !== 0) c.fillRect(k * w / 5 + 10, y + k * 5, w / 5 - 34, 44);
      }
      c.fillStyle = 'rgba(255,255,255,0.3)';
      for (let i = 0; i < 14; i++) { c.beginPath(); c.ellipse((i * 131) % w, (i * 173) % h, 44, 66, i, 0, 7); c.fill(); }
    } else if (coat === 'cokelat' || coat === 'mantel') {
      c.fillStyle = '#a86a3a'; c.fillRect(0, 0, w, h);
      c.fillStyle = '#8e5527';
      for (let i = 0; i < 14; i++) { c.beginPath(); c.ellipse((i * 137) % w, (i * 191) % h, 52 + (i % 4) * 22, 74 + (i % 3) * 30, i * 0.6, 0, 7); c.fill(); }
      c.fillStyle = 'rgba(247,220,190,0.45)';
      for (let i = 0; i < 8; i++) { c.beginPath(); c.ellipse((i * 167 + 70) % w, (i * 229 + 80) % h, 38, 58, i, 0, 7); c.fill(); }
    } else { // hitam dicat garis putih (peneliti) / hitam polos memakai coat hitam
      c.fillStyle = '#2a2226'; c.fillRect(0, 0, w, h);
      c.fillStyle = '#f7f3ea';
      for (let i = 0; i < 8; i++) {
        const y = 46 + i * (h / 7.6), wd = 44 + (i % 3) * 16;
        c.beginPath(); c.moveTo(-10, y);
        c.quadraticCurveTo(w * 0.4, y + wd * 0.8, w + 10, y + wd * 0.4);
        c.lineTo(w + 10, y + wd * 1.4);
        c.quadraticCurveTo(w * 0.5, y + wd * 1.3, -10, y + wd);
        c.closePath(); c.fill();
      }
    }
  });
}
function cow(g: THREE.Group, spec: CowSpec, frame: number) {
  const s = spec.s ?? 1, ph = spec.phase ?? 0;
  const cg = new THREE.Group();
  const bob = spec.walk ? Math.abs(Math.sin(frame * 0.24 + ph)) * 0.045 : spec.jitter ? Math.sin(frame * 0.9 + ph) * 0.018 : Math.sin(frame * 0.045 + ph) * 0.012;
  cg.position.set(spec.x, bob * s, spec.z);
  cg.rotation.y = spec.ry ?? 0;
  cg.rotation.z = spec.jitter ? Math.sin(frame * 0.85 + ph) * 0.022 : Math.sin(frame * 0.055 + ph) * 0.014; // gelisah / geser berat badan
  cg.scale.setScalar(s);
  const base = COAT_BASE[spec.coat];
  const dark = spec.coat === 'zebra' ? '#1c1410' : '#4a3220';
  // badan kapsul belang
  const profile: THREE.Vector2[] = [];
  for (let i = 0; i <= 28; i++) {
    const y = -1.18 + (i / 28) * 2.36;
    const over = Math.max(0, Math.abs(y) - 0.6);
    profile.push(new THREE.Vector2(Math.max(0.012, 0.58 * Math.sqrt(Math.max(0, 1 - (over / 0.58) ** 2))), y));
  }
  const body = new THREE.Mesh(new THREE.LatheGeometry(profile, 30),
    new THREE.MeshLambertMaterial({map: bodyCoatTex(spec.coat)}));
  body.rotation.z = Math.PI / 2;
  const breath = 1 + Math.sin(frame * 0.09 + ph) * 0.022; // napas terlihat, badan hidup
  body.scale.set(1.06, breath, 0.95 * breath); body.position.y = 1.18;
  cg.add(body);
  // kaki (pivot di pinggul; menapak / melangkah tanpa menembus tanah)
  const legPos: [number, number][] = [[0.82, 0.33], [0.82, -0.33], [-0.82, 0.33], [-0.82, -0.33]];
  legPos.forEach(([lx, lz], i) => {
    const leg = new THREE.Group(); leg.position.set(lx, 0.94, lz);
    if (spec.walk) leg.rotation.z = Math.sin(frame * 0.24 + ph + (i === 0 || i === 3 ? 0 : Math.PI)) * 0.34;
    else if (spec.stamp && i === 0) leg.rotation.z = Math.max(0, Math.sin(frame * 0.17 + ph)) * 0.3; // kaki depan menghentak pelan
    else if (spec.jitter && i === 2) leg.rotation.z = Math.max(0, Math.sin(frame * 0.3 + ph)) * 0.22;
    cyl(leg, [0, -0.42, 0], 0.082, 0.86, base, [0, 0, 0], 12, 0.105);
    if (spec.coat === 'zebra') { // gelang belang di kaki
      cyl(leg, [0, -0.3, 0], 0.098, 0.13, '#1c1410', [0, 0, 0], 12);
      cyl(leg, [0, -0.62, 0], 0.09, 0.11, '#1c1410', [0, 0, 0], 12);
    }
    box(leg, [0.03, -0.89, 0], [0.2, 0.1, 0.17], '#3a2c26'); // kuku menapak
    cg.add(leg);
  });
  // ambing
  ball(cg, [-0.7, 0.64, 0], 0.21, '#e8a7a0', 0.82, false, 1.05, 0.9);
  // mantel zebra: kain belang jelas di badan + hem + tali pengikat
  if (spec.coat === 'mantel') {
    // mantel DIPASANG di depan kamera: turun dari atas lalu menetap di badan
    const dp = spec.dropStart === undefined ? 1 : smooth((frame - spec.dropStart) / 52);
    const cloth = new THREE.Group();
    cloth.position.y = 1.2 + (1 - dp) * 1.05;
    cloth.rotation.z = (1 - dp) * 0.16;
    cloth.scale.setScalar(0.92 + dp * 0.08);
    // kain MELENGKUNG mengikuti badan: shell lathe sebagian (phi menutup atas
    // + kedua flank sampai bawah garis tengah), radius 12% di luar badan —
    // bukan lempeng datar, tak menembus punggung.
    const shellProfile: THREE.Vector2[] = [];
    for (let i = 0; i <= 20; i++) {
      const y = -0.95 + (i / 20) * 1.9;
      const over = Math.max(0, Math.abs(y) - 0.55);
      shellProfile.push(new THREE.Vector2(Math.max(0.02, 0.65 * Math.sqrt(Math.max(0, 1 - (over / 0.65) ** 2))), y));
    }
    const shell = new THREE.Mesh(
      new THREE.LatheGeometry(shellProfile, 30, -0.62, Math.PI + 1.24),
      new THREE.MeshLambertMaterial({map: bodyCoatTex('zebra'), side: THREE.DoubleSide}));
    shell.rotation.z = Math.PI / 2;
    shell.scale.set(1.06, 1, 0.95);
    cloth.add(shell);
    // hem merah mengikuti tepi bawah kain di kedua sisi
    for (const phi of [-0.62, Math.PI + 0.62]) {
      const pts: V3[] = [];
      for (let i = 0; i <= 10; i++) {
        const x = -0.93 + (i / 10) * 1.86;
        const over = Math.max(0, Math.abs(x) - 0.55);
        const r = 0.65 * Math.sqrt(Math.max(0, 1 - (over / 0.65) ** 2));
        pts.push([-x, Math.sin(phi) * r * 1.06, Math.cos(phi) * r * 0.95]);
      }
      cable(cloth, pts, '#c0392b', 0.032);
    }
    for (const sx of [-0.48, 0.48]) { // tali melingkari perut, di LUAR kain
      const strap = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.033, 9, 30), mat('#c0392b'));
      strap.position.set(sx, 0.0, 0); strap.rotation.y = Math.PI / 2; strap.scale.set(1, 1.04, 0.94);
      cloth.add(strap);
    }
    // label MANCEZ di flank menghadap kamera, menempel lengkung kain
    plane(cloth, [0.02, 0.2, 0.635], 0.64, 0.3,
      boardTex('mantel-label', [['MANCEZ', 150, '#1e3a6e']], '#fff6dd', '#c0392b'), [-0.28, 0, 0]);
    cg.add(cloth);
  }
  // leher + kepala
  const hd = spec.headDown ?? 0;
  cyl(cg, [1.14, 1.34 - hd * 0.22, 0], 0.3, 0.78, base, [0, 0, -0.95 - hd * 0.35], 14, 0.34);
  const head = new THREE.Group();
  head.position.set(1.5 - hd * 0.12, 1.52 - hd * 0.52 + (spec.walk ? Math.sin(frame * 0.24 + ph) * 0.03 : 0), 0);
  head.rotation.z = -hd * 0.72 + (hd < 0 ? hd * 0.5 : 0) + Math.sin(frame * (spec.jitter ? 0.5 : 0.085) + ph) * (spec.jitter ? 0.09 : 0.05); // geleng gelisah / angguk tenang
  head.rotation.y = Math.sin(frame * 0.07 + ph) * 0.13;
  ball(head, [0, 0, 0], 0.35, base, 1.02, false, 1.14, 0.86); // tengkorak
  if (spec.coat === 'zebra') { // belang di dahi
    box(head, [0.16, 0.24, 0], [0.3, 0.1, 0.4], '#1c1410', [0, 0, -0.35], undefined, false);
    box(head, [-0.08, 0.3, 0], [0.24, 0.09, 0.44], '#1c1410', [0, 0, 0.2], undefined, false);
  }
  ball(head, [0.34, -0.15, 0], 0.215, '#e0a094', 0.78, false, 1.12, 0.94); // moncong
  for (const sz of [-1, 1]) {
    ball(head, [0.52, -0.13, sz * 0.1], 0.042, '#5c2e2a'); // lubang hidung
    ball(head, [0.2, 0.13, sz * 0.27], 0.06, '#1c1410'); // mata
    ball(head, [0.24, 0.17, sz * 0.31], 0.02, '#ffffff', 1, true);
    const ear = ball(head, [-0.14, 0.16, sz * 0.4], 0.17, base, 0.5, false, 1.05, 0.42);
    ear.rotation.x = sz * (0.55 + Math.max(0, Math.sin(frame * 0.23 + ph + sz * 1.7)) ** 3 * 0.55); // telinga berkedip mengusir lalat
    ball(head, [-0.14, 0.16, sz * 0.44], 0.1, '#e8a7a0', 0.45, false, 1, 0.3);
    cyl(head, [-0.04, 0.42, sz * 0.2], 0.052, 0.36, '#e8dcc0', [sz * -0.75, 0, -0.28], 10, 0.018); // tanduk
  }
  ball(head, [0.02, 0.34, 0], 0.19, dark, 0.62, false, 1.05, 0.92); // jambul
  box(head, [0.52, -0.3, 0], [0.16, 0.035, 0.2], '#8e4a42', [0, 0, 0], undefined, false); // mulut
  cg.add(head);
  // ekor: pivot di pangkal belakang, mengibas di bidang z (tak menembus badan/kaki)
  // ekor di SISI BADAN menghadap kamera (z 0.36, di depan kaki belakang z 0.33),
  // mengibas di bidang layar (rotZ) melintasi flank belakang — tak tersembunyi
  // di belakang kaki, ujung gelap besar terbaca melawan badan/tanah.
  const tail = new THREE.Group(); tail.position.set(-1.1, 1.56, 0.46);
  const tailSwing = Math.sin(frame * (spec.tailSpeed ?? 0.16) + ph);
  tail.rotation.x = tailSwing * (spec.tailAmp ?? 0.28) * 0.22;
  tail.rotation.z = 0.3 + tailSwing * (spec.tailAmp ?? 0.28) * 0.68;
  cyl(tail, [-0.04, -0.48, 0], 0.052, 1.0, '#241610', [0, 0, 0.06], 10, 0.065);
  ball(tail, [-0.1, -1.06, 0], 0.13, '#17100c', 1.5, false, 1.05, 1.05); // ujung ekor besar gelap, terbaca lawan badan cokelat
  cg.add(tail);
  if ((spec.tailAmp ?? 0) > 0.55) { // busur gerak kibasan di sisi bokong (di depan flank, tak menembus kaki)
    for (let i = 0; i < 3; i++) {
      const arc = new THREE.Mesh(new THREE.TorusGeometry(0.62 + i * 0.17, 0.028, 8, 26, 1.15),
        new THREE.MeshBasicMaterial({color: '#fff3c8', transparent: true, opacity: 0.55 - i * 0.13}));
      arc.position.set(-1.1, 1.56, 0.54); arc.rotation.z = Math.PI * 1.08 + i * 0.1;
      cg.add(arc);
    }
  }
  g.add(cg);
  shadowBlob(g, spec.x, spec.z, 1.05 * s, 1.45);
  return cg;
}
function flyOne(g: THREE.Group, p: V3, s: number, ry: number, rz: number, frame: number, i: number) {
  const f = new THREE.Group(); f.position.set(...p); f.rotation.set(0, ry, rz); f.scale.setScalar(s);
  ball(f, [0, 0, 0], 0.05, '#2a2226', 0.9, false, 1.45, 1); // badan
  ball(f, [0.075, 0.012, 0], 0.036, '#3a2c26'); // kepala
  ball(f, [0.095, 0.03, 0.026], 0.02, '#c0392b', 1, true); // mata merah
  ball(f, [0.095, 0.03, -0.026], 0.02, '#c0392b', 1, true);
  ball(f, [-0.015, 0.045, 0], 0.032, '#3a2c26'); // pangkal sayap menempel di punggung
  for (const sz of [-1, 1]) { // sayap mengepak, akar di badan (tak melayang lepas)
    const wing = plane(f, [-0.03, 0.048, sz * 0.03], 0.135, 0.075,
      canvasTex('wing', 96, 64, (c) => { c.fillStyle = 'rgba(230,244,255,0.85)'; c.beginPath(); c.ellipse(48, 32, 44, 26, 0, 0, 7); c.fill(); c.strokeStyle = 'rgba(90,110,140,0.8)'; c.lineWidth = 4; c.stroke(); }),
      [-Math.PI / 2 + sz * (0.28 + Math.sin(frame * 1.9 + i * 2.1) * 0.38), 0, sz * 0.35], 0.92);
    wing.rotation.order = 'YXZ';
  }
  for (const dx of [-0.04, 0.01, 0.05]) for (const sz of [-1, 1])
    cyl(f, [dx, -0.055, sz * 0.04], 0.007, 0.09, '#1c1410', [sz * 0.7, 0, 0.3], 6);
  g.add(f);
  return f;
}
function flies(g: THREE.Group, cx: number, cy: number, cz: number, n: number, frame: number, spread = 1, s = 1) {
  // cy = puncak punggung sapi. Lalat TIDAK PERNAH masuk badan/peci:
  // jalur 0 melayang DI ATAS punggung (celah >= 0.2), jalur 1 di DEPAN rusuk
  // (z melampaui permukaan flank + celah), jalur 2 di atas belakang.
  for (let i = 0; i < n; i++) {
    const lane = n <= 4 ? (i % 2 ? 2 : 0) : i % 3;
    const ph = i * 2.399;
    const sway = Math.sin(frame * (0.07 + (i % 3) * 0.013) + ph);
    let x: number, y: number, z: number;
    if (lane === 1) { // depan rusuk, sejajar flank, celah jelas dari kulit & tokoh
      x = cx - 0.1 + sway * 0.45 * spread + (i % 4) * 0.14;
      y = cy - 0.55 + Math.sin(frame * 0.19 + ph) * 0.15;
      z = cz + 0.8;
    } else { // di atas punggung / belakang, selalu di atas permukaan
      x = cx + sway * 0.65 * spread + (lane === 2 ? -0.28 : 0.12);
      y = cy + 0.22 + (i % 3) * 0.14 + Math.abs(Math.sin(frame * 0.17 + ph)) * 0.18;
      z = cz + 0.3 + Math.cos(frame * 0.06 + ph) * 0.18;
    }
    flyOne(g, [x, y, z], s * (0.9 + (i % 3) * 0.16), Math.cos(frame * 0.07 + ph) * 0.9, Math.sin(frame * 0.3 + i) * 0.25, frame, i);
  }
}

// ---------- lokasi berganti per adegan ----------
function fgTufts(g: THREE.Group, seed = 0) {
  // foreground peternakan di sudut bawah frame (bukan tanah kosong):
  // rumpun rumput + bunga rendah, jauh dari caption tengah & wajah.
  for (const sx of [-1, 1]) {
    for (let i = 0; i < 7; i++) {
      const x = sx * (0.78 + (i % 3) * 0.14) + Math.sin(seed + i) * 0.04;
      const z = 1.28 - Math.floor(i / 3) * 0.22;
      const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.115, 0.3 + (i % 3) * 0.07, 7),
        mat(i % 2 ? '#4c9159' : '#5da868'));
      tuft.position.set(x, 0.14, z); tuft.rotation.z = sx * (0.12 + (i % 3) * 0.09); g.add(tuft);
    }
    ball(g, [sx * 0.88, 0.3, 1.02], 0.075, sx < 0 ? '#ffd84a' : '#e88bb0', 0.85, true);
    ball(g, [sx * 1.02, 0.2, 1.3], 0.06, '#ffffff', 0.85, true);
  }
}
function slab(g: THREE.Group, color: string, line: string) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(11, 8), mat(color));
  m.rotation.x = -Math.PI / 2; m.position.set(0, 0.015, -1.6); g.add(m);
  for (let i = -3; i <= 3; i++) box(g, [i * 1.45, 0.025, -1.6], [0.045, 0.012, 8], line, [0, 0, 0], undefined, false);
  for (let i = 0; i < 5; i++) box(g, [0, 0.026, -4.6 + i * 1.45], [11, 0.012, 0.045], line, [0, 0, 0], undefined, false);
}
function labBuilding(g: THREE.Group, label: string) {
  // area peneliti: gedung lab putih-biru, jendela kaca, atap slab — bukan kampung
  box(g, [0, 1.9, -5.6], [9.5, 3.8, 0.5], '#eef3f6');
  box(g, [0, 3.95, -5.55], [10.1, 0.32, 0.9], '#2e6fb7');
  box(g, [0, 3.28, -5.32], [9.5, 0.34, 0.08], '#2e8b6e', [0, 0, 0], undefined, false);
  for (let i = 0; i < 6; i++) {
    box(g, [-3.9 + i * 1.56, 2.35, -5.32], [1.05, 1.25, 0.07], '#9fd0ee');
    box(g, [-3.9 + i * 1.56, 2.35, -5.27], [0.06, 1.25, 0.04], '#5c7a96', [0, 0, 0], undefined, false);
    box(g, [-3.9 + i * 1.56, 0.85, -5.32], [1.05, 0.95, 0.07], '#cfe4f2');
  }
  plane(g, [0, 3.28, -5.26], 2.7, 0.34, boardTex(`lab-${label}`, [[label, 120, '#ffffff']], '#2e8b6e', '#2e8b6e'));
  for (const dx of [-4.4, 4.4]) { cyl(g, [dx, 1.5, -4.9], 0.07, 3.0, '#8a93a8'); ball(g, [dx, 3.08, -4.9], 0.16, '#ffd98a', 1, true); }
}
function penRails(g: THREE.Group, xs: number[], z: number) {
  // pembatas kandang besi antar sapi: tiap ekor terbaca satu-satu
  for (const x of xs) {
    for (const dz of [-0.55, 0.55]) cyl(g, [x, 0.55, z + dz], 0.035, 1.1, '#7a8794', [0, 0, 0], 9);
    for (const y of [0.45, 0.9]) {
      const r = cyl(g, [x, y, z], 0.03, 1.15, '#93a2b0', [Math.PI / 2, 0, 0], 9);
      r.rotation.order = 'YXZ';
    }
  }
  for (const y of [0.45, 0.9]) box(g, [0, y, z + 0.58], [5.6, 0.055, 0.055], '#93a2b0', [0, 0, 0], undefined, false);
}
function campusBuilding(g: THREE.Group) {
  box(g, [0, 2.05, -5.8], [10, 4.1, 0.5], '#f2e7cf');
  box(g, [-2.6, 4.35, -5.75], [5.6, 0.18, 1.0], '#8e4a3a', [0, 0, 0.34]);
  box(g, [2.6, 4.35, -5.75], [5.6, 0.18, 1.0], '#8e4a3a', [0, 0, -0.34]);
  for (let i = 0; i < 5; i++) {
    cyl(g, [-3.6 + i * 1.8, 1.65, -5.25], 0.17, 3.3, '#ffffff', [0, 0, 0], 12);
    box(g, [-2.7 + i * 1.8, 2.5, -5.52], [0.95, 1.35, 0.07], '#7fb3d5');
  }
  box(g, [0, 0.16, -4.95], [7.5, 0.32, 0.85], '#c9b896'); // tangga teras kampus
  box(g, [0, 0.07, -4.45], [8.3, 0.14, 0.7], '#b8a888');
  cyl(g, [3.9, 2.1, -4.3], 0.04, 4.2, '#8a93a8');
  box(g, [4.32, 3.85, -4.3], [0.85, 0.42, 0.03], '#1e3a6e', [0, 0, 0.04], undefined, false);
  for (const dx of [-3.9, -3.0, 3.0, 3.9]) ball(g, [dx, 0.42, -4.15], 0.5, '#3f7d4e', 0.8);
}
function stageSet(g: THREE.Group) {
  // panggung penghargaan: tirai merah, trim emas, lantai papan, sorot lampu
  box(g, [0, 2.3, -4.6], [11, 4.6, 0.4], '#7a2436');
  for (let i = 0; i < 9; i++) box(g, [-4.4 + i * 1.1, 2.3, -4.36], [0.5, 4.6, 0.12], i % 2 ? '#8e2f42' : '#671d2e', [0, 0, 0], undefined, false);
  box(g, [0, 4.42, -4.3], [11, 0.42, 0.2], '#b8862e');
  for (let i = 0; i < 11; i++) ball(g, [-4.6 + i * 0.92, 4.42, -4.15], 0.11, '#ffd84a', 1, true);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(11, 8),
    new THREE.MeshLambertMaterial({map: plankTex('#8a6238', '#75522e')}));
  floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0.02, -1.4); g.add(floor);
  box(g, [0, 0.14, 0.65], [6.4, 0.28, 0.35], '#5c3d24'); // bibir panggung foreground
  for (const sx of [-1, 1]) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(1.15, 4.4, 20, 1, true),
      new THREE.MeshBasicMaterial({color: 0xffe2ae, transparent: true, opacity: 0.13, depthWrite: false, side: THREE.DoubleSide}));
    cone.position.set(sx * 1.7, 2.5, -1.8); cone.rotation.z = sx * 0.32; g.add(cone);
  }
}

// ---------- actors & scenes ----------
// Aksi cerita per aktor (bukan bounce/joget): dimainkan dari frame lokal
// adegan di buildScene — pose berganti per fase aksi, posisi berpindah nyata
// untuk jalan/mundur, kaki menapak selain langkah jalan.
type Act = 'paint' | 'laughPoint' | 'coverReach' | 'swatBack' | 'count' | 'note'
  | 'present' | 'presentBeat' | 'shrugOnce' | 'inspect' | 'celebrate' | 'install' | 'sadWalk'
  | 'walkWaveAsk' | 'waveAsk';
type Actor = {char: string; x: number; z: number; s?: number; pose: Pose; expr: Expr; prop?: string; act?: Act; phase?: number; flip?: boolean; brushAnim?: boolean};
const A = (char: string, x: number, z: number, pose: Pose, expr: Expr, extra: Partial<Actor> = {}): Actor => ({char, x, z, pose, expr, ...extra});
type Scene = {
  word: number; camA: V3; camB: V3; lookA: V3; lookB: V3; fov: number; roll: number;
  sky: [string, string, string]; fog: string; mode: string; actors: Actor[]; cows: CowSpec[];
  fly: [number, number, number, number, number][]; // cx cy cz n spread
};
const DAY: [string, string, string] = ['#3e7fd2', '#7fb3e8', '#d8ecf7'];
const GOLD: [string, string, string] = ['#5468b0', '#e89a5c', '#ffd9a0'];
const PAGI: [string, string, string] = ['#4a90d9', '#9fd0ee', '#ffe6bc'];

const SCENES: Scene[] = [
  { // 1 HOOK — kuas MENYENTUH flank, sapuan basah memanjang dari ujung kuas
    word: 0, camA: [0.18, 1.38, 3.62], camB: [-0.02, 1.34, 3.36], lookA: [-0.12, 1.34, -0.8], lookB: [-0.16, 1.32, -0.75], fov: 72, roll: -0.02,
    sky: GOLD, fog: '#f2c49a', mode: 'hook',
    cows: [{coat: 'zebra', x: -0.78, z: -1.0, s: 1.05, ry: -0.42, headDown: -0.35, tailAmp: 0.45, tailSpeed: 0.24, stamp: true}],
    fly: [[-0.5, 2.05, -1.1, 3, 0.5]],
    actors: [
      A('darmo', -0.98, -0.18, 'paint', 'proud', {s: 1.12, prop: 'kuas', brushAnim: true, act: 'paint'}),
      A('tetangga', 1.22, -2.85, 'laughPoint', 'laugh', {s: 0.9, act: 'laughPoint', flip: true}), // ketawa sambil menunjuk sapi
      A('anak', 1.85, -3.3, 'cover', 'open', {s: 0.82, act: 'coverReach'}), // kaget tutup wajah -> angkat tangan
    ],
  },
  { // 2 Sialnya: kepala sapi MENUNDUK makan jauh dari wajah Pak Darmo (celah
    // vertikal jelas), ekor mengibas di sisi badan, lalat mengerubungi flank
    word: 15, camA: [-0.55, 1.52, 4.62], camB: [0.28, 1.46, 4.38], lookA: [-0.05, 1.28, -1.0], lookB: [0.08, 1.26, -0.95], fov: 70, roll: 0.02,
    sky: PAGI, fog: '#c4dcf0', mode: 'lalat',
    cows: [{coat: 'cokelat', x: -0.62, z: -1.2, s: 1.08, ry: -0.3, tailAmp: 0.95, tailSpeed: 0.62, headDown: 0.85, jitter: true}],
    fly: [[-0.62, 2.0, -1.2, 15, 0.55]],
    actors: [
      A('darmo', 0.8, 0.22, 'swat', 'annoyed', {s: 1.06, flip: true, act: 'swatBack'}), // menepis lalat + mundur PENDEK, utuh dari tepi kanan
    ],
  },
  { // 3 Peneliti Jepang: ENAM sapi satu baris TERPISAH celah jelas, peneliti utuh
    word: 32, camA: [0, 2.55, 5.25], camB: [0, 2.42, 4.95], lookA: [0, 1.18, -2.0], lookB: [0, 1.16, -1.95], fov: 72, roll: -0.015,
    sky: DAY, fog: '#b8d0ec', mode: 'peneliti',
    cows: [
      ...[-1.62, 0, 1.62].map((x, i) => ({coat: 'hitam' as Coat, x, z: -2.55, s: 0.58, ry: -0.92, tailAmp: 0.4, tailSpeed: 0.3, phase: i * 1.3})),
      ...[-1.62, 0, 1.62].map((x, i) => ({coat: 'hitam' as Coat, x, z: -3.85, s: 0.5, ry: -0.92, tailAmp: 0.4, tailSpeed: 0.3, phase: i * 1.3 + 2})),
    ],
    fly: [[0, 1.45, -2.5, 8, 1.4]],
    actors: [
      A('peneliti', -1.42, 0.35, 'count', 'open', {s: 1.06, act: 'count'}), // menunjuk menghitung sapi satu-satu
      A('peneliti2', 1.28, 0.3, 'note', 'smile', {s: 1.02, prop: 'clipboard', act: 'note'}), // mencatat hasil hitungan
    ],
  },
  { // 4 Hasilnya: lalat nempel turun sekitar setengah (-50% overlay utuh)
    word: 49, camA: [0.55, 1.56, 4.25], camB: [0.34, 1.5, 3.98], lookA: [-0.08, 1.3, -0.9], lookB: [-0.14, 1.28, -0.85], fov: 68, roll: 0.018,
    sky: PAGI, fog: '#c4dcf0', mode: 'hasil',
    cows: [{coat: 'zebra', x: -0.9, z: -1.0, s: 0.94, ry: -0.42, headDown: 0.42, tailAmp: 0.15, tailSpeed: 0.11}],
    fly: [[0.62, 2.55, -2.2, 4, 0.45]],
    actors: [
      A('peneliti', 0.95, -0.18, 'presentL', 'proud', {s: 1.0, act: 'presentBeat'}), // beat: tunjuk grafik -> tunjuk sapi -> telapak turun -> angguk
    ],
  },
  { // 5 Garis hitam saja tidak membantu: sapi UTUH dalam frame, bukan bau tapi pola
    word: 56, camA: [0.05, 3.65, 3.45], camB: [-0.18, 3.48, 3.25], lookA: [-0.18, 0.92, -1.1], lookB: [-0.24, 0.9, -1.05], fov: 70, roll: -0.02,
    sky: DAY, fog: '#b8d0ec', mode: 'garishitam',
    cows: [{coat: 'hitamgaris', x: -0.98, z: -1.05, s: 1.0, ry: -0.34, headDown: 0.5, tailAmp: 0.8, tailSpeed: 0.52, jitter: true}],
    fly: [[-0.98, 1.95, -1.05, 13, 0.5]],
    actors: [
      A('peneliti', 1.12, 0.42, 'count', 'annoyed', {s: 1.04, flip: true, act: 'shrugOnce'}), // menunjuk sapi -> shrug sekali -> geleng
    ],
  },
  { // 6 POV lalat: sapi utuh, lalat MENURUN mencoba mendarat di punggung,
    // ragu, lalu naik lagi menjauh (siklus di buildScene)
    word: 67, camA: [0.16, 1.88, 3.92], camB: [-0.14, 1.76, 3.68], lookA: [-0.24, 1.44, -1.0], lookB: [-0.3, 1.42, -0.95], fov: 68, roll: 0.022,
    sky: GOLD, fog: '#f2c49a', mode: 'pov',
    cows: [{coat: 'zebra', x: -0.74, z: -1.05, s: 1.02, ry: -0.42, tailAmp: 0.22, tailSpeed: 0.14}],
    fly: [],
    actors: [],
  },
  { // 7 Sapi belang tenang makan, ekor nyaris diam (kontras adegan 2)
    word: 82, camA: [-0.82, 1.44, 4.72], camB: [-0.58, 1.4, 4.46], lookA: [-0.02, 1.27, -0.9], lookB: [-0.08, 1.25, -0.86], fov: 71, roll: -0.018,
    sky: PAGI, fog: '#cfe4d8', mode: 'tenang',
    cows: [{coat: 'zebra', x: -0.66, z: -0.95, s: 1.02, ry: -0.43, tailAmp: 0.05, tailSpeed: 0.07, headDown: 0.78}],
    fly: [[2.3, 2.7, -2.8, 1, 0.4]],
    actors: [
      A('darmo', -1.02, 0.1, 'inspect', 'smile', {s: 1.08, act: 'inspect'}), // nunduk memeriksa sapi tenang -> presentasi
    ],
  },
  { // 8 IG NOBEL 2025 — papan utuh, semua tokoh utuh dalam frame
    word: 92, camA: [0.1, 1.5, 4.35], camB: [-0.05, 1.45, 4.05], lookA: [0, 1.38, -1.1], lookB: [-0.04, 1.36, -1.05], fov: 70, roll: -0.014,
    sky: GOLD, fog: '#f2c49a', mode: 'ignobel',
    cows: [],
    fly: [],
    actors: [
      A('peneliti', -0.58, 0.14, 'celebrate', 'proud', {s: 1.2, prop: 'piala', act: 'celebrate'}), // angkat piala sekali lalu tahan
      A('peneliti2', 0.6, 0.0, 'reach', 'proud', {s: 1.12, prop: 'medali', act: 'celebrate', phase: 6}),
      A('tetangga', 1.5, -1.55, 'laughPoint', 'laugh', {s: 1.0, act: 'laughPoint', flip: true}),
      A('darmo', -1.48, -1.2, 'celebrate', 'laugh', {s: 1.04, act: 'celebrate', phase: 12}),
    ],
  },
  { // 9 MANCEZ IPB — mantel melengkung dipasang, papan utuh, mahasiswi UTUH
    // dalam frame, lalat hanya di atas punggung (tak di bawah tali)
    word: 99, camA: [0.58, 1.54, 4.22], camB: [0.32, 1.49, 3.96], lookA: [-0.14, 1.32, -0.95], lookB: [-0.2, 1.3, -0.9], fov: 70, roll: 0.018,
    sky: DAY, fog: '#b8d0ec', mode: 'mancez',
    cows: [{coat: 'mantel', x: -0.9, z: -0.98, s: 0.92, ry: -0.4, headDown: 0.55, tailAmp: 0.18, tailSpeed: 0.12, dropStart: 1412}],
    fly: [[-0.75, 1.95, -1.1, 4, 0.5]],
    actors: [
      A('mahasiswa', 0.74, -0.22, 'install', 'proud', {s: 1.04, act: 'install'}), // memasang/mendorong mantel ke sapi
      A('mahasiswi', 1.62, -1.45, 'presentL', 'smile', {s: 0.96, act: 'present'}), // menunjuk mantel MANCEZ
    ],
  },
  { // 10 Cat pudar, baru enam ekor (5 latar terpisah + utama), larangan cat
    // rumah bebas ember/moncong, lalat jauh dari wajah Pak Darmo
    word: 110, camA: [-0.22, 2.5, 5.45], camB: [-0.38, 2.36, 5.12], lookA: [-0.02, 1.16, -1.25], lookB: [-0.08, 1.14, -1.2], fov: 72, roll: -0.02,
    sky: PAGI, fog: '#c4dcf0', mode: 'pudar',
    cows: [
      {coat: 'pudar', x: -1.05, z: -0.82, s: 0.92, ry: -0.38, headDown: -0.2, tailAmp: 0.45, tailSpeed: 0.32}, // mundur: celah kedalaman jelas dari jalur jalan Darmo di foreground
      // lima sapi latar DI DEPAN kandang (kandang digeser mundur khusus
      // adegan ini), baris jelas terpisah, cukup besar untuk terbaca
      ...([[-2.2, -2.95], [-1.1, -2.62], [0, -2.95], [1.1, -2.62], [2.2, -2.95]] as const).map(([x, z], i) => ({
        coat: (['hitam', 'cokelat', 'hitamgaris', 'pudar', 'hitam'] as Coat[])[i],
        x, z, s: 0.8, ry: -1.15, tailAmp: 0.36, phase: i + 1,
      })),
    ],
    fly: [[-0.75, 1.95, -1.15, 6, 0.45]],
    actors: [
      A('darmo', -1.3, 0.08, 'sadBow', 'sad', {s: 1.06, prop: 'kuasTurun', act: 'sadWalk'}), // sedih nunduk -> jalan pelan menyimpan kuas
    ],
  },
  { // 11 Bukan obat mahal tapi kostum zebra — botol kecil di peti kanan,
    // di atas zona caption; moncong utuh dalam frame
    word: 126, camA: [0.88, 1.44, 3.95], camB: [0.56, 1.39, 3.7], lookA: [-0.26, 1.32, -0.9], lookB: [-0.32, 1.3, -0.86], fov: 72, roll: -0.018,
    sky: GOLD, fog: '#f2c49a', mode: 'kostum',
    cows: [{coat: 'zebra', x: -0.88, z: -0.92, s: 1.08, ry: -0.4, tailAmp: 0.22, headDown: -0.5, stamp: true}],
    fly: [[-0.55, 2.1, -1.0, 4, 0.45]],
    actors: [
      A('darmo', -1.02, 0.0, 'present', 'proud', {s: 1.08, act: 'presentBeat'}), // beat gestur kostum zebra
    ],
  },
  { // 12 Penutup loop: sapi belang jalan, ketawa atau penasaran?
    word: 136, camA: [-0.88, 1.4, 3.92], camB: [-0.34, 1.36, 3.66], lookA: [-0.04, 1.32, -0.88], lookB: [-0.1, 1.3, -0.84], fov: 68, roll: -0.02,
    sky: GOLD, fog: '#f2c49a', mode: 'loop',
    cows: [{coat: 'zebra', x: -0.8, z: -0.95, s: 1.06, ry: -0.43, headDown: -0.25, tailAmp: 0.36, tailSpeed: 0.22, walk: true}],
    fly: [[-0.5, 2.05, -1.05, 3, 0.5]],
    actors: [
      A('darmo', -1.08, 0.02, 'walkWaveA', 'smile', {s: 1.1, act: 'walkWaveAsk'}), // jalan mengikuti sapi -> melambai bertanya
      A('tetangga', 1.22, -2.6, 'laughPoint', 'laugh', {s: 0.9, act: 'laughPoint', flip: true}),
      A('anak', 1.85, -3.3, 'waveAsk', 'open', {s: 0.82, act: 'waveAsk'}),
    ],
  },
];
export const SCENE_STARTS = SCENES.map((s) => Math.round(WORDS[s.word].s * FPS));

function buildScene(idx: number, frame: number, camPos: THREE.Vector3) {
  const sc = SCENES[idx];
  const g = new THREE.Group();
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(new THREE.Color(sc.fog), 17, 44);
  // langit hangat + matahari emas + awan
  plane(g, [0, 8, -15], 64, 28, skyTex(...sc.sky));
  // glow plane dihapus: alpha gelapnya jadi lingkaran hitam raksasa di shot dekat
  const disc = new THREE.Mesh(new THREE.CircleGeometry(1.35, 36), new THREE.MeshBasicMaterial({color: '#ffdfae'}));
  disc.position.set(-5.2, 4.6, -13.4); g.add(disc);
  ball(g, [-7.5, 0.9, -12.5], 3.4, '#5d8a5e', 0.42, true, 1.6, 0.5);
  ball(g, [7.8, 1.1, -12.8], 3.8, '#4c7a54', 0.4, true, 1.6, 0.5);
  for (const [cx, cy, cs] of [[3.8, 5.2, 1.2], [-1.5, 5.9, 0.9], [7.5, 4.4, 0.8], [-5.5, 4.9, 0.75], [0.8, 6.6, 0.7]] as const) {
    ball(g, [cx, cy, -13.8], 0.85 * cs, '#ffffff', 0.52, true, 1.7, 0.6);
    ball(g, [cx + 0.9 * cs, cy + 0.22 * cs, -13.8], 0.62 * cs, '#fff6ea', 0.55, true, 1.5, 0.6);
  }
  // tanah rumput + jalan tanah kampung
  const gtex = groundTex();
  gtex.wrapS = gtex.wrapT = THREE.RepeatWrapping; gtex.repeat.set(3, 2);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(42, 27), new THREE.MeshLambertMaterial({map: gtex}));
  ground.rotation.x = -Math.PI / 2; ground.position.set(0, 0, -4); g.add(ground);
  // jalan tanah SEMPIT miring, bergeser tiap adegan — bukan karpet kosong di foreground
  const pathSide = idx % 2 ? 1 : -1;
  const path = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 7), new THREE.MeshBasicMaterial({map: pathTex()}));
  path.rotation.x = -Math.PI / 2; path.rotation.z = pathSide * 0.16;
  path.position.set(pathSide * 0.8, 0.03, -2.2); g.add(path);
  // LOKASI BERGANTI mengikuti naskah (arahan bubub): halaman kampung ->
  // kandang -> area lab peneliti -> close-up lab -> top-down lab -> POV ->
  // halaman tenang -> panggung IG Nobel -> kampus IPB -> kandang ->
  // halaman kostum -> jalan kampung. Bukan satu pekarangan untuk semua.
  const v = idx % 3;
  const kampung = ['hook', 'tenang', 'kostum', 'loop'].includes(sc.mode);
  const kandangMode = ['lalat', 'pudar'].includes(sc.mode);
  const labMode = ['peneliti', 'hasil', 'garishitam'].includes(sc.mode);
  if (kampung) {
    kandang(g, (v - 1) * 1.1 - 1.6, -5.1, 6.4, 2.6);
    house(g, -4.9 - v * 0.4, -7.2, 3.8, '#e8d8b8', '#8e4a3a', 0.22);
    house(g, 5.2 + (2 - v) * 0.4, -7.4, 4.0, '#d8e2ee', '#5c4a6e', -0.22);
    house(g, (v - 1) * 1.8 + 1.8, -9.4, 4.6, '#f0e0c0', '#7a3b2e');
    bananaTree(g, -4.2, -3.2, 1.0); bananaTree(g, 4.4, -3.0, 0.95);
    coconutTree(g, 5.1, -4.8, 1.05, -0.18); mangoTree(g, -4.0, -4.0, 1.1);
    if (sc.mode === 'loop') { // jalan kampung: jemuran + motor + warung kecil
      clothesline(g, 3.5, -4.6, -0.25); clothesline(g, -3.8, -4.9, 0.3);
      motorbike(g, 2.9, -3.1, -0.7, '#c0392b'); motorbike(g, -3.2, -3.4, 0.8, '#2e6fb7');
      const road = new THREE.Mesh(new THREE.PlaneGeometry(9, 1.7), new THREE.MeshBasicMaterial({map: pathTex()}));
      road.rotation.x = -Math.PI / 2; road.rotation.z = 0.1; road.position.set(0, 0.035, 0.55); g.add(road);
    }
    if (sc.mode === 'hook' || sc.mode === 'kostum') {
      cable(g, [[-3.4, 3.55, -2.9], [0, 3.18, -3.05], [3.4, 3.55, -2.9]], '#5c4a38', 0.016);
      const flagCols = ['#e4572e', '#ffd84a', '#2e8b6e', '#7fb3d5', '#e88bb0'];
      for (let i = 0; i < 11; i++) {
        const fx = -3.05 + i * 0.61, fy = 3.47 - Math.sin((i / 10) * Math.PI) * 0.34;
        box(g, [fx, fy - 0.17, -2.97], [0.34, 0.36, 0.03], flagCols[i % 5],
          [0, 0, Math.sin(frame * 0.09 + i * 1.4) * 0.14], undefined, false);
      }
    }
    pagarBambu(g, -2.92, -3.1, -2.92, 1.5); pagarBambu(g, 2.92, -3.1, 2.92, 1.5);
    hayBale(g, -2.35, -2.0, 0.9, 0.5); hayBale(g, 2.4, -2.35, 0.85, 0.9);
    karung(g, 2.2, -1.5, '#d9c49a', 'PAKAN'); karung(g, -2.4, -1.2, '#b8c49a', 'DEDAK');
    ember3d(g, 1.95, -0.65, '#7fd4ff');
    fgTufts(g, idx * 1.7);
  } else if (kandangMode) {
    // di DALAM/depan kandang: atap jerami besar mengisi atas frame, tiang dekat
    kandang(g, 0, sc.mode === 'pudar' ? -4.75 : -3.55, 8.6, 3.0);
    bananaTree(g, -4.9, -2.6, 0.95); mangoTree(g, 4.9, -2.8, 1.0);
    hayBale(g, -2.45, -1.7, 1.05, 0.5); hayBale(g, 2.5, -2.1, 0.95, -0.3); hayBale(g, -2.6, -2.8, 0.8, 0.9);
    karung(g, 2.12, -1.25, '#d9c49a', 'PAKAN'); karung(g, -2.02, -0.95, '#c9a86a', 'JAGUNG');
    palung(g, 2.55, -3.0, -0.2); palung(g, -2.6, -3.1, 0.25);
    pagarBambu(g, -3.05, -2.6, -3.05, 1.4); pagarBambu(g, 3.05, -2.6, 3.05, 1.4);
    fgTufts(g, idx * 2.3);
  } else if (labMode) {
    slab(g, '#cfd6cf', '#9aa69c'); // lantai beton area riset
    labBuilding(g, 'LAB RISET');
    if (sc.mode === 'peneliti') {
      penRails(g, [-2.45, -0.82, 0.82, 2.45], -2.55);
      penRails(g, [-2.45, -0.82, 0.82, 2.45], -3.85);
      for (let i = 0; i < 6; i++) { // nomor kandang kecil di rel depan tiap sapi
        const fx = [-1.62, 0, 1.62][i % 3], fz = i < 3 ? -1.92 : -3.22;
        plane(g, [fx, 0.98, fz], 0.3, 0.3, boardTex(`nomor-${i + 1}`, [[String(i + 1), 190, '#1e3a6e']], '#fff6dd', '#2e6fb7'));
      }
    }
    if (sc.mode === 'hasil') signBoard(g, 0.52, -2.75, 1.18, barTex(), -0.08, 1.94);
    if (sc.mode === 'garishitam') penRails(g, [-2.3, 0.35], -1.05);
    ember3d(g, -2.2, -0.7, '#7fd4ff', 0.9);
    karung(g, 2.45, -2.2, '#d9c49a', 'PAKAN');
  } else if (sc.mode === 'pov') {
    // POV lalat: langit emas + pagar jauh saja, flank sapi mendominasi
    pagarBambu(g, -3.4, -3.6, 3.4, -3.6, 0.9);
    bananaTree(g, -4.6, -3.4, 1.05); coconutTree(g, 4.9, -4.2, 1.1, -0.2);
    fgTufts(g, 5.1);
  } else if (sc.mode === 'ignobel') {
    stageSet(g);
  } else if (sc.mode === 'mancez') {
    slab(g, '#d8cfb8', '#b3a582'); // pelataran kampus
    campusBuilding(g);
    mangoTree(g, -4.4, -3.2, 1.05); bananaTree(g, 4.6, -3.0, 0.9);
    ember3d(g, 1.18, -0.62, '#2e8b6e', 0.95); // ember UTUH dalam frame, bebas kaki mahasiswa
    karung(g, -2.45, -1.5, '#d9c49a', 'PAKAN');
    fgTufts(g, 3.3);
  }
  if (sc.mode === 'lalat') palung(g, 1.0, -0.5, -0.42); // tepat di bawah moncong menunduk
  if (sc.mode === 'tenang') palung(g, 0.6, -0.12, -0.42);
  if (sc.mode === 'hook' || sc.mode === 'loop') ember3d(g, -1.42, -0.6, '#1c1410', 1.0);
  // SEMUA papan dipusatkan & utuh terbaca; papan kecil bersaing dihapus
  if (sc.mode === 'peneliti') signBoard(g, 0, -4.95, 1.95, tallyTex(), 0, 2.3); // di belakang dua baris sapi, tak menutupi ekor mana pun
  if (sc.mode === 'garishitam') {
    signBoard(g, 0.95, -3.0, 1.42, boardTex('bukanbau', [['BUKAN BAU', 118, '#c0392b'], ['TAPI POLA!', 128, '#241726']]), 0.08, 2.35);
  }
  if (sc.mode === 'ignobel') {
    signBoard(g, 0.1, -2.9, 2.3, boardTex('ignobel', [['IG NOBEL', 150, '#b8862e'], ['2025', 176, '#c0392b']], '#fff6dd', '#b8862e'), 0, 2.4);
    for (let i = 0; i < 26; i++) { // confetti jatuh
      const ph = (frame * 0.012 + i / 26) % 1;
      plane(g, [-2.8 + (i * 47 % 56) / 10, 3.4 - ph * 3.1, -1.6 + (i % 4) * 0.4], 0.13, 0.09,
        canvasTex(`conf-${i % 4}`, 32, 24, (c) => { c.fillStyle = ['#ffd84a', '#e88bb0', '#7fb3d5', '#5da868'][i % 4]; c.fillRect(0, 0, 32, 24); }),
        [frame * 0.06 + i, i * 1.3, frame * 0.04]);
    }
    for (let i = 0; i < 5; i++) plane(g, [-2.35 + i * 1.18, 3.52 + Math.sin(frame * 0.09 + i * 1.8) * 0.09, -1.7], 0.28, 0.28, sparkTex(), [0, 0, frame * 0.03 + i]);
  }
  if (sc.mode === 'mancez') signBoard(g, 0.85, -3.4, 1.55, boardTex('mancez', [['MANCEZ', 168, '#1e3a6e'], ['MANTEL ZEBRA · IPB', 66, '#c0392b']], '#fff6dd', '#1e3a6e'), -0.06, 2.55);
  if (sc.mode === 'pudar') {
    signBoard(g, 1.32, -1.95, 1.42, boardTex('enam', [['PUNYA DARMO', 92, '#241726'], ['BARU 6 EKOR', 108, '#c0392b']]), 0.06, 1.72); // klarifikasi: bukan 6 sapi riset
    // kaleng cat rumah + tanda larang UTUH di atas peti kanan: di atas
    // zona caption, jauh dari moncong, label besar terbaca.
    box(g, [1.02, 0.2, -0.5], [0.72, 0.4, 0.6], '#ffffff', [0, -0.12, 0], plankTex('#a87c50', '#8a6238'));
    cyl(g, [1.02, 0.78, -0.5], 0.34, 0.72, '#c9ccd6', [0, 0, 0], 20, 0.34);
    cyl(g, [1.02, 1.16, -0.5], 0.32, 0.05, '#8a93a8', [0, 0, 0], 20);
    plane(g, [1.02, 0.84, -0.145], 0.62, 0.42, boardTex('catrumah', [['CAT', 150, '#2e6fb7'], ['RUMAH', 130, '#c0392b']], '#ffffff', '#2e6fb7'));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.042, 10, 36), mat('#c0392b', undefined, true));
    ring.position.set(1.02, 0.86, -0.08); g.add(ring);
    box(g, [1.02, 0.86, -0.07], [0.76, 0.042, 0.04], '#c0392b', [0, 0, -0.78], undefined, false);
    shadowBlob(g, 1.02, -0.5, 0.55);
  }
  if (sc.mode === 'kostum') {
    // botol obat KECIL di atas peti kanan + papan MAHAL — seluruhnya di
    // atas zona caption (69%), tak bersaing dengan teks.
    box(g, [1.38, 0.26, -0.9], [0.62, 0.52, 0.54], '#ffffff', [0, -0.15, 0], plankTex('#a87c50', '#8a6238'));
    cyl(g, [1.28, 0.74, -0.87], 0.125, 0.44, '#b8862e', [0, 0, 0], 16, 0.125);
    cyl(g, [1.28, 1.02, -0.87], 0.065, 0.13, '#8e5a1e', [0, 0, 0], 12);
    plane(g, [1.28, 0.75, -0.735], 0.2, 0.23, boardTex('obat', [['OBAT', 130, '#8e5a1e']], '#fff6dd', '#b8862e'));
    cyl(g, [1.66, 0.7, -0.98], 0.026, 0.86, '#6e4a2a', [0, 0, 0.08], 8); // tiang papan MAHAL
    plane(g, [1.66, 1.24, -0.94], 0.54, 0.31, boardTex('mahal', [['MAHAL!', 128, '#c0392b']], '#fff6dd', '#c0392b'), [0, -0.18, -0.08]);
    shadowBlob(g, 1.38, -0.9, 0.5);
    for (let i = 0; i < 6; i++) plane(g, [-0.8 + i * 0.5, 2.6 + Math.sin(frame * 0.1 + i * 2.2) * 0.1, -0.7], 0.3, 0.3, sparkTex(), [0, 0, frame * 0.04 + i * 1.4]);
  }
  if (sc.mode === 'tenang') {
    for (let i = 0; i < 5; i++) { // hati melayang, sapi santai
      const ph = (frame * 0.009 + i / 5) % 1;
      plane(g, [-1.1 + i * 0.55 + Math.sin(frame * 0.07 + i * 2) * 0.12, 1.95 + ph * 0.95, -0.75], 0.3, 0.3, heartTex(), [0, 0, Math.sin(frame * 0.08 + i) * 0.18], 1 - ph * 0.6);
    }
  }
  if (sc.mode === 'lalat') { // keringat gelisah di sekitar sapi
    for (let i = 0; i < 7; i++) {
      const ph = (frame * 0.035 + i / 7) % 1;
      ball(g, [-0.52 + Math.sin(i * 2.4) * 0.8, 2.1 - ph * 0.8, -0.7], 0.045, '#7fd4ff', 1.5, true);
    }
  }
  // sapi + lalat
  for (const c of sc.cows) cow(g, c, frame);
  for (const [cx, cy, cz, n, spread] of sc.fly) flies(g, cx, cy, cz, n, frame, spread, n >= 10 ? 1.55 : 1.2);
  if (sc.mode === 'garishitam') { // tanda X merah di depan rusuk sapi (jarak aman dari badan)
    box(g, [-0.98, 1.28, 0.08], [1.9, 0.19, 0.06], '#e0332a', [0, -0.08, 0.68], undefined, false);
    box(g, [-0.98, 1.28, 0.11], [1.9, 0.19, 0.06], '#e0332a', [0, -0.08, -0.68], undefined, false);
  }
  if (sc.mode === 'pov') {
    // Lalat raksasa BENAR-BENAR mencoba mendarat: siklus 150 frame —
    // turun mendekati punggung belang (kaki nyaris menyentuh garis punggung),
    // ragu/oleng di titik terendah, lalu naik lagi menjauh. Tak pernah
    // menembus badan (z foreground, celah layar kecil di titik terendah).
    const local = frame - SCENE_STARTS[idx];
    const u = (local % 150) / 150;
    // keyframe [u, x, y, rotZ]: turun -> ragu -> kabur naik -> kembali
    // Titik terendah pusat lalat y=2.03 di z foreground 0.08 (flank sapi
    // di z~-0.5): kaki terproyeksi nyaris menyentuh garis punggung belang
    // dengan celah layar kecil yang terlihat — ragu, gagal mendarat,
    // tanpa menembus badan (terverifikasi di strip gerak).
    const keys: [number, number, number, number][] = [
      [0.0, -1.14, 2.92, -0.25], [0.16, -0.98, 2.52, -0.5],
      [0.3, -0.76, 2.14, -0.55], [0.4, -0.64, 2.03, -0.08],
      [0.48, -0.68, 2.12, 0.38], [0.62, -1.0, 2.72, 0.52],
      [0.8, -1.16, 2.96, 0.1], [1.0, -1.14, 2.92, -0.25],
    ];
    let fx = keys[0][1], fy = keys[0][2], frz = keys[0][3];
    for (let i = 0; i < keys.length - 1; i++) {
      const [u0, x0, y0, r0] = keys[i], [u1, x1, y1, r1] = keys[i + 1];
      if (u >= u0 && u <= u1) {
        const t = smooth((u - u0) / (u1 - u0));
        fx = lerp(x0, x1, t); fy = lerp(y0, y1, t); frz = lerp(r0, r1, t);
        break;
      }
    }
    const hesitate = u > 0.3 && u < 0.54 ? Math.sin(frame * 0.55) * 0.09 : 0;
    flyOne(g, [fx + 0.18, fy + Math.sin(frame * 0.16) * 0.018, 0.08], 2.85,
      -0.3 + Math.sin(frame * 0.05) * 0.3, frz + hesitate, frame, 3);
    // jejak putus-putus: jalur turun ke punggung lalu berbelok naik (gagal)
    const trail: [number, number][] = [
      [-1.34, 3.02], [-1.14, 2.68], [-0.94, 2.3], [-0.76, 2.02],
      [-0.64, 1.86], [-0.72, 2.16], [-0.96, 2.64], [-1.2, 2.96],
    ];
    trail.forEach(([tx, ty], i) => {
      ball(g, [tx, ty, -0.18], 0.04, i === 4 ? '#ffd84a' : '#ffffff', 1, true);
    });
    // tanda tanya muncul saat ragu di titik terendah
    const qShow = u > 0.26 && u < 0.6 ? 1 : 0.25;
    plane(g, [fx + 0.13, fy + 0.42, 0.16], 0.4, 0.4,
      canvasTex('qmark', 160, 160, (c) => { c.fillStyle = '#ffd84a'; c.strokeStyle = INK; c.lineWidth = 6; c.font = '800 128px "Baloo 2", sans-serif'; c.textAlign = 'center'; c.fillText('?', 80, 128); c.strokeText('?', 80, 128); }),
      [0, 0, Math.sin(frame * 0.12) * 0.2], qShow);
    // landasan mini di tanah kanan bawah, utuh di atas tepi bawah frame
    const rw = new THREE.Group(); rw.position.set(0.3, 0.04, 0.02); rw.rotation.y = -0.26;
    box(rw, [0, 0, 0], [1.45, 0.07, 0.52], '#33304a');
    for (let i = 0; i < 4; i++) box(rw, [-0.52 + i * 0.36, 0.045, 0], [0.19, 0.02, 0.08], '#ffffff', [0, 0, 0], undefined, false);
    box(rw, [0, 0.045, 0.21], [1.45, 0.02, 0.05], '#ffd84a', [0, 0, 0], undefined, false);
    box(rw, [0, 0.045, -0.21], [1.45, 0.02, 0.05], '#ffd84a', [0, 0, 0], undefined, false);
    plane(rw, [0, 0.15, 0.31], 0.82, 0.22, boardTex('landasan', [['LANDASAN', 118, '#ffd84a']], '#33304a', '#ffd84a'), [-0.5, 0, 0]);
    g.add(rw); shadowBlob(g, 0.3, 0.02, 0.75, 1.4);
  }
  // aktor bean-head (billboard, kaki menapak, bayangan kontak mengikuti posisi)
  const localF = frame - SCENE_STARTS[idx];
  for (const a of sc.actors) {
    const h = 1.78 * (a.s ?? 1);
    const ph = a.phase ?? 0;
    const local = Math.max(0, localF);
    const pulse = (st: number, len: number) =>
      local > st && local < st + len ? Math.sin(Math.PI * (local - st) / len) : 0;
    const ease = (st: number, len: number) => smooth((local - st) / len);
    const alt = (pa: Pose, pb: Pose, period: number): Pose =>
      Math.floor(local / period) % 2 ? pb : pa;
    // AKSI CERITA dimainkan per fase (arahan bubub 2026-12-14): TIDAK ada
    // bounce/joget bawaan. dy hanya untuk langkah jalan / kaget sekali;
    // selebihnya kaki menapak, gerakan dari pose tangan-kaki-kepala + posisi.
    let poseNow: Pose = a.pose;
    let exprNow: Expr = a.expr;
    let dx = 0, dz = 0, dy = 0, tilt = 0, squash = 1;
    switch (a.act) {
      case 'paint': // mengecat: badan condong mengikuti sapuan kuas, kaki diam
        dx = Math.sin(local * 0.16) * 0.035; tilt = Math.sin(local * 0.16) * 0.035; break;
      case 'laughPoint': // ketawa menunjuk: bahu bergetar kecil, TANPA loncat
        tilt = Math.sin(local * 0.5 + ph) * 0.016; dx = Math.sin(local * 0.5 + ph) * 0.006; break;
      case 'coverReach': // kaget tutup wajah (lompat kaget sekali) -> angkat tangan penasaran, tahan
        poseNow = local < 42 ? 'cover' : 'reach';
        dy = pulse(2, 18) * 0.045;
        tilt = local < 42 ? -0.03 : Math.sin(local * 0.18) * 0.02; break;
      case 'swatBack': // menepis lalat bergantian atas/melintang, lalu melangkah mundur, menepis lagi
        if (local < 64) {
          poseNow = alt('swat', 'swatLow', 16);
          dx = ease(0, 64) * 0.04; dz = -ease(0, 64) * 0.06;
          tilt = Math.sin(local * 0.196) * 0.055;
        } else if (local < 150) {
          poseNow = alt('walkSwatA', 'walkSwatB', 13);
          dx = 0.04 + ease(64, 86) * 0.08; dz = -0.06 - ease(64, 86) * 0.1;
          dy = Math.abs(Math.sin(local * 0.24)) * 0.018; tilt = Math.sin(local * 0.24) * 0.025;
        } else {
          poseNow = alt('swat', 'swatLow', 16); dx = 0.12; dz = -0.16;
          tilt = Math.sin(local * 0.196) * 0.055;
        } break;
      case 'count': { // melangkah menyusuri baris sapi, berhenti menunjuk + angguk tiap hitungan
        const seg = Math.min(2, Math.floor(local / 62));
        const targets = [0, 0.24, 0.48];
        dx = lerp(seg === 0 ? 0 : targets[seg - 1], targets[seg], ease(seg * 62, 16));
        poseNow = local % 62 < 16 && local > 4 ? alt('walkA', 'walkB', 8) : 'count';
        dy = poseNow.startsWith('walk') ? Math.abs(Math.sin(local * 0.39)) * 0.012 : 0;
        tilt = pulse(seg * 62 + 20, 22) * 0.045; break;
      }
      case 'note': // mencatat sambil nunduk, lalu angkat clipboard mempresentasikan
        poseNow = local < 150 ? 'note' : 'present';
        tilt = local < 150 ? Math.sin(local * 0.3) * 0.012 + pulse(46, 26) * 0.03 : -0.015; break;
      case 'present': { // angkat tangan presentasi SEKALI lalu tahan + angguk
        const dir = a.pose === 'presentL' ? -1 : 1;
        dx = dir * ease(4, 20) * 0.04;
        tilt = lerp(0.05, -0.015, ease(4, 20)) + pulse(32, 26) * 0.035 + pulse(98, 26) * 0.03; break;
      }
      case 'presentBeat': { // gestur mengikuti beat kata, bukan pose-hold:
        // tunjuk grafik/atas -> tunjuk sapi -> dua telapak turun -> present+angguk -> jempol
        const dir = a.pose === 'presentL' ? -1 : 1; // arah sapi dari aktor
        const beat = Math.min(5, Math.floor(local / 24));
        const poses: Pose[] = [dir < 0 ? 'reach' : 'count', dir < 0 ? 'presentL' : 'present',
          'presentDown', dir < 0 ? 'presentL' : 'present', 'thumbs', dir < 0 ? 'presentL' : 'present'];
        poseNow = poses[beat];
        const steps = [0, 0.07, 0.03, 0.09, 0.05, 0.09];
        const from = beat === 0 ? 0 : steps[beat - 1];
        dz = lerp(from, steps[beat], ease(beat * 24, 12)); // langkah kecil ke kamera antar-beat (menjauhi moncong sapi)
        tilt = pulse(beat * 24 + 8, 18) * 0.04 + (beat >= 3 ? pulse(beat * 24 + 14, 16) * 0.03 : 0); // angguk tiap beat
        exprNow = beat === 1 || beat === 2 ? 'open' : 'proud';
        break;
      }
      case 'shrugOnce': // menunjuk sapi -> shrug SEKALI tahan -> nunduk geleng-geleng
        if (local < 52) { poseNow = 'count'; tilt = pulse(14, 24) * 0.04; }
        else if (local < 118) { poseNow = 'shrug'; dx = ease(52, 20) * 0.06; tilt = lerp(0.04, 0, ease(52, 18)); }
        else { poseNow = 'bow'; dx = 0.06; tilt = Math.sin((local - 118) * 0.35) * 0.04 * Math.max(0, 1 - (local - 118) / 60); }
        break;
      case 'inspect': // berdiri -> condong -> JONGKOK nunduk telapak di flank -> tepuk 2x -> bangkit -> presentasi angguk
        if (local < 16) { poseNow = 'present'; exprNow = 'smile'; }
        else if (local < 34) {
          poseNow = 'inspect'; exprNow = 'smile';
          const t = ease(16, 18); squash = lerp(1, 0.93, t); dx = t * 0.2; dz = -t * 0.08; tilt = t * 0.025;
        } else if (local < 78) {
          poseNow = local < 50 ? 'inspectDeep' : local < 60 ? 'inspectPat' : local < 68 ? 'inspectDeep' : 'inspectPat';
          exprNow = 'open';
          squash = lerp(0.93, 0.87, ease(34, 14)); dx = 0.2; dz = -0.08;
          tilt = 0.03 + pulse(52, 14) * 0.015 + pulse(70, 14) * 0.015; // ikut menekan saat menepuk flank
        } else if (local < 96) {
          poseNow = 'inspect'; exprNow = 'smile';
          const t = ease(78, 18); squash = lerp(0.87, 0.97, t); dx = lerp(0.2, 0.08, t); dz = lerp(-0.08, -0.03, t); tilt = (1 - t) * 0.02;
        } else {
          poseNow = 'present'; exprNow = 'proud';
          squash = lerp(0.97, 1, ease(96, 10)); dx = 0.08; dz = -0.03;
          tilt = pulse(100, 20) * 0.04; // angguk penutup
        } break;
      case 'celebrate': // angkat tangan/piala SEKALI (antisipasi jongkok kecil) lalu TAHAN, bukan joget
        poseNow = local < ph + 8 ? 'present' : a.pose;
        squash = 1 - 0.05 * pulse(ph, 14) + 0.02 * pulse(ph + 14, 18);
        tilt = lerp(0.03, -0.02, ease(ph + 8, 18)); break;
      case 'install': // mendorong/memasang mantel ke sapi, lalu menunjuk hasilnya
        if (local < 150) {
          poseNow = 'install';
          dx = -0.02 - Math.sin(local * 0.11) * 0.055;
          tilt = Math.sin(local * 0.11) * 0.03;
          squash = 1 - 0.02 * (0.5 + 0.5 * Math.sin(local * 0.11));
        } else { poseNow = 'presentL'; dx = -0.02; tilt = pulse(158, 26) * 0.03; }
        break;
      case 'sadWalk': // sedih nunduk, lalu jalan lunglai KE KAMERA-KIRI menjauhi
        // sapi (foreground terus, celah layar+kedalaman jelas, TAK PERNAH
        // melintasi bahu/leher sapi), berhenti nunduk di kiri frame.
        if (local < 64) { poseNow = 'sadBow'; tilt = pulse(10, 44) * 0.03; }
        else if (local < 184) {
          poseNow = alt('sadWalkA', 'sadWalkB', 17);
          const t = ease(64, 120);
          dx = -0.36 * t; dz = 0.52 * t;
          dy = Math.abs(Math.sin((local - 64) * 0.185)) * 0.012;
          tilt = Math.sin((local - 64) * 0.185) * 0.018;
        } else {
          poseNow = 'sadBow'; dx = -0.36; dz = 0.52;
          tilt = pulse(190, 30) * 0.03; // berhenti, nunduk sekali lagi
        } break;
      case 'walkWaveAsk': { // melangkah berpindah TERUS sambil tangan lambai
        // berosilasi in-out tiap langkah (pose A/B), mendekat ke kamera
        poseNow = alt('walkWaveA', 'walkWaveB', 10);
        const t = clamp01(local / 132);
        dx = 0.8 * (0.82 * t + 0.18 * smooth(t)); dz = 0.3 * t;
        dy = Math.abs(Math.sin(local * 0.314)) * 0.02;
        tilt = Math.sin(local * 0.314) * 0.025;
        exprNow = local > 96 ? 'open' : 'smile'; // "ketawa atau penasaran?"
        break;
      }
      case 'waveAsk': // melambai bertanya berosilasi, berat badan bergeser
        poseNow = Math.floor((local + ph) / 11) % 2 ? 'waveAskB' : 'waveAsk';
        tilt = Math.sin(local * 0.286 + ph) * 0.03; break;
      default: // napas halus saja, kaki tetap menapak
        tilt = Math.sin(local * 0.05 + ph) * 0.012;
    }
    shadowBlob(g, a.x + dx, a.z + dz, 0.42 * (a.s ?? 1) * (2 - squash));
    const card = plane(g, [a.x + dx, h * squash / 2 + dy, a.z + dz], h * 0.625, h,
      charTex(a.char, poseNow, exprNow, a.brushAnim ? undefined : a.prop));
    card.rotation.order = 'YXZ';
    card.rotation.y = Math.atan2(camPos.x - (a.x + dx), camPos.z - (a.z + dz));
    card.rotation.z = tilt;
    card.scale.y = squash;
    if (a.flip) card.scale.x = -1;
    if (a.brushAnim) {
      // KUAS MENYENTUH FLANK: ujung cat menempel permukaan rusuk (z -0.3,
      // flank di z ~-0.42) dan menyapu busur di atasnya; sapuan cat basah
      // memanjang DARI ujung kuas mengikuti arah sapuan, memanjang saat
      // kuas bergerak turun-kanan, glossy agar terbaca di atas belang hitam
      // maupun putih.
      const sweep = Math.sin(local * 0.16);
      const handX = a.x + dx + h * 0.186, handY = dy + h * 0.466;
      const rot = -0.55 + sweep * 0.38;
      const tipLen = 0.86;
      const tipX = handX + Math.sin(-rot) * tipLen;
      const tipY = handY + Math.cos(rot) * tipLen;
      const bg = new THREE.Group();
      bg.position.set(handX, handY, 0.04);
      bg.rotation.order = 'YXZ';
      bg.rotation.y = card.rotation.y;
      bg.rotation.z = rot;
      const brushTex = canvasTex('kuas-anim', 160, 512, (c) => {
        c.lineJoin = 'round';
        c.fillStyle = '#b07a45'; c.strokeStyle = INK; c.lineWidth = 10;
        rr(c, 58, 250, 44, 240, 16); c.fill(); c.stroke();
        c.fillStyle = '#c9ccd6'; rr(c, 46, 168, 68, 92, 10); c.fill(); c.stroke();
        c.fillStyle = '#1c1410';
        c.beginPath(); c.moveTo(46, 172); c.lineTo(114, 172); c.lineTo(96, 44);
        c.quadraticCurveTo(80, 16, 64, 44); c.closePath(); c.fill(); c.stroke();
        c.fillStyle = 'rgba(255,255,255,0.35)'; c.beginPath(); c.ellipse(72, 96, 9, 34, 0.15, 0, 7); c.fill();
      });
      plane(bg, [0, 0.28, 0], 0.4, 1.16, brushTex); // genggaman tepat di pivot tangan
      g.add(bg);
      const strokeTex = canvasTex('sapuan-cat', 448, 192, (c) => {
        // sapuan basah berbentuk GARIS meruncing (bukan oval): pita hitam
        // tipis mengikuti arah kuas + kilau sempit + tetesan kecil
        c.fillStyle = 'rgba(20,14,12,0.97)';
        c.beginPath(); c.moveTo(16, 100);
        c.quadraticCurveTo(160, 62, 320, 74); c.quadraticCurveTo(405, 80, 434, 92);
        c.quadraticCurveTo(400, 104, 300, 112); c.quadraticCurveTo(150, 122, 16, 100);
        c.fill();
        c.fillStyle = 'rgba(255,255,255,0.55)';
        c.beginPath(); c.ellipse(215, 84, 105, 6, -0.03, 0, 7); c.fill();
        c.fillStyle = 'rgba(20,14,12,0.9)';
        for (const [dx2, dy2, r2] of [[130, 128, 6], [255, 132, 5], [355, 120, 5]] as const) {
          c.beginPath(); c.ellipse(dx2, dy2, r2 * 0.7, r2 * 1.5, 0, 0, 7); c.fill();
        }
      });
      const phase = sweep * 0.5 + 0.5; // 0 di kiri-atas, 1 di kanan-bawah
      const strokeLen = 0.5 + phase * 0.4;
      // garis belang basah vertikal: ujung atas = titik kontak ujung kuas,
      // memanjang ke bawah flank saat kuas menyapu turun
      const stroke = plane(g, [tipX - 0.03, tipY - strokeLen * 0.42, 0.14],
        strokeLen, 0.3, strokeTex, [0, -0.14, 1.26 + sweep * 0.12]);
      stroke.material = (stroke.material as THREE.MeshBasicMaterial).clone();
      (stroke.material as THREE.MeshBasicMaterial).opacity = 0.97;
      // gumpalan cat basah tepat di titik kontak ujung kuas
      ball(g, [tipX, tipY, 0.08], 0.07, '#14100e', 0.8, true, 1.3, 0.6);
    }
  }
  for (let i = 0; i < 4; i++) { // batu pijakan kecil jarang, posisi bergeser per adegan
    const sx = -1.05 + ((i * 61 + idx * 37) % 21) / 10, sz = 0.55 - (i % 2) * 0.4;
    ball(g, [sx, 0.025, sz], 0.09 + (i % 3) * 0.025, i % 2 ? '#b8a88e' : '#9a8a7a', 0.32, false, 1.25, 0.9);
  }
  // god rays emas
  for (let i = 0; i < 3; i++) {
    const ray = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 9),
      new THREE.MeshBasicMaterial({color: 0xffd9a8, transparent: true, opacity: 0.09 - i * 0.022, depthWrite: false, side: THREE.DoubleSide}));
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
  // CUTAWAY di dalam tahanan panjang: shot berganti tiap ~2,4 dtk (cut bersih),
  // kamera bergerak di dalam shot — durasi VO Bram apa adanya, tak dipercepat.
  const shotLen = 72;
  const loc = Math.max(0, local); // frame 0/cover sebelum kata pertama
  const shot = Math.floor(loc / shotLen) % 4;
  const st = clamp01((loc % shotLen) / shotLen);
  const e = smooth(Math.min(1, st * 1.25));
  const off: [number, number, number, number, number][] = [
    // [camX, camY, camZ, lookX, lookY] — tiap beat gambar BERBEDA:
    [0, 0, 0, 0, 0],                    // framing utama adegan
    [0.14, 0.62, -0.12, 0.02, -0.16],   // top-down / dari atas
    [-0.3, -0.1, -0.42, -0.18, -0.03],  // close-up rendah ke aksi kiri
    [0.42, 0.05, -0.22, 0.24, 0.0],     // side-tracking dari kanan
  ];
  const o = off[shot];
  const drift = (e - 0.5) * (shot === 3 ? -0.34 : 0.14); // tracking menyamping terbaca
  const camPos = new THREE.Vector3(
    lerp(sc.camA[0], sc.camB[0], t) + o[0] + drift,
    lerp(sc.camA[1], sc.camB[1], t) + o[1] - 0.22,
    lerp(sc.camA[2], sc.camB[2], t) + o[2] - 0.18 - e * 0.1); // DEKAT: subjek dominan, kaki rendah di frame
  const look = new THREE.Vector3(
    lerp(sc.lookA[0], sc.lookB[0], t) + o[3] + drift * 0.55,
    lerp(sc.lookA[1], sc.lookB[1], t) + o[4] + 0.04,
    lerp(sc.lookA[2], sc.lookB[2], t));
  const cam = new THREE.PerspectiveCamera(sc.fov, 1080 / 1920, 0.1, 80);
  cam.position.copy(camPos); cam.lookAt(look); cam.rotateZ(sc.roll);
  renderer.render(buildScene(idx, frame, camPos), cam);
}

// ---------- captions (1-3 kata, kata terucap kuning, ~63%) ----------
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
  // font mengecil untuk frasa panjang + jarak antar kata lebar & tetap:
  // dua kata panjang TIDAK PERNAH menyatu (tanpa transform scale).
  const fontSize = Math.max(58, Math.min(92, Math.floor(920 / (chars * 0.6))));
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
    <div style={{position: 'absolute', top: 0, left: 0, right: 0, paddingTop: cover ? 118 : 82, opacity: fade,
      background: 'linear-gradient(rgba(20,10,24,0.55), rgba(20,10,24,0))', textAlign: 'center'}}>
      <div style={{transform: `rotate(-3deg) scale(${pop})`, fontFamily: '"Baloo 2", sans-serif', fontWeight: 800, lineHeight: 0.98}}>
        <div style={{fontSize: cover ? 196 : 172, color: '#ffffff', WebkitTextStroke: `14px ${INK}`, paintOrder: 'stroke fill', textShadow: `0 12px 0 ${INK}`}}>SAPI</div>
        <div style={{fontSize: cover ? 196 : 172, color: '#ffd84a', WebkitTextStroke: `14px ${INK}`, paintOrder: 'stroke fill', textShadow: `0 12px 0 ${INK}`}}>ZEBRA?!</div>
      </div>
    </div>
  );
};
const BigStat: React.FC<{frame: number}> = ({frame}) => {
  const s4 = SCENE_STARTS[3], s5 = SCENE_STARTS[4];
  if (frame < s4 + 8 || frame > s5 - 6) return null;
  const pop = 0.7 + 0.3 * smooth((frame - s4 - 8) / 10);
  return (
    <div style={{position: 'absolute', top: 96, left: 0, right: 0, textAlign: 'center',
      background: 'linear-gradient(rgba(20,10,24,0.5), rgba(20,10,24,0))', paddingBottom: 60}}>
      <div style={{transform: `rotate(-2deg) scale(${pop})`, fontFamily: '"Baloo 2", sans-serif', fontWeight: 800, lineHeight: 0.95}}>
        <div style={{fontSize: 230, color: '#ffd84a', WebkitTextStroke: `15px ${INK}`, paintOrder: 'stroke fill', textShadow: `0 12px 0 ${INK}`}}>-50%</div>
      </div>
    </div>
  );
};

export const SapiZebra: React.FC<{captions?: boolean; cover?: boolean}> = ({captions = true, cover = false}) => {
  const frame = useCurrentFrame();
  const canvasA = useRef<HTMLCanvasElement>(null);
  const canvasB = useRef<HTMLCanvasElement>(null);
  const renderers = useRef<{a?: THREE.WebGLRenderer; b?: THREE.WebGLRenderer}>({});
  const [handle] = React.useState(() => delayRender('sapi-frame'));
  useLayoutEffect(() => {
    const mk = (cv: HTMLCanvasElement | null, key: 'a' | 'b') => {
      if (!cv) return null;
      if (!renderers.current[key]) {
        const r = new THREE.WebGLRenderer({canvas: cv, antialias: true, preserveDrawingBuffer: true});
        r.setSize(1080, 1920, false); r.setPixelRatio(1);
        renderers.current[key] = r;
      }
      return renderers.current[key]!;
    };
    // CUT BERSIH antar-adegan & antar-shot — dissolve ghost dihapus total,
    // tidak ada lagi sapi transparan menembus orang/papan.
    mk(canvasA.current, 'a');
    const rb = mk(canvasB.current, 'b');
    if (rb) renderInto(rb, frame);
    if (canvasB.current) canvasB.current.style.opacity = '1';
    continueRender(handle);
  }, [frame, handle]);
  return (
    <AbsoluteFill style={{background: '#1c1420'}}>
      <canvas ref={canvasA} width={1080} height={1920} style={{position: 'absolute', inset: 0, width: '100%', height: '100%'}} />
      <canvas ref={canvasB} width={1080} height={1920} style={{position: 'absolute', inset: 0, width: '100%', height: '100%'}} />
      <div style={{position: 'absolute', inset: 0, pointerEvents: 'none',
        background: 'radial-gradient(ellipse at 50% 42%, rgba(255,190,120,0.10) 0%, rgba(0,0,0,0) 55%, rgba(30,14,24,0.34) 100%)'}} />
      <HookTitle frame={frame} cover={cover} />
      {!cover && <BigStat frame={frame} />}
      {captions && !cover && <Captions frame={frame} />}
    </AbsoluteFill>
  );
};
