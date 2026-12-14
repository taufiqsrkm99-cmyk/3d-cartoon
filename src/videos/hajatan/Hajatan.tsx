import React, {useLayoutEffect, useRef} from 'react';
import {AbsoluteFill, continueRender, delayRender, useCurrentFrame} from 'remotion';
import * as THREE from 'three';
import '@fontsource/baloo-2/800.css';
import wordsJson from './words.json';

// Hajatan Sarolangun — cartoon-3d-short-indo ORIGINAL (bean-head cards in a
// painted 3D world). words.json = timing SRT VO Bram asli (kibot_dedi.mp3,
// 64,13 dtk; ejaan dibetulkan: kibot/Dedi/bubar/razia/diundang, watermark
// TurboScribe dibuang). Tempo VO tidak diubah. World diper rapat 2026-12-14
// (foreground berisi, lampu hias menyala, tamu ramai, detail properti).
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
type Expr = 'smile' | 'open' | 'panic' | 'stern' | 'sad' | 'sleepy' | 'frozen' | 'annoyed';
type Pose = 'joget' | 'jogetL' | 'jogetR' | 'jogetDown' | 'play' | 'freeze' | 'hold' | 'wave' | 'handsup' | 'pack' | 'stand' | 'sit' | 'plug';
type CharSpec = {skin: string; body: string; accent: string; hair: string; kind: 'hair' | 'hijab' | 'peci' | 'cap' | 'veil' | 'sanggul'; pattern?: 'dots' | 'stripe' | 'pockets' | 'sash' | 'dress'};
const CHARS: Record<string, CharSpec> = {
  dedi:   {skin: '#f2c79b', body: '#0e7c86', accent: '#ffd84a', hair: '#1c1410', kind: 'hair', pattern: 'stripe'},
  bride:  {skin: '#f7d3ac', body: '#fff4e0', accent: '#d9a441', hair: '#241610', kind: 'veil', pattern: 'dress'},
  groom:  {skin: '#e8b98a', body: '#2e3a5c', accent: '#d9a441', hair: '#14100c', kind: 'peci', pattern: 'sash'},
  ibu1:   {skin: '#f2c79b', body: '#c94f7c', accent: '#ffd84a', hair: '#e88bb0', kind: 'hijab', pattern: 'dots'},
  ibu2:   {skin: '#e8b98a', body: '#e8a13a', accent: '#7a3b12', hair: '#f5d76e', kind: 'hijab', pattern: 'dots'},
  ibu3:   {skin: '#f7d3ac', body: '#6c4fa1', accent: '#ffd84a', hair: '#b79ce0', kind: 'hijab', pattern: 'stripe'},
  bapak:  {skin: '#d99e6a', body: '#7a4a21', accent: '#e8c98a', hair: '#14100c', kind: 'peci', pattern: 'dots'},
  satpol: {skin: '#e8b98a', body: '#5c6e46', accent: '#ffd84a', hair: '#2e3a24', kind: 'cap', pattern: 'pockets'},
  tetangga:{skin: '#f2c79b', body: '#7fb3d5', accent: '#ffffff', hair: '#1c1410', kind: 'hair', pattern: 'stripe'},
  anak:   {skin: '#f7d3ac', body: '#e4572e', accent: '#ffffff', hair: '#1c1410', kind: 'hair'},
  tamu:   {skin: '#e8b98a', body: '#3f7d4e', accent: '#ffd84a', hair: '#241610', kind: 'sanggul', pattern: 'dress'},
  ibu4:   {skin: '#d99e6a', body: '#2e8b6e', accent: '#ffffff', hair: '#a8d8c8', kind: 'hijab', pattern: 'dots'},
  ibu5:   {skin: '#f7d3ac', body: '#b83a5e', accent: '#ffd84a', hair: '#f2b8c6', kind: 'hijab', pattern: 'stripe'},
  bapak2: {skin: '#e8b98a', body: '#3a5a8c', accent: '#ffffff', hair: '#17120e', kind: 'peci', pattern: 'stripe'},
  tamu2:  {skin: '#f2c79b', body: '#e4572e', accent: '#fff6dd', hair: '#241610', kind: 'sanggul', pattern: 'dress'},
  anak2:  {skin: '#e8b98a', body: '#ffd84a', accent: '#2e6fb7', hair: '#1c1410', kind: 'hair', pattern: 'stripe'},
};
const POSE_ARMS: Record<Pose, [number, number, number, number]> = {
  // [leftHandX, leftHandY, rightHandX, rightHandY] in 512x820 card space
  joget: [96, 205, 416, 175], jogetL: [78, 185, 372, 140], jogetR: [140, 140, 434, 185], jogetDown: [150, 330, 362, 330], play: [150, 520, 362, 520], freeze: [84, 190, 428, 160],
  hold: [196, 500, 316, 500], wave: [130, 560, 420, 240], handsup: [110, 230, 402, 230],
  pack: [160, 580, 352, 600], stand: [128, 570, 384, 570], sit: [150, 540, 362, 540], plug: [140, 560, 400, 430],
};
function charTex(name: string, pose: Pose, expr: Expr, prop?: string) {
  return canvasTex(`char-${name}-${pose}-${expr}-${prop ?? ''}`, 512, 820, (c) => {
    const s = CHARS[name];
    c.lineJoin = 'round'; c.lineCap = 'round';
    const [lx, ly, rx, ry] = POSE_ARMS[pose];
    // legs + shoes (stick limbs, planted)
    c.strokeStyle = INK; c.lineWidth = 26;
    c.beginPath(); c.moveTo(216, 600); c.lineTo(196, 772); c.moveTo(296, 600); c.lineTo(316, 772); c.stroke();
    c.strokeStyle = '#33304a'; c.lineWidth = 15;
    c.beginPath(); c.moveTo(216, 600); c.lineTo(196, 772); c.moveTo(296, 600); c.lineTo(316, 772); c.stroke();
    c.fillStyle = '#1c1410';
    c.beginPath(); c.ellipse(186, 786, 40, 16, 0, 0, 7); c.ellipse(330, 786, 40, 16, 0, 0, 7); c.fill();
    // veil behind body
    if (s.kind === 'veil') {
      c.fillStyle = 'rgba(255,250,240,0.85)';
      c.beginPath(); c.moveTo(150, 120); c.quadraticCurveTo(96, 420, 120, 640); c.lineTo(392, 640);
      c.quadraticCurveTo(416, 420, 362, 120); c.closePath(); c.fill();
    }
    // arms (sleeve + ink)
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
    c.lineTo(s.pattern === 'dress' ? 386 : 356, 626); c.quadraticCurveTo(256, 652, s.pattern === 'dress' ? 126 : 156, 626);
    c.closePath();
    c.fillStyle = s.body; c.fill(); c.strokeStyle = INK; c.lineWidth = 11; c.stroke();
    c.save(); c.clip();
    if (s.pattern === 'dots') { c.fillStyle = s.accent; for (let i = 0; i < 26; i++) { c.beginPath(); c.arc(150 + (i * 67) % 220, 380 + (i * 53) % 240, 9, 0, 7); c.fill(); } }
    if (s.pattern === 'stripe') { c.fillStyle = s.accent; c.fillRect(140, 470, 232, 26); c.fillRect(140, 540, 232, 14); }
    if (s.pattern === 'sash') { c.fillStyle = s.accent; c.save(); c.translate(256, 480); c.rotate(0.6); c.fillRect(-160, -24, 320, 48); c.restore(); }
    if (s.pattern === 'pockets') {
      c.strokeStyle = INK; c.lineWidth = 7; c.fillStyle = 'rgba(0,0,0,0.16)';
      rr(c, 182, 430, 56, 62, 8); c.fill(); c.stroke(); rr(c, 276, 430, 56, 62, 8); c.fill(); c.stroke();
      c.fillStyle = s.accent; c.fillRect(176, 356, 160, 20);
    }
    if (s.pattern === 'dress') { c.strokeStyle = s.accent; c.lineWidth = 12; c.beginPath(); c.moveTo(150, 590); c.quadraticCurveTo(256, 626, 362, 590); c.stroke(); }
    c.fillStyle = 'rgba(0,0,0,0.13)'; c.fillRect(300, 330, 90, 320); // painted shade side
    c.restore();
    // collar
    c.fillStyle = s.accent; c.beginPath(); c.moveTo(214, 336); c.lineTo(256, 392); c.lineTo(298, 336); c.quadraticCurveTo(256, 356, 214, 336); c.fill();
    c.strokeStyle = INK; c.lineWidth = 7; c.stroke();
    // head (bean)
    const head = () => { c.beginPath(); c.ellipse(256, 196, 116, 130, 0, 0, 7); };
    if (s.kind === 'hijab') {
      c.fillStyle = s.hair; c.strokeStyle = INK; c.lineWidth = 11;
      c.beginPath(); c.ellipse(256, 216, 140, 164, 0, 0, 7); c.fill(); c.stroke();
      c.beginPath(); c.moveTo(130, 300); c.quadraticCurveTo(256, 420, 382, 300); c.lineTo(382, 400); c.quadraticCurveTo(256, 486, 130, 400); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = s.skin; c.beginPath(); c.ellipse(256, 206, 96, 108, 0, 0, 7); c.fill(); c.stroke();
    } else {
      c.fillStyle = s.skin; head(); c.fill(); c.strokeStyle = INK; c.lineWidth = 11; c.stroke();
      if (s.kind === 'hair') {
        c.fillStyle = s.hair; c.beginPath();
        c.moveTo(142, 196); c.quadraticCurveTo(138, 66, 256, 62);
        for (let i = 0; i < 5; i++) c.lineTo(196 + i * 34, 44 + (i % 2) * 26);
        c.quadraticCurveTo(376, 80, 370, 196); c.quadraticCurveTo(320, 128, 256, 132); c.quadraticCurveTo(190, 128, 142, 196);
        c.closePath(); c.fill(); c.stroke();
      }
      if (s.kind === 'sanggul') {
        c.fillStyle = s.hair; c.beginPath(); c.arc(256, 52, 44, 0, 7); c.fill(); c.stroke();
        c.beginPath(); c.ellipse(256, 128, 118, 66, 0, Math.PI, 0); c.fill(); c.stroke();
        c.fillStyle = '#ffd84a'; c.beginPath(); c.arc(316, 66, 11, 0, 7); c.fill();
      }
      if (s.kind === 'veil') {
        c.fillStyle = s.hair; c.beginPath(); c.ellipse(256, 122, 118, 64, 0, Math.PI, 0); c.fill(); c.stroke();
        c.fillStyle = '#ffd84a'; c.strokeStyle = INK; c.lineWidth = 6;
        c.beginPath(); c.moveTo(206, 84); c.lineTo(226, 38); c.lineTo(256, 74); c.lineTo(286, 38); c.lineTo(306, 84); c.closePath(); c.fill(); c.stroke();
      }
      if (s.kind === 'peci') {
        c.fillStyle = '#17120e'; c.strokeStyle = INK; c.lineWidth = 9;
        c.beginPath(); c.moveTo(162, 140); c.lineTo(178, 52); c.quadraticCurveTo(256, 30, 334, 52); c.lineTo(350, 140);
        c.quadraticCurveTo(256, 112, 162, 140); c.closePath(); c.fill(); c.stroke();
      }
      if (s.kind === 'cap') {
        c.fillStyle = s.hair; c.strokeStyle = INK; c.lineWidth = 9;
        c.beginPath(); c.ellipse(256, 118, 122, 62, 0, Math.PI, 0); c.fill(); c.stroke();
        c.beginPath(); c.ellipse(256, 124, 152, 30, 0, 0, Math.PI); c.fill(); c.stroke();
        c.fillStyle = '#ffd84a'; c.beginPath(); c.arc(256, 84, 15, 0, 7); c.fill(); c.stroke();
      }
    }
    // face
    const eyeY = 212, ex = 44;
    c.strokeStyle = INK; c.fillStyle = INK; c.lineWidth = 9;
    const brow = (dx: number, tilt: number) => { c.beginPath(); c.moveTo(256 + dx - 30, eyeY - 52 + tilt); c.quadraticCurveTo(256 + dx, eyeY - 66 - tilt, 256 + dx + 30, eyeY - 52 - tilt); c.stroke(); };
    if (expr === 'panic' || expr === 'frozen') { brow(-ex, -8); brow(ex, -8); }
    else if (expr === 'stern' || expr === 'annoyed') { brow(-ex, 14); brow(ex, 14); }
    else if (expr === 'sad') { brow(-ex, -12); brow(ex, -12); }
    else { brow(-ex, 0); brow(ex, 0); }
    if (expr === 'sleepy') {
      c.lineWidth = 8;
      c.beginPath(); c.moveTo(256 - ex - 24, eyeY); c.quadraticCurveTo(256 - ex, eyeY + 14, 256 - ex + 24, eyeY);
      c.moveTo(256 + ex - 24, eyeY); c.quadraticCurveTo(256 + ex, eyeY + 14, 256 + ex + 24, eyeY); c.stroke();
    } else {
      const r = expr === 'panic' || expr === 'frozen' ? 15 : 12;
      c.beginPath(); c.arc(256 - ex, eyeY, r, 0, 7); c.arc(256 + ex, eyeY, r, 0, 7); c.fill();
    }
    c.lineWidth = 10;
    if (expr === 'smile') { c.beginPath(); c.arc(256, 262, 42, 0.25, Math.PI - 0.25); c.stroke(); }
    else if (expr === 'open') { c.beginPath(); c.ellipse(256, 282, 34, 42, 0, 0, 7); c.fillStyle = '#7a2e22'; c.fill(); c.stroke(); }
    else if (expr === 'frozen' || expr === 'panic') { c.beginPath(); c.ellipse(256, 284, 22, 30, 0, 0, 7); c.fillStyle = '#7a2e22'; c.fill(); c.stroke(); }
    else if (expr === 'sad') { c.beginPath(); c.arc(256, 318, 36, Math.PI + 0.4, -0.4); c.stroke(); }
    else if (expr === 'stern' || expr === 'annoyed') { c.beginPath(); c.moveTo(222, 292); c.lineTo(290, 292); c.stroke(); }
    else { c.beginPath(); c.arc(256, 272, 20, 0.2, Math.PI - 0.2); c.stroke(); }
    // cheek blush (painted, subtle)
    c.fillStyle = 'rgba(240,130,110,0.4)';
    c.beginPath(); c.ellipse(178, 262, 24, 14, 0, 0, 7); c.ellipse(334, 262, 24, 14, 0, 0, 7); c.fill();
    // hand props
    if (prop === 'surat') {
      c.save(); c.translate(rx, ry); c.rotate(-0.14);
      c.fillStyle = '#fffdf4'; c.strokeStyle = INK; c.lineWidth = 8; rr(c, -14, -118, 150, 196, 8); c.fill(); c.stroke();
      c.strokeStyle = '#8a93a8'; c.lineWidth = 7;
      for (let i = 0; i < 5; i++) { c.beginPath(); c.moveTo(8, -78 + i * 28); c.lineTo(114, -78 + i * 28); c.stroke(); }
      c.fillStyle = '#c0392b'; c.beginPath(); c.arc(96, 46, 24, 0, 7); c.fill();
      c.restore();
    }
    if (prop === 'amplop') {
      c.save(); c.translate(rx, ry); c.rotate(0.2);
      c.fillStyle = '#fff6dd'; c.strokeStyle = INK; c.lineWidth = 8; rr(c, -70, -44, 140, 88, 8); c.fill(); c.stroke();
      c.beginPath(); c.moveTo(-70, -44); c.lineTo(0, 16); c.lineTo(70, -44); c.stroke(); c.restore();
    }
    if (prop === 'mic') {
      c.strokeStyle = INK; c.lineWidth = 16; c.beginPath(); c.moveTo(rx, ry + 30); c.lineTo(rx + 34, ry - 52); c.stroke();
      c.fillStyle = '#33304a'; c.beginPath(); c.arc(rx + 42, ry - 72, 34, 0, 7); c.fill(); c.strokeStyle = INK; c.lineWidth = 7; c.stroke();
    }
    if (prop === 'plug') {
      c.save(); c.translate(rx, ry); c.rotate(0.5);
      c.fillStyle = '#1c1410'; rr(c, -26, -20, 52, 44, 8); c.fill();
      c.fillStyle = '#c9ccd6'; c.fillRect(-16, -46, 9, 28); c.fillRect(8, -46, 9, 28); c.restore();
    }
  });
}

// ---------- world textures ----------
const stripeTex = () => canvasTex('tent-stripe', 512, 256, (c, w, h) => {
  for (let i = 0; i < 8; i++) { c.fillStyle = i % 2 ? '#f3e3c2' : '#8e2f3c'; c.fillRect(i * w / 8, 0, w / 8, h); }
  c.fillStyle = 'rgba(0,0,0,0.10)'; for (let i = 0; i < 8; i++) c.fillRect(i * w / 8, 0, 7, h);
});
const backdropTex = () => canvasTex('pelaminan', 1024, 512, (c, w, h) => {
  c.fillStyle = '#5c2e4a'; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 9; i++) { c.fillStyle = i % 2 ? '#6e3858' : '#542a44'; c.fillRect(i * w / 9, 0, w / 9, h); }
  const cols = ['#e88bb0', '#ffd84a', '#ffffff', '#e4572e'];
  for (let i = 0; i < 90; i++) {
    c.fillStyle = cols[i % 4];
    const x = (i * 113) % w, y = (i * 71) % (h * 0.55);
    for (let p = 0; p < 5; p++) { c.beginPath(); c.arc(x + Math.cos(p * 1.26) * 13, y + Math.sin(p * 1.26) * 13, 11, 0, 7); c.fill(); }
    c.fillStyle = '#ffd84a'; c.beginPath(); c.arc(x, y, 8, 0, 7); c.fill();
  }
  c.fillStyle = '#d9a441'; c.fillRect(0, h - 26, w, 26);
});
const bannerTex = () => canvasTex('banner', 1024, 192, (c, w, h) => {
  c.fillStyle = '#fff6dd'; c.fillRect(0, 0, w, h);
  c.strokeStyle = '#8e2f3c'; c.lineWidth = 14; c.strokeRect(10, 10, w - 20, h - 20);
  c.fillStyle = '#8e2f3c'; c.font = '800 70px "Baloo 2", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText('HAJATAN · SAROLANGUN', w / 2, h / 2 + 4);
});
const signTex = () => canvasTex('sign-aturan', 640, 512, (c, w, h) => {
  c.fillStyle = '#fffdf4'; c.fillRect(0, 0, w, h);
  c.strokeStyle = INK; c.lineWidth = 16; c.strokeRect(12, 12, w - 24, h - 24);
  c.fillStyle = '#c0392b'; c.fillRect(12, 12, w - 24, 108);
  c.fillStyle = '#ffffff'; c.font = '800 64px "Baloo 2", sans-serif'; c.textAlign = 'center';
  c.fillText('SURAT EDARAN', w / 2, 92);
  c.fillStyle = INK; c.font = '800 58px "Baloo 2", sans-serif';
  c.fillText('HIBURAN HAJATAN', w / 2, 196);
  c.fillStyle = '#c0392b'; c.font = '800 118px "Baloo 2", sans-serif';
  c.fillText('08.00–18.00', w / 2, 322);
  c.fillStyle = INK; c.font = '800 52px "Baloo 2", sans-serif';
  c.fillText('WIB · TENG!', w / 2, 428);
});
function clockTex(hh: number, mm: number) {
  return canvasTex(`clock-${hh}-${mm}`, 512, 640, (c, w) => {
    c.clearRect(0, 0, w, 640);
    c.fillStyle = '#2e3a5c'; c.strokeStyle = INK; c.lineWidth = 12;
    c.beginPath(); c.arc(256, 246, 226, 0, 7); c.fill(); c.stroke();
    c.fillStyle = '#fffdf4'; c.beginPath(); c.arc(256, 246, 196, 0, 7); c.fill();
    c.fillStyle = INK; c.font = '800 56px "Baloo 2", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('12', 256, 96); c.fillText('3', 406, 246); c.fillText('6', 256, 396); c.fillText('9', 106, 246);
    for (let i = 0; i < 12; i++) {
      const a = i * Math.PI / 6;
      c.strokeStyle = INK; c.lineWidth = 9;
      c.beginPath(); c.moveTo(256 + Math.sin(a) * 158, 246 - Math.cos(a) * 158);
      c.lineTo(256 + Math.sin(a) * 180, 246 - Math.cos(a) * 180); c.stroke();
    }
    const ha = ((hh % 12) + mm / 60) * Math.PI / 6, ma = mm * Math.PI / 30;
    c.lineCap = 'round';
    c.strokeStyle = INK; c.lineWidth = 26;
    c.beginPath(); c.moveTo(256, 246); c.lineTo(256 + Math.sin(ha) * 104, 246 - Math.cos(ha) * 104); c.stroke();
    c.strokeStyle = '#c0392b'; c.lineWidth = 17;
    c.beginPath(); c.moveTo(256, 246); c.lineTo(256 + Math.sin(ma) * 152, 246 - Math.cos(ma) * 152); c.stroke();
    c.fillStyle = INK; c.beginPath(); c.arc(256, 246, 20, 0, 7); c.fill();
    // digital plaque
    c.fillStyle = '#c0392b'; c.strokeStyle = INK; c.lineWidth = 10;
    rr(c, 96, 492, 320, 118, 22); c.fill(); c.stroke();
    c.fillStyle = '#ffffff'; c.font = '800 88px "Baloo 2", sans-serif';
    c.fillText(`${String(hh).padStart(2, '0')}.${String(mm).padStart(2, '0')}`, 256, 556);
  });
}
const keysTex = () => canvasTex('kibot-keys', 512, 160, (c, w, h) => {
  c.fillStyle = '#1c1c26'; c.fillRect(0, 0, w, h);
  c.fillStyle = '#fffdf4'; for (let i = 0; i < 21; i++) c.fillRect(8 + i * 24, 34, 20, h - 44);
  c.fillStyle = '#14141c'; for (let i = 0; i < 20; i++) if (i % 7 !== 2 && i % 7 !== 6) c.fillRect(20 + i * 24, 34, 13, 70);
  c.fillStyle = '#e4572e'; c.beginPath(); c.arc(34, 18, 9, 0, 7); c.fill();
  c.fillStyle = '#ffd84a'; c.beginPath(); c.arc(64, 18, 9, 0, 7); c.fill();
});
const skyTex = (top: string, mid: string, low: string) => canvasTex(`sky-${top}`, 64, 512, (c, w, h) => {
  const g = c.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, top); g.addColorStop(0.55, mid); g.addColorStop(1, low);
  c.fillStyle = g; c.fillRect(0, 0, w, h);
});
const noteTex = (broken = false) => canvasTex(broken ? 'note-broken' : 'note', 160, 200, (c) => {
  c.fillStyle = broken ? '#9aa0b4' : '#ffd84a'; c.strokeStyle = INK; c.lineWidth = 8;
  c.beginPath(); c.ellipse(52, 158, 36, 26, -0.35, 0, 7); c.fill(); c.stroke();
  c.fillRect(80, 30, 13, 128); c.strokeRect(80, 30, 13, 128);
  c.beginPath(); c.moveTo(80, 30); c.quadraticCurveTo(150, 44, 138, 104); c.quadraticCurveTo(118, 62, 93, 58); c.closePath(); c.fill(); c.stroke();
  if (broken) { c.strokeStyle = '#c0392b'; c.lineWidth = 15; c.beginPath(); c.moveTo(24, 26); c.lineTo(140, 182); c.moveTo(140, 26); c.lineTo(24, 182); c.stroke(); }
});
const zzzTex = () => canvasTex('zzz', 200, 160, (c) => {
  c.fillStyle = '#bcd8ff'; c.strokeStyle = INK; c.lineWidth = 5; c.font = '800 74px "Baloo 2", sans-serif';
  c.fillText('Z', 12, 128); c.font = '800 56px "Baloo 2", sans-serif'; c.fillText('z', 78, 84);
  c.font = '800 40px "Baloo 2", sans-serif'; c.fillText('z', 128, 48);
});
const groundTex = (night: boolean) => canvasTex(night ? 'ground-night' : 'ground-day', 1024, 1024, (c, w, h) => {
  c.fillStyle = night ? '#46543f' : '#b98a5a'; c.fillRect(0, 0, w, h);
  const cols = night ? ['#3c4a38', '#52624a', '#5c6e50', '#33402f'] : ['#a87c50', '#c79a68', '#9c7248', '#8fae5c', '#7d9c52'];
  for (let i = 0; i < 240; i++) {
    c.fillStyle = cols[i % cols.length]; c.globalAlpha = 0.35 + (i % 5) * 0.1;
    c.beginPath(); c.ellipse((i * 173) % w, (i * 269) % h, 30 + (i % 7) * 22, 16 + (i % 5) * 12, (i % 9) * 0.35, 0, 7); c.fill();
  }
  c.globalAlpha = 1;
  for (let i = 0; i < 900; i++) { // stones + dirt speckle
    c.fillStyle = i % 3 ? 'rgba(90,64,40,0.5)' : 'rgba(240,220,190,0.55)';
    c.beginPath(); c.arc((i * 197) % w, (i * 311) % h, 2 + (i % 4), 0, 7); c.fill();
  }
  c.strokeStyle = night ? 'rgba(140,180,120,0.7)' : 'rgba(110,150,70,0.8)'; c.lineWidth = 3;
  for (let i = 0; i < 260; i++) { // grass blades
    const x = (i * 149) % w, y = (i * 227) % h;
    c.beginPath(); c.moveTo(x, y); c.lineTo(x - 5, y - 13); c.moveTo(x, y); c.lineTo(x + 2, y - 16); c.moveTo(x, y); c.lineTo(x + 7, y - 11); c.stroke();
  }
});
const carpetTex = () => canvasTex('carpet', 256, 1024, (c, w, h) => {
  c.fillStyle = '#a83a4a'; c.fillRect(0, 0, w, h);
  c.fillStyle = '#c94f5e'; c.fillRect(26, 0, w - 52, h);
  c.strokeStyle = '#ffd84a'; c.lineWidth = 7; c.strokeRect(16, 8, w - 32, h - 16);
  c.fillStyle = 'rgba(255,216,74,0.85)';
  for (let y = 60; y < h; y += 118) {
    c.save(); c.translate(w / 2, y); c.rotate(Math.PI / 4); c.fillRect(-26, -26, 52, 52); c.restore();
    c.beginPath(); c.arc(48, y, 10, 0, 7); c.arc(w - 48, y, 10, 0, 7); c.fill();
  }
});
const grilleTex = () => canvasTex('grille', 256, 256, (c, w, h) => {
  c.fillStyle = '#2a2a36'; c.fillRect(0, 0, w, h);
  c.fillStyle = '#101018';
  for (let y = 10; y < h; y += 17) for (let x = 10; x < w; x += 17) { c.beginPath(); c.arc(x + (y % 34 ? 8 : 0), y, 5, 0, 7); c.fill(); }
});
const amplopSignTex = () => canvasTex('amplop-sign', 512, 160, (c, w, h) => {
  c.fillStyle = '#fff6dd'; c.fillRect(0, 0, w, h);
  c.strokeStyle = '#8e2f3c'; c.lineWidth = 12; c.strokeRect(8, 8, w - 16, h - 16);
  c.fillStyle = '#8e2f3c'; c.font = '800 84px "Baloo 2", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText('AMPLOP', w / 2, h / 2 + 4);
});
function backTex(kind: string, hair: string, body: string) {
  return canvasTex(`back-${kind}-${hair}-${body}`, 512, 640, (c) => {
    c.lineJoin = 'round';
    // shoulders / back of outfit
    c.fillStyle = body; c.strokeStyle = INK; c.lineWidth = 12;
    c.beginPath(); c.moveTo(70, 640); c.quadraticCurveTo(80, 430, 190, 398);
    c.quadraticCurveTo(256, 380, 322, 398); c.quadraticCurveTo(432, 430, 442, 640); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = 'rgba(0,0,0,0.16)'; c.fillRect(300, 400, 142, 240);
    if (kind === 'hijab') {
      c.fillStyle = hair;
      c.beginPath(); c.ellipse(256, 268, 168, 216, 0, 0, 7); c.fill(); c.stroke();
      c.beginPath(); c.moveTo(96, 380); c.quadraticCurveTo(256, 520, 416, 380); c.lineTo(416, 500);
      c.quadraticCurveTo(256, 620, 96, 500); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = 'rgba(255,255,255,0.35)';
      for (let i = 0; i < 14; i++) { c.beginPath(); c.arc(150 + (i * 67) % 220, 150 + (i * 83) % 300, 9, 0, 7); c.fill(); }
    } else if (kind === 'peci') {
      c.fillStyle = '#e8b98a'; c.beginPath(); c.ellipse(256, 282, 128, 142, 0, 0, 7); c.fill(); c.stroke();
      c.fillStyle = '#17120e';
      c.beginPath(); c.moveTo(140, 252); c.lineTo(160, 108); c.quadraticCurveTo(256, 82, 352, 108); c.lineTo(372, 252);
      c.quadraticCurveTo(256, 222, 140, 252); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = hair; c.beginPath(); c.ellipse(256, 330, 118, 92, 0, 0, Math.PI); c.fill();
    } else {
      c.fillStyle = '#f2c79b'; c.beginPath(); c.ellipse(256, 282, 128, 142, 0, 0, 7); c.fill(); c.stroke();
      c.fillStyle = hair;
      c.beginPath(); c.ellipse(256, 262, 134, 150, 0, Math.PI * 0.95, Math.PI * 2.05); c.fill(); c.stroke();
      c.beginPath(); c.arc(256, 96, 46, 0, 7); c.fill(); c.stroke();
      c.fillStyle = '#ffd84a'; c.beginPath(); c.arc(318, 112, 13, 0, 7); c.fill();
    }
  });
}
const glowTex = () => canvasTex('glow', 256, 256, (c) => {
  const g = c.createRadialGradient(128, 128, 8, 128, 128, 128);
  g.addColorStop(0, 'rgba(255,214,140,0.95)'); g.addColorStop(0.4, 'rgba(255,170,90,0.45)'); g.addColorStop(1, 'rgba(255,150,80,0)');
  c.fillStyle = g; c.fillRect(0, 0, 256, 256);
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
const edgeMat = new THREE.LineBasicMaterial({color: 0x241726, transparent: true, opacity: 0.55});
type V3 = [number, number, number];
function box(g: THREE.Group, p: V3, s: V3, color: string, rot: V3 = [0, 0, 0], tex?: THREE.Texture, ink = true) {
  const m = new THREE.Mesh(unitBox, mat(tex ? '#ffffff' : color, tex));
  m.position.set(...p); m.scale.set(...s); m.rotation.set(...rot);
  g.add(m);
  if (ink && Math.min(...s) > 0.045) { const e = new THREE.LineSegments(unitEdges, edgeMat); e.position.copy(m.position); e.scale.copy(m.scale); e.rotation.copy(m.rotation); g.add(e); }
  return m;
}
function cyl(g: THREE.Group, p: V3, r: number, h: number, color: string, rot: V3 = [0, 0, 0], seg = 14) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg), mat(color));
  m.position.set(...p); m.rotation.set(...rot); g.add(m); return m;
}
function ball(g: THREE.Group, p: V3, r: number, color: string, sy = 1, emissive = false) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 14), mat(color, undefined, emissive));
  m.position.set(...p); m.scale.y = sy; g.add(m); return m;
}
function plane(g: THREE.Group, p: V3, w: number, h: number, tex: THREE.Texture, rot: V3 = [0, 0, 0], opacity = 1) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({map: tex, transparent: true, alphaTest: 0.05, side: THREE.DoubleSide, opacity}));
  m.position.set(...p); m.rotation.set(...rot); g.add(m); return m;
}
function shadowBlob(g: THREE.Group, x: number, z: number, r: number) {
  const m = new THREE.Mesh(new THREE.CircleGeometry(r, 20),
    new THREE.MeshBasicMaterial({color: 0x2a1a20, transparent: true, opacity: 0.34}));
  m.rotation.x = -Math.PI / 2; m.position.set(x, 0.02, z); m.scale.y = 0.55; g.add(m);
}

// ---------- set pieces ----------
function plasticChair(g: THREE.Group, x: number, z: number, color: string, ry = 0, folded = false) {
  const ch = new THREE.Group(); ch.position.set(x, folded ? 0.42 : 0, z); ch.rotation.y = ry;
  if (folded) ch.rotation.x = -0.32;
  box(ch, [0, 0.45, 0], [0.46, 0.05, 0.44], color);
  box(ch, [0, 0.78, -0.21], [0.46, 0.62, 0.05], color, [0.1, 0, 0]);
  for (const dx of [-0.19, 0.19]) for (const dz of [-0.18, 0.18]) cyl(ch, [dx, 0.22, dz], 0.028, 0.45, color);
  box(ch, [0, 0.86, -0.235], [0.34, 0.07, 0.03], '#ffffff', [0.1, 0, 0], undefined, false);
  g.add(ch); shadowBlob(g, x, z, 0.34);
}
function speakerStack(g: THREE.Group, x: number, z: number, ry: number) {
  const s = new THREE.Group(); s.position.set(x, 0, z); s.rotation.y = ry;
  box(s, [0, 0.55, 0], [0.85, 1.1, 0.7], '#23232e');
  box(s, [0, 1.55, 0], [0.75, 0.85, 0.62], '#2e2e3c');
  for (const [y, r] of [[0.62, 0.3], [1.5, 0.24], [1.82, 0.13]] as const) {
    cyl(s, [0, y, 0.37], r, 0.06, '#45455c', [Math.PI / 2, 0, 0], 22);
    cyl(s, [0, y, 0.41], r * 0.45, 0.05, '#14141c', [Math.PI / 2, 0, 0], 18);
  }
  box(s, [0, 2.06, 0], [0.6, 0.16, 0.5], '#1c1c26');
  plane(s, [0, 0.55, 0.356], 0.78, 1.02, grilleTex());
  plane(s, [0, 1.55, 0.316], 0.68, 0.78, grilleTex());
  box(s, [0.24, 2.06, 0.26], [0.16, 0.09, 0.03], '#ffd84a', [0, 0, 0], undefined, false);
  for (const dx of [-0.3, 0.3]) cyl(s, [dx, 0.09, 0.18], 0.09, 0.07, '#14141c', [0, 0, Math.PI / 2], 16);
  g.add(s); shadowBlob(g, x, z, 0.62);
}
function kibot(g: THREE.Group, x: number, z: number, ry = 0.25) {
  const k = new THREE.Group(); k.position.set(x, 0, z); k.rotation.y = ry;
  box(k, [0, 0.92, 0], [1.25, 0.14, 0.42], '#26262f');
  const top = new THREE.Mesh(new THREE.PlaneGeometry(1.18, 0.36), new THREE.MeshBasicMaterial({map: keysTex()}));
  top.rotation.x = -Math.PI / 2 + 0.16; top.position.set(0, 1.0, 0.01); k.add(top);
  for (const sx of [-0.42, 0.42]) {
    cyl(k, [sx, 0.44, 0], 0.03, 0.95, '#3a3a48', [0, 0, sx > 0 ? 0.42 : -0.42]);
    cyl(k, [sx, 0.44, 0], 0.03, 0.95, '#3a3a48', [0, 0, sx > 0 ? -0.42 : 0.42]);
  }
  g.add(k); shadowBlob(g, x, z, 0.75);
}
function tree(g: THREE.Group, x: number, z: number, s = 1) {
  cyl(g, [x, 0.9 * s, z], 0.13 * s, 1.8 * s, '#5c3d24');
  ball(g, [x, 2.3 * s, z], 1.05 * s, '#3f7d4e', 0.9);
  ball(g, [x - 0.7 * s, 1.9 * s, z + 0.2], 0.72 * s, '#4c9159', 0.9);
  ball(g, [x + 0.72 * s, 2.0 * s, z - 0.15], 0.78 * s, '#356b42', 0.9);
  shadowBlob(g, x, z, 0.9 * s);
}
function house(g: THREE.Group, x: number, z: number, w: number, wall: string, roof: string, lit: boolean, ry = 0) {
  const hs = new THREE.Group(); hs.position.set(x, 0, z); hs.rotation.y = ry;
  box(hs, [0, 1.25, 0], [w, 2.5, 2.2], wall);
  box(hs, [-w / 4 - 0.1, 3.05, 0], [w / 1.55, 0.16, 2.9], roof, [0, 0, 0.62]);
  box(hs, [w / 4 + 0.1, 3.05, 0], [w / 1.55, 0.16, 2.9], roof, [0, 0, -0.62]);
  box(hs, [0, 0.95, 1.12], [0.72, 1.9, 0.08], '#5c3d24');
  for (const dx of [-w / 2 + 0.62, w / 2 - 0.62]) {
    box(hs, [dx, 1.55, 1.12], [0.78, 0.92, 0.07], lit ? '#ffd98a' : '#33415e', [0, 0, 0], undefined, true);
    box(hs, [dx, 1.55, 1.17], [0.07, 0.92, 0.04], '#5c3d24', [0, 0, 0], undefined, false);
    box(hs, [dx, 1.55, 1.17], [0.78, 0.07, 0.04], '#5c3d24', [0, 0, 0], undefined, false);
  }
  box(hs, [0, 2.62, 1.0], [w + 0.5, 0.14, 0.7], roof);
  g.add(hs);
}
function clothesline(g: THREE.Group, x: number, z: number, ry: number) {
  const cl = new THREE.Group(); cl.position.set(x, 0, z); cl.rotation.y = ry;
  for (const dx of [-1.1, 1.1]) cyl(cl, [dx, 0.95, 0], 0.035, 1.9, '#8a6a48');
  cable(cl, [[-1.1, 1.86, 0], [0, 1.72, 0], [1.1, 1.86, 0]], '#5c4a38');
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
function bananaTree(g: THREE.Group, x: number, z: number, s = 1) {
  cyl(g, [x, 1.1 * s, z], 0.09 * s, 2.2 * s, '#6e9c52', [0, 0, 0.08]);
  for (let i = 0; i < 7; i++) {
    const a = i * Math.PI * 2 / 7;
    const leaf = box(g, [x + Math.cos(a) * 0.85 * s, (2.45 - (i % 3) * 0.22) * s, z + Math.sin(a) * 0.85 * s],
      [1.7 * s, 0.04, 0.42 * s], i % 2 ? '#4c9159' : '#5da868', [Math.sin(a) * 0.5, -a, Math.cos(a) * 0.5], undefined, false);
    leaf.rotation.order = 'YXZ';
  }
  ball(g, [x + 0.25 * s, 1.95 * s, z + 0.15], 0.17 * s, '#ffd84a', 1.5);
  shadowBlob(g, x, z, 0.7 * s);
}
function tent(g: THREE.Group, cx: number, cz: number, w: number, d: number, hgt: number, lit: boolean, frame: number) {
  // poles
  for (const dx of [-w / 2, w / 2]) for (const dz of [-d / 2, d / 2])
    cyl(g, [cx + dx, hgt / 2, cz + dz], 0.055, hgt, '#8a93a8');
  // striped canopy (two slopes + ridge)
  const slope = Math.sqrt((d / 2) ** 2 + 1.0 ** 2);
  const ang = Math.atan2(1.0, d / 2);
  box(g, [cx, hgt + 0.5, cz - d / 4], [w + 0.7, 0.09, slope + 0.3], '#ffffff', [-ang, 0, 0], stripeTex());
  box(g, [cx, hgt + 0.5, cz + d / 4], [w + 0.7, 0.09, slope + 0.3], '#ffffff', [ang, 0, 0], stripeTex());
  cyl(g, [cx, hgt + 1.02, cz], 0.09, w + 0.7, '#d9a441', [0, 0, Math.PI / 2]);
  // valance scallops front
  for (let i = 0; i < 14; i++) {
    const x = cx - w / 2 + (i + 0.5) * w / 14;
    ball(g, [x, hgt - 0.04, cz + d / 2 + 0.18], 0.17, i % 2 ? '#f3e3c2' : '#8e2f3c', 0.75);
  }
  box(g, [cx, hgt + 0.12, cz + d / 2 + 0.16], [w + 0.4, 0.34, 0.06], '#8e2f3c');
  // side drapes
  for (const sx of [-1, 1]) for (let i = 0; i < 4; i++)
    cyl(g, [cx + sx * (w / 2 + 0.05), hgt / 2 + 0.25, cz - d / 2 + 0.5 + i * (d - 1) / 3], 0.17, hgt - 0.5, i % 2 ? '#f3e3c2' : '#a83a4a');
  // ceiling drape (inner canopy, warm cream) + gold trim beam
  box(g, [cx, hgt + 0.34, cz], [w - 0.4, 0.07, d - 0.5], '#f7e8c8', [0, 0, 0], stripeTex(), false);
  box(g, [cx, hgt - 0.16, cz + d / 2 - 0.05], [w + 0.2, 0.13, 0.1], '#d9a441', [0, 0, 0], undefined, false);
  // front swag drapes (sagging fabric between poles)
  for (let i = 0; i < 4; i++) {
    const x0 = cx - w / 2 + i * w / 4, x1 = x0 + w / 4;
    const pts: V3[] = [];
    for (let k = 0; k <= 8; k++) { const t = k / 8; pts.push([x0 + (x1 - x0) * t, hgt - 0.12 - Math.sin(t * Math.PI) * 0.34, cz + d / 2 + 0.1]); }
    const curve = new THREE.CatmullRomCurve3(pts.map((q) => new THREE.Vector3(...q)));
    g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 20, 0.085, 8), mat(i % 2 ? '#f3e3c2' : '#c94f5e')));
    ball(g, [x0, hgt - 0.14, cz + d / 2 + 0.12], 0.13, '#ffd84a');
  }
  // hanging lanterns (always glowing warm — lampu hias menyala)
  for (let i = 0; i < 5; i++) {
    const x = cx - w / 2 + 0.9 + i * (w - 1.8) / 4;
    const sway = Math.sin(frame * 0.045 + i * 1.9) * 0.05;
    cyl(g, [x + sway * 0.4, hgt - 0.22, cz + 0.9], 0.012, 0.44, '#5c3d24');
    ball(g, [x + sway, hgt - 0.58, cz + 0.9], 0.17, i % 2 ? '#ffb36b' : '#ffd98a', 1.18, true);
    cyl(g, [x + sway, hgt - 0.38, cz + 0.9], 0.1, 0.06, '#8e2f3c');
    plane(g, [x + sway, hgt - 0.58, cz + 1.02], 0.85, 0.85, glowTex());
  }
  // string lights (catenary bulbs) — menyala hangat di semua adegan
  for (let row = 0; row < 3; row++) {
    const z = cz + d / 2 - 0.35 - row * 1.55;
    for (let i = 0; i <= 18; i++) {
      const t = i / 18, x = cx - w / 2 + t * w;
      const y = hgt - 0.3 - Math.sin(t * Math.PI) * 0.4 - row * 0.06;
      const tw = 0.75 + 0.25 * Math.sin(frame * 0.3 + i * 1.7 + row * 2.1);
      ball(g, [x, y, z], 0.06, lit || row === 0 ? '#ffd98a' : '#ffe2ae', 1, tw > 0.55);
      if (i % 4 === 0) plane(g, [x, y, z + 0.06], 0.42, 0.42, glowTex());
    }
  }
}
function pelaminan(g: THREE.Group, x: number, z: number) {
  box(g, [x, 1.55, z], [4.6, 3.1, 0.18], '#ffffff', [0, 0, 0], backdropTex());
  box(g, [x, 3.22, z + 0.05], [4.9, 0.28, 0.3], '#d9a441');
  // gold pillars + finials + curtain swags
  for (const dx of [-2.42, 2.42]) {
    cyl(g, [x + dx, 1.62, z + 0.28], 0.13, 3.24, '#d9a441');
    ball(g, [x + dx, 3.38, z + 0.28], 0.2, '#ffd84a');
    box(g, [x + dx, 0.14, z + 0.28], [0.42, 0.28, 0.42], '#b8862e');
    for (let i = 0; i < 5; i++) ball(g, [x + dx, 0.7 + i * 0.55, z + 0.42], 0.075, '#fff6dd');
  }
  for (let i = 0; i < 3; i++) {
    const x0 = x - 2.3 + i * 1.54, pts: V3[] = [];
    for (let k = 0; k <= 8; k++) { const t = k / 8; pts.push([x0 + 1.54 * t, 3.05 - Math.sin(t * Math.PI) * 0.42, z + 0.3]); }
    const curve = new THREE.CatmullRomCurve3(pts.map((q) => new THREE.Vector3(...q)));
    g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 20, 0.11, 8), mat(i % 2 ? '#e88bb0' : '#c94f5e')));
  }
  // flower garland along the top beam
  const gcols = ['#e88bb0', '#ffd84a', '#ffffff', '#e4572e'];
  for (let i = 0; i < 17; i++) ball(g, [x - 2.24 + i * 0.28, 3.3 + Math.sin(i * 1.7) * 0.05, z + 0.24], 0.11, gcols[i % 4]);
  box(g, [x, 0.16, z + 0.75], [4.4, 0.32, 1.5], '#7a2e4a'); // stage
  box(g, [x, 0.34, z + 1.32], [3.4, 0.1, 0.5], '#8e3a5c', [0, 0, 0], undefined, false); // step
  // pelaminan sofa between the ornate chairs
  box(g, [x, 0.72, z + 0.55], [1.5, 0.34, 0.62], '#8e2f3c');
  box(g, [x, 1.18, z + 0.3], [1.5, 0.72, 0.2], '#a83a4a');
  for (const dx of [-0.82, 0.82]) cyl(g, [x + dx, 0.95, z + 0.55], 0.13, 0.62, '#8e2f3c', [Math.PI / 2, 0, 0]);
  for (const dx of [-0.36, 0.36]) box(g, [x + dx, 0.98, z + 0.48], [0.4, 0.4, 0.14], '#ffd84a', [0.12, 0, dx > 0 ? 0.1 : -0.1]);
  for (const dx of [-0.85, 0.85]) { // ornate chairs
    box(g, [x + dx, 0.78, z + 0.62], [0.72, 0.14, 0.62], '#d9a441');
    box(g, [x + dx, 1.45, z + 0.34], [0.72, 1.35, 0.13], '#b8862e');
    ball(g, [x + dx, 2.22, z + 0.34], 0.17, '#ffd84a');
  }
  for (const dx of [-2.05, 2.05]) { // flower stands
    cyl(g, [x + dx, 0.55, z + 0.8], 0.06, 1.1, '#8a93a8');
    const cols = ['#e88bb0', '#ffd84a', '#ffffff', '#e4572e', '#c94f7c'];
    for (let i = 0; i < 9; i++) ball(g, [x + dx + Math.cos(i * 2.4) * 0.3, 1.28 + (i % 3) * 0.17, z + 0.8 + Math.sin(i * 2.4) * 0.24], 0.15, cols[i % 5]);
    ball(g, [x + dx, 1.05, z + 0.8], 0.34, '#3f7d4e', 0.8);
  }
}
function tableSet(g: THREE.Group, x: number, z: number, ry = 0) {
  const t = new THREE.Group(); t.position.set(x, 0, z); t.rotation.y = ry;
  box(t, [0, 0.72, 0], [1.5, 0.1, 0.85], '#fff6dd');
  box(t, [0, 0.36, 0], [1.42, 0.66, 0.78], '#a83a4a');
  for (let i = 0; i < 4; i++) {
    cyl(t, [-0.55 + i * 0.36, 0.83, (i % 2 ? 0.18 : -0.16)], 0.09, 0.12, '#ffffff');
    ball(t, [-0.55 + i * 0.36, 0.92, (i % 2 ? 0.18 : -0.16)], 0.075, ['#e8a13a', '#c94f7c', '#7fb3d5', '#3f7d4e'][i], 0.6);
  }
  // chafing dish with dome lid + drink dispenser + stacked plates
  box(t, [-0.42, 0.86, 0], [0.52, 0.18, 0.4], '#c9ccd6');
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.27, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat('#e2e6ee'));
  dome.position.set(-0.42, 0.95, 0); dome.scale.set(1.05, 0.72, 0.8); t.add(dome);
  ball(t, [-0.42, 1.16, 0], 0.045, '#8a93a8');
  cyl(t, [0.48, 1.02, -0.14], 0.15, 0.5, '#f2a65a');
  cyl(t, [0.48, 1.3, -0.14], 0.16, 0.07, '#8e2f3c');
  box(t, [0.48, 0.82, 0.04], [0.07, 0.09, 0.07], '#33304a', [0, 0, 0], undefined, false);
  for (let i = 0; i < 4; i++) cyl(t, [0.18, 0.8 + i * 0.035, 0.24], 0.13, 0.028, '#ffffff');
  for (let i = 0; i < 5; i++) ball(t, [-0.05 + (i % 3) * 0.11, 0.86 + Math.floor(i / 3) * 0.1, -0.26], 0.07, ['#e4572e', '#ffd84a', '#c94f7c'][i % 3]);
  g.add(t); shadowBlob(g, x, z, 0.85);
}
function amplopBox(g: THREE.Group, x: number, z: number, ry = -0.3) {
  const b = new THREE.Group(); b.position.set(x, 0, z); b.rotation.y = ry;
  box(b, [0, 0.5, 0], [0.62, 1.0, 0.5], '#8e2f3c');
  box(b, [0, 1.04, 0], [0.68, 0.1, 0.56], '#d9a441');
  box(b, [0, 1.1, 0], [0.4, 0.04, 0.09], '#1c1410', [0, 0, 0], undefined, false);
  plane(b, [0, 0.58, 0.26], 0.54, 0.17, amplopSignTex());
  for (let i = 0; i < 5; i++) ball(b, [-0.24 + i * 0.12, 1.14, 0.2], 0.055, ['#e88bb0', '#ffd84a', '#ffffff'][i % 3]);
  const env = plane(b, [0.05, 1.28, 0], 0.42, 0.3, canvasTex('env', 256, 180, (c, w, h) => {
    c.fillStyle = '#fff6dd'; c.fillRect(0, 0, w, h); c.strokeStyle = INK; c.lineWidth = 10; c.strokeRect(5, 5, w - 10, h - 10);
    c.beginPath(); c.moveTo(0, 0); c.lineTo(w / 2, h * 0.62); c.lineTo(w, 0); c.stroke();
  }), [0, 0, 0.16]);
  env.position.y = 1.3;
  g.add(b); shadowBlob(g, x, z, 0.5);
}
function bigClock(g: THREE.Group, x: number, z: number, hh: number, mm: number, s = 1) {
  cyl(g, [x, 0.85 * s, z], 0.06, 1.7 * s, '#5c3d24');
  box(g, [x, 0.06, z], [0.7 * s, 0.12, 0.5 * s], '#5c3d24');
  plane(g, [x, 1.95 * s, z], 1.35 * s, 1.69 * s, clockTex(hh, mm));
  shadowBlob(g, x, z, 0.5 * s);
}
function cable(g: THREE.Group, pts: V3[], color = '#1c1c26') {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
  const m = new THREE.Mesh(new THREE.TubeGeometry(curve, 40, 0.022, 7), mat(color));
  g.add(m);
}
function notes(g: THREE.Group, cx: number, cy: number, cz: number, frame: number, n = 5, broken = false) {
  for (let i = 0; i < n; i++) {
    const ph = (frame * 0.011 + i / n) % 1;
    plane(g, [cx + Math.sin(i * 2.3 + frame * 0.05) * 0.55 + (i - n / 2) * 0.42, cy + ph * 1.5, cz - i * 0.12],
      0.34, 0.42, noteTex(broken && i === 2), [0, 0, Math.sin(frame * 0.08 + i) * 0.22], broken ? 0.95 : 1 - ph * 0.55);
  }
}

// ---------- actors & scenes ----------
type Actor = {char: string; x: number; z: number; s?: number; pose: Pose; expr: Expr; prop?: string; bounce?: boolean; phase?: number; flip?: boolean; y?: number};
const A = (char: string, x: number, z: number, pose: Pose, expr: Expr, extra: Partial<Actor> = {}): Actor => ({char, x, z, pose, expr, ...extra});
type Scene = {
  word: number; camA: V3; camB: V3; lookA: V3; lookB: V3; fov: number; roll: number;
  sky: [string, string, string]; fog: string; sun?: [number, number, number, number]; moon?: boolean; stars?: boolean;
  clock?: [number, number, number, number, number]; // x z hh mm scale
  actors: Actor[]; mode: string; dissolve?: boolean;
};
const DAY: [string, string, string] = ['#3e7fd2', '#7fb3e8', '#cfe4f7'];
const GOLD: [string, string, string] = ['#7a5a9e', '#e88a5c', '#ffd08a'];
const DUSK: [string, string, string] = ['#4a4a8e', '#c96a7a', '#ffb36b'];
const NIGHT: [string, string, string] = ['#141c3e', '#26305e', '#3c4478'];

const SCENES: Scene[] = [
  { // 1 HOOK — frozen joget, clock 18.00, Satpol PP + surat, Dedi at kibot
    word: 0, camA: [0.25, 1.74, 5.65], camB: [0.05, 1.65, 4.95], lookA: [0.05, 1.3, -0.9], lookB: [-0.05, 1.26, -0.8], fov: 75, roll: -0.035,
    sky: GOLD, fog: '#f2b183', sun: [-4.6, 3.4, -11, 1.5], clock: [3.05, -2.75, 18, 0, 1.38], mode: 'hook',
    actors: [
      A('dedi', -1.82, -0.42, 'play', 'panic', {s: 1.34}),
      A('bride', 0.12, -1.25, 'freeze', 'frozen', {s: 1.08}),
      A('groom', 1.02, -1.4, 'freeze', 'frozen', {s: 1.02}),
      A('ibu1', -0.78, -0.85, 'freeze', 'frozen', {s: 1.0}),
      A('ibu2', 1.78, -1.15, 'freeze', 'frozen', {s: 0.96}),
      A('satpol', 1.32, 0.45, 'hold', 'stern', {s: 1.26, prop: 'surat'}),
      A('bapak', -3.05, -1.7, 'freeze', 'frozen', {s: 0.92}),
    ],
  },
  { // 2 Dedi intro / job
    word: 13, camA: [-0.4, 1.75, 3.6], camB: [-0.75, 1.65, 2.9], lookA: [-1.7, 1.25, -0.6], lookB: [-1.9, 1.2, -0.4], fov: 74, roll: 0.03,
    sky: DAY, fog: '#b8d0ec', mode: 'job',
    actors: [
      A('dedi', -2.05, -0.35, 'play', 'smile', {s: 1.15, bounce: true}),
      A('bride', 0.55, -4.35, 'stand', 'smile', {s: 0.95, y: 0.32}),
      A('groom', 1.45, -4.35, 'wave', 'smile', {s: 0.95, y: 0.32}),
      A('ibu3', 1.9, -0.9, 'sit', 'smile'), A('tamu', 2.75, -1.5, 'sit', 'smile'),
      A('anak', -0.7, 0.7, 'joget', 'open', {s: 0.68, bounce: true, phase: 2}),
    ],
  },
  { // 3 Untungnya: tamu ramai, amplop lancar
    word: 22, camA: [2.2, 1.85, 5.2], camB: [1.8, 1.72, 4.5], lookA: [0.1, 1.18, -1.5], lookB: [-0.05, 1.14, -1.35], fov: 76, roll: -0.03,
    sky: DAY, fog: '#b8d0ec', mode: 'ramai',
    actors: [
      A('dedi', -2.05, -0.5, 'play', 'open', {bounce: true}),
      A('ibu1', -0.6, -0.8, 'joget', 'open', {bounce: true}),
      A('ibu2', 0.45, -1.2, 'joget', 'smile', {bounce: true, phase: 1.4}),
      A('bapak', 1.5, -0.7, 'joget', 'smile', {bounce: true, phase: 2.6}),
      A('tamu', 2.4, -0.85, 'hold', 'smile', {prop: 'amplop'}),
      A('anak', -1.5, 0.55, 'joget', 'open', {s: 0.68, bounce: true, phase: 0.8}),
      A('bride', 0.55, -4.35, 'joget', 'smile', {s: 0.92, y: 0.32, bounce: true, phase: 1}),
      A('groom', 1.45, -4.35, 'joget', 'smile', {s: 0.92, y: 0.32, bounce: true, phase: 2.2}),
    ],
  },
  { // 4 Sialnya: aturan baru (sign + surat + clock)
    word: 31, camA: [0.3, 1.74, 5.15], camB: [0.15, 1.65, 4.5], lookA: [0.05, 1.28, -1.2], lookB: [0.15, 1.24, -1.1], fov: 75, roll: -0.03,
    sky: GOLD, fog: '#f2b183', sun: [-5, 3.0, -11, 1.3], clock: [3.0, -2.6, 18, 0, 1.1], mode: 'aturan',
    actors: [
      A('satpol', 1.75, -0.35, 'hold', 'stern', {s: 1.22, prop: 'surat'}),
      A('dedi', -1.35, -1.35, 'stand', 'panic', {s: 1.02}),
      A('bride', -0.35, -2.2, 'stand', 'sad', {s: 0.95}),
      A('groom', 0.5, -2.35, 'stand', 'sad', {s: 0.95}),
      A('ibu1', -2.75, -2.1, 'stand', 'annoyed', {s: 0.9}),
    ],
  },
  { // 5 17.50 keringat dingin + lomba melawan matahari
    word: 42, camA: [-2.3, 2.0, 5.6], camB: [-1.85, 1.85, 4.85], lookA: [0.1, 1.38, -2.0], lookB: [0.05, 1.32, -1.85], fov: 78, roll: -0.04,
    sky: GOLD, fog: '#f2b183', sun: [3.9, 3.1, -11.5, 2.1], clock: [3.15, -2.4, 17, 50, 1.15], mode: 'lomba',
    actors: [
      A('dedi', -2.05, -0.4, 'play', 'panic', {s: 1.12, bounce: true}),
      A('ibu1', -0.7, -0.9, 'joget', 'open', {bounce: true}),
      A('ibu3', 0.4, -1.25, 'joget', 'smile', {bounce: true, phase: 1.6}),
      A('bride', 1.5, -1.5, 'joget', 'smile', {bounce: true, phase: 2.7}),
      A('groom', 2.35, -1.75, 'joget', 'smile', {bounce: true, phase: 0.9}),
      A('anak', -1.35, 0.6, 'joget', 'open', {s: 0.68, bounce: true, phase: 2}),
    ],
  },
  { // 6 Lagu dipotong, joget patung, Satpol PP razia jam
    word: 56, camA: [0.65, 1.78, 4.9], camB: [0.45, 1.68, 4.25], lookA: [0.2, 1.28, -1.2], lookB: [0.1, 1.24, -1.1], fov: 74, roll: 0.03,
    sky: DUSK, fog: '#d98a7a', sun: [-4.8, 2.4, -11, 1.35], clock: [3.0, -2.4, 18, 0, 1.15], mode: 'patung',
    actors: [
      A('ibu1', -1.15, -0.8, 'freeze', 'frozen', {s: 1.08}),
      A('bride', 0.0, -1.15, 'freeze', 'frozen', {s: 1.08}),
      A('groom', 1.05, -1.3, 'freeze', 'frozen', {s: 1.02}),
      A('ibu2', 1.95, -1.55, 'freeze', 'frozen', {s: 0.95}),
      A('dedi', -2.35, -0.35, 'freeze', 'panic', {s: 1.05}),
      A('satpol', 1.92, 0.05, 'hold', 'stern', {s: 1.22, prop: 'surat'}),
      A('anak', -0.45, 0.45, 'freeze', 'frozen', {s: 0.68}),
    ],
  },
  { // 6b Razia jam — Satpol PP dekat kamera, patung di belakang
    word: 70, camA: [1.15, 1.72, 3.9], camB: [0.95, 1.64, 3.35], lookA: [0.55, 1.28, -1.0], lookB: [0.45, 1.24, -0.9], fov: 74, roll: -0.03,
    sky: DUSK, fog: '#d98a7a', sun: [-4.8, 2.4, -11, 1.35], clock: [2.95, -2.6, 18, 0, 1.2], mode: 'razia',
    actors: [
      A('satpol', 1.55, -0.15, 'hold', 'stern', {s: 1.3, prop: 'surat'}),
      A('dedi', -1.55, -0.7, 'freeze', 'panic', {s: 1.12}),
      A('bride', -0.35, -1.5, 'freeze', 'frozen', {s: 1.0}),
      A('groom', 0.6, -1.65, 'freeze', 'frozen', {s: 0.98}),
      A('ibu1', -2.5, -1.6, 'freeze', 'frozen', {s: 0.95}),
    ],
  },
  { // 7 Kenapa aturan: kampung dipaksa ikut pesta (night, pan across houses)
    word: 75, camA: [-1.95, 1.82, 4.55], camB: [1.55, 1.74, 4.35], lookA: [-0.9, 1.32, -2.6], lookB: [1.1, 1.28, -2.8], fov: 78, roll: 0.02,
    sky: NIGHT, fog: '#2c3464', moon: true, stars: true, mode: 'kampung', dissolve: true,
    actors: [
      A('dedi', -3.15, -1.15, 'play', 'open', {s: 1.08, bounce: true}),
      A('ibu1', -2.05, -1.45, 'joget', 'open', {s: 1.05, bounce: true}),
      A('ibu2', -1.15, -1.75, 'joget', 'smile', {s: 1.0, bounce: true, phase: 1.5}),
      A('tetangga', 1.05, -2.3, 'stand', 'annoyed', {s: 1.08}),
      A('bapak', 2.45, -2.5, 'stand', 'annoyed', {s: 1.08}),
      A('tamu', 3.8, -2.3, 'stand', 'sleepy', {s: 1.02}),
      A('anak', 0.05, -2.0, 'stand', 'sleepy', {s: 0.74}),
    ],
  },
  { // 7b Padahal yang diundang cuma 100 orang — tetangga dekat, pesta jauh
    word: 91, camA: [1.7, 1.8, 4.3], camB: [1.45, 1.72, 3.8], lookA: [0.7, 1.3, -2.2], lookB: [0.55, 1.26, -2.05], fov: 76, roll: 0.025,
    sky: NIGHT, fog: '#2c3464', moon: true, stars: true, mode: 'kampung',
    actors: [
      A('tetangga', 1.7, -0.9, 'stand', 'annoyed', {s: 1.22}),
      A('bapak', 2.75, -1.5, 'stand', 'sleepy', {s: 1.05}),
      A('anak', 0.75, -1.15, 'stand', 'sleepy', {s: 0.78}),
      A('dedi', -2.9, -1.7, 'play', 'open', {s: 0.98, bounce: true}),
      A('ibu1', -1.9, -2.0, 'joget', 'open', {s: 0.95, bounce: true}),
      A('ibu2', -1.05, -2.3, 'joget', 'smile', {s: 0.92, bounce: true, phase: 1.5}),
    ],
  },
  { // 8 Tidur nyenyak vs pulang awal / setengah lagu
    word: 97, camA: [0.15, 1.82, 5.3], camB: [-0.1, 1.72, 4.65], lookA: [-0.05, 1.26, -1.7], lookB: [-0.12, 1.22, -1.55], fov: 76, roll: -0.025,
    sky: DUSK, fog: '#d98a7a', sun: [4.9, 2.0, -11, 1.25], mode: 'pulang', dissolve: true,
    actors: [
      A('tetangga', -3.35, -3.3, 'stand', 'sleepy', {s: 0.95}),
      A('dedi', 2.15, -0.7, 'pack', 'sad', {s: 1.08}),
      A('bride', -0.25, -1.25, 'freeze', 'sad', {s: 1.02}),
      A('groom', 0.7, -1.4, 'stand', 'sad'),
      A('ibu1', -1.45, -1.7, 'stand', 'sad', {s: 0.94}),
    ],
  },
  { // 9 Jam enam teng: kabel dicabut, kursi dilipat
    word: 108, camA: [2.35, 1.85, 5.1], camB: [1.9, 1.72, 4.45], lookA: [0.25, 1.22, -1.7], lookB: [0.1, 1.18, -1.55], fov: 76, roll: 0.03,
    sky: DUSK, fog: '#c97a7e', moon: true, mode: 'cabut',
    actors: [
      A('dedi', 0.9, -0.35, 'plug', 'sad', {s: 1.18, prop: 'plug'}),
      A('satpol', 2.35, -1.15, 'stand', 'stern', {s: 1.05}),
      A('bride', -0.6, -1.9, 'stand', 'sad', {s: 0.96}),
      A('groom', 0.25, -2.05, 'stand', 'sad', {s: 0.96}),
      A('ibu2', -1.7, -1.5, 'pack', 'sad', {s: 0.94}),
    ],
  },
  { // 10 Matahari terbenam = MC terakhir, Satpol PP pastikan tak ada encore
    word: 119, camA: [-0.2, 1.95, 6.4], camB: [-0.3, 1.82, 5.5], lookA: [-0.15, 1.5, -2.9], lookB: [-0.2, 1.44, -2.7], fov: 78, roll: 0,
    sky: GOLD, fog: '#f2a56b', sun: [-3.7, 4.75, -12, 2.7], clock: [3.3, -2.8, 18, 0, 1.0], mode: 'mc', dissolve: true,
    actors: [
      A('dedi', -2.05, -0.55, 'plug', 'smile', {s: 1.08, prop: 'plug'}),
      A('satpol', -1.05, -0.75, 'hold', 'stern', {s: 1.1, prop: 'surat'}),
      A('bride', 0.35, -1.5, 'stand', 'smile', {s: 1.0}),
      A('groom', 1.25, -1.6, 'wave', 'smile', {s: 1.0}),
      A('ibu1', 2.3, -1.7, 'wave', 'smile', {s: 0.94}),
    ],
  },
  { // 10b Punchline: tapi matahari terbenam, atau enggak ya Satpol PP
    word: 130, camA: [-0.55, 1.78, 4.35], camB: [-0.7, 1.68, 3.75], lookA: [-0.75, 1.3, -1.1], lookB: [-0.85, 1.26, -1.0], fov: 75, roll: -0.02,
    sky: GOLD, fog: '#f2a56b', sun: [-3.7, 4.2, -12, 2.5], clock: [3.05, -2.7, 18, 0, 1.05], mode: 'mc',
    actors: [
      A('dedi', -2.0, -0.5, 'plug', 'smile', {s: 1.22, prop: 'plug'}),
      A('satpol', -0.72, -0.55, 'hold', 'stern', {s: 1.26, prop: 'surat'}),
      A('bride', 0.65, -1.6, 'wave', 'smile', {s: 1.02}),
      A('groom', 1.55, -1.75, 'wave', 'smile', {s: 1.0}),
      A('ibu1', 2.45, -1.9, 'wave', 'smile', {s: 0.94}),
    ],
  },
];
export const SCENE_STARTS = SCENES.map((s) => Math.round(WORDS[s.word].s * FPS));

function buildScene(idx: number, frame: number, camPos: THREE.Vector3) {
  const sc = SCENES[idx];
  const g = new THREE.Group();
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(new THREE.Color(sc.fog), 16, 42);
  // sky backdrop + celestial
  plane(g, [0, 8, -15], 64, 28, skyTex(...sc.sky));
  if (sc.sun) {
    const [x, y, z, r] = sc.sun;
    plane(g, [x, y, z + 0.4], r * 4.6, r * 4.6, glowTex());
    const disc = new THREE.Mesh(new THREE.CircleGeometry(r, 36), new THREE.MeshBasicMaterial({color: '#ffcf9e'}));
    disc.position.set(x, y, z + 0.5); g.add(disc);
  }
  if (sc.moon) {
    const m = new THREE.Mesh(new THREE.CircleGeometry(0.85, 32), new THREE.MeshBasicMaterial({color: '#f4ecd8'}));
    m.position.set(5.6, 6.4, -14); g.add(m);
    const bite = new THREE.Mesh(new THREE.CircleGeometry(0.72, 32), new THREE.MeshBasicMaterial({color: sc.sky[0]}));
    bite.position.set(6.05, 6.65, -13.9); g.add(bite);
  }
  if (sc.stars) for (let i = 0; i < 70; i++)
    ball(g, [-11 + (i * 37 % 220) / 10, 4.6 + (i * 53 % 55) / 10, -14.2], 0.045, '#ffffff', 1, true);
  // ground: warm dirt + grass edges + red carpet aisle
  const gtex = groundTex(sc.mode === 'kampung');
  gtex.wrapS = gtex.wrapT = THREE.RepeatWrapping; gtex.repeat.set(3, 2);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(40, 26), new THREE.MeshLambertMaterial({map: gtex}));
  ground.rotation.x = -Math.PI / 2; ground.position.set(0, 0, -4); g.add(ground);
  // long golden-hour shadows raking toward camera
  for (let i = 0; i < 7; i++) {
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 4.6),
      new THREE.MeshBasicMaterial({color: 0x4a2a30, transparent: true, opacity: 0.16}));
    sh.rotation.x = -Math.PI / 2; sh.rotation.z = 0.5;
    sh.position.set(-3.6 + i * 1.25, 0.015, 0.4); g.add(sh);
  }
  const carpet = new THREE.Mesh(new THREE.PlaneGeometry(2.05, 9.4), new THREE.MeshBasicMaterial({map: carpetTex()}));
  carpet.rotation.x = -Math.PI / 2; carpet.position.set(0.55, 0.035, -0.5); g.add(carpet);
  box(g, [0.55, 0.012, -0.5], [2.15, 0.025, 9.5], '#7a2e3c', [0, 0, 0], undefined, false);

  const night = sc.mode === 'kampung';
  // background houses + trees (kampung rapat)
  house(g, -6.4, -8.6, 3.6, '#e8d8b8', '#8e4a3a', night);
  house(g, 6.6, -8.8, 3.8, '#d8e2ee', '#5c4a6e', night);
  house(g, 0.4, -10.6, 4.4, '#f0e0c0', '#7a3b2e', night);
  house(g, 3.4, -7.4, 3.2, '#e8cfae', '#6e3a4a', night || sc.mode === 'cabut');
  house(g, -3.2, -7.6, 3.2, '#d8e8d0', '#4a5c6e', night);
  house(g, -8.6, -6.4, 3.0, '#f0dcc0', '#7a4a3a', night, 0.35);
  house(g, 8.8, -6.2, 3.0, '#e2d4ee', '#5c3a5e', night, -0.35);
  tree(g, -5.6, -5.4, 1.25); tree(g, 5.8, -5.2, 1.15); tree(g, -7.4, -2.6, 0.95); tree(g, 7.5, -2.4, 1.0);
  tree(g, -6.6, -8.2, 1.4); tree(g, 6.9, -8.4, 1.35); tree(g, 0.2, -12.6, 1.6);
  bananaTree(g, -6.1, -3.6, 1.05); bananaTree(g, 6.3, -3.4, 0.95); bananaTree(g, -8.2, -0.6, 0.9);
  clothesline(g, 5.9, -6.1, -0.25); clothesline(g, -6.2, -6.3, 0.3);
  motorbike(g, 4.85, -4.7, -0.7, '#c0392b'); motorbike(g, -4.95, -4.9, 0.8, '#2e6fb7');
  for (let i = 0; i < 12; i++) { // bushes along fence line
    const bx = -6.6 + i * 1.2;
    ball(g, [bx, 0.34, -5.95], 0.42, i % 2 ? '#3f7d4e' : '#4c9159', 0.78);
    if (i % 3 === 0) ball(g, [bx + 0.2, 0.55, -5.85], 0.1, '#e88bb0');
  }
  // fence
  for (let i = 0; i < 15; i++) box(g, [-7 + i, 0.42, -6.3], [0.09, 0.85, 0.09], '#8a6a48');
  box(g, [0, 0.68, -6.3], [14.4, 0.09, 0.06], '#7a5c3e', [0, 0, 0], undefined, false);

  // main tent + pelaminan + banner
  tent(g, 0, -2.9, 8.6, 5.6, 3.35, night || ['mc', 'cabut', 'patung', 'razia', 'pulang', 'hook', 'aturan'].includes(sc.mode), frame);
  pelaminan(g, 0.55, -5.15);
  plane(g, [0, 3.32, -0.62], 3.55, 0.67, bannerTex());
  speakerStack(g, -3.85, -3.3, 0.35);
  speakerStack(g, 4.0, -3.3, -0.35);
  kibot(g, -2.05, 0.28, 0.18);
  // cables on ground (kibot -> speaker), always clear of feet paths
  cable(g, [[-2.5, 0.75, 0.15], [-3.0, 0.06, -0.7], [-3.55, 0.05, -1.9], [-3.8, 0.35, -3.0]]);
  cable(g, [[-1.6, 0.7, 0.3], [-0.9, 0.05, 0.75], [0.6, 0.05, 0.95], [2.2, 0.05, 0.7]], '#33304a');
  // chairs: rows right + left, or folded stacks in packing scenes
  const chairCols = ['#2e6fb7', '#c0392b', '#2e8b6e', '#e8a13a'];
  if (sc.mode === 'cabut' || sc.mode === 'pulang' || sc.mode === 'mc') {
    for (let i = 0; i < 5; i++) plasticChair(g, 3.15 + i * 0.16, -0.55 - i * 0.1, chairCols[i % 4], -0.5, true);
    plasticChair(g, -3.2, -0.6, chairCols[0], 0.7); plasticChair(g, -3.35, -1.5, chairCols[1], 0.9);
    if (sc.mode === 'mc') { plasticChair(g, 2.9, 0.75, chairCols[2], -2.6); plasticChair(g, -2.9, 0.9, chairCols[3], 2.4); }
  } else {
    for (let r = 0; r < 2; r++) for (let i = 0; i < 3; i++)
      plasticChair(g, 2.55 + i * 0.78, 0.55 - r * 1.05, chairCols[(i + r) % 4], Math.PI + (i - 1) * 0.14);
    plasticChair(g, -3.35, 0.75, chairCols[1], 2.7); plasticChair(g, -3.5, -0.35, chairCols[2], 2.9);
  }
  for (let i = 0; i < 42; i++) { // confetti on carpet/ground
    const cf = new THREE.Mesh(new THREE.CircleGeometry(0.045, 8),
      new THREE.MeshBasicMaterial({color: ['#ffd84a', '#e88bb0', '#7fb3d5', '#ffffff'][i % 4]}));
    cf.rotation.x = -Math.PI / 2;
    cf.position.set(-2.6 + (i * 37 % 58) / 10, 0.07, 1.9 - (i * 29 % 52) / 10); g.add(cf);
  }
  for (const px of [-2.95, 3.05]) { // flower pots foreground corners
    cyl(g, [px, 0.22, 2.3], 0.3, 0.44, '#a85a3a');
    ball(g, [px, 0.62, 2.3], 0.38, '#3f7d4e', 0.8);
    for (let i = 0; i < 6; i++) ball(g, [px + Math.cos(i * 2.2) * 0.3, 0.78 + (i % 2) * 0.14, 2.3 + Math.sin(i * 2.2) * 0.26], 0.11, ['#e88bb0', '#ffd84a', '#ffffff'][i % 3]);
  }
  tableSet(g, 3.35, 1.55, -0.4);
  tableSet(g, -3.6, 1.7, 0.5);
  if (!['cabut', 'mc', 'pulang'].includes(sc.mode)) amplopBox(g, 2.62, 0.35, -0.35);
  if (sc.mode === 'aturan') { // big explainer sign, clear of faces (left foreground)
    cyl(g, [-1.02, 0.5, 0.62], 0.05, 1.0, '#5c3d24');
    plane(g, [-1.02, 1.5, 0.62], 1.3, 1.04, signTex(), [0, 0.14, -0.02]);
    shadowBlob(g, -1.02, 0.62, 0.45);
  }
  if (sc.mode === 'kampung') { // sound waves from tent to houses + distant dusun lights
    for (let i = 0; i < 3; i++) {
      const r = 1.1 + ((frame * 0.02 + i * 0.55) % 1.65);
      const ring = new THREE.Mesh(new THREE.RingGeometry(r, r + 0.09, 40, 1, -0.7, 1.4),
        new THREE.MeshBasicMaterial({color: '#ffd84a', transparent: true, opacity: 0.75 - r * 0.22, side: THREE.DoubleSide}));
      ring.position.set(-3.4, 1.9, -2.6); ring.rotation.z = 0.2; g.add(ring);
    }
    notes(g, -3.2, 2.2, -2.2, frame, 4);
  }
  if (sc.mode === 'cabut') { // unplugged cable, plug held away from socket
    cable(g, [[1.35, 0.95, -0.1], [1.9, 0.35, 0.35], [2.5, 0.06, 0.75], [3.2, 0.06, 0.55]]);
    box(g, [3.35, 0.16, 0.5], [0.34, 0.32, 0.3], '#33304a'); // socket box, plug held away = gap visible
  }
  if (sc.mode === 'pulang') { // kibot case + zzz over sleeping neighbour house side
    box(g, [2.95, 0.32, -0.15], [1.15, 0.62, 0.42], '#26262f', [0, -0.35, 0]);
    box(g, [2.95, 0.66, -0.15], [0.5, 0.08, 0.1], '#ffd84a', [0, -0.35, 0], undefined, false);
    plane(g, [-3.2, 2.3 + Math.sin(frame * 0.06) * 0.07, -3.2], 0.85, 0.68, zzzTex());
  }
  if (sc.mode === 'mc') { // kabel tercabut di tangan Dedi + mic stand — matahari jadi MC, tak ada encore
    cable(g, [[-1.45, 1.05, -0.35], [-0.9, 0.4, 0.25], [-0.15, 0.06, 0.7], [0.55, 0.06, 0.55]]);
    box(g, [0.72, 0.16, 0.5], [0.34, 0.32, 0.3], '#33304a');
    cyl(g, [1.15, 0.75, 1.15], 0.035, 1.5, '#23232e');
    cyl(g, [1.15, 0.04, 1.15], 0.3, 0.07, '#23232e');
    ball(g, [1.15, 1.62, 1.15], 0.14, '#45455c');
    cable(g, [[1.15, 1.45, 1.15], [1.5, 0.5, 1.5], [2.2, 0.05, 1.8]]);
  }
  if (sc.clock) bigClock(g, sc.clock[0], sc.clock[1], sc.clock[2], sc.clock[3], sc.clock[4]);
  if (['job', 'ramai', 'joget', 'lomba'].includes(sc.mode)) notes(g, -1.7, 1.9, -0.9, frame, 5);
  if (sc.mode === 'patung' || sc.mode === 'razia') notes(g, -0.4, 2.3, -1.5, 0, 3, true);
  if (sc.mode === 'lomba') { // sweat drops around Dedi
    for (let i = 0; i < 6; i++) {
      const ph = (frame * 0.03 + i / 6) % 1;
      ball(g, [-1.95 + Math.sin(i * 2.4) * 0.42, 2.15 - ph * 0.75, -0.35], 0.05, '#7fd4ff', 1.5, true);
    }
  }
  // seated guest rows under tent sides (crowd depth, clear of actor paths)
  const crowd: [string, number, number, Expr][] = night
    ? [['ibu4', -3.55, -2.9, 'sleepy'], ['bapak2', 3.6, -3.0, 'annoyed']]
    : [['ibu4', -3.55, -2.7, 'smile'], ['tamu2', -3.6, -3.7, 'smile'], ['bapak2', 3.6, -2.8, 'smile'],
       ['ibu5', 3.65, -3.8, 'open'], ['anak2', -3.45, -1.75, 'open']];
  if (!['job'].includes(sc.mode)) for (const [ch, cx2, cz2, ex] of crowd) {
    plasticChair(g, cx2, cz2, '#2e6fb7', Math.PI);
    const hh = 1.5;
    const card = plane(g, [cx2, hh / 2 + 0.28, cz2 + 0.05], hh * 0.625, hh, charTex(ch, 'sit', ex));
    card.rotation.y = Math.atan2(camPos.x - cx2, camPos.z - cz2);
    shadowBlob(g, cx2, cz2, 0.4);
  }
  // FOREGROUND: backs of guests + chair backs + snack props fill the lower frame
  const fg: [string, string, string, number, number, number][] = [
    ['hijab', '#e88bb0', '#c94f7c', -2.5, 3.25, 1.95],
    ['peci', '#17120e', '#7a4a21', 2.65, 3.4, 2.0],
    ['sanggul', '#241610', '#3f7d4e', -3.7, 2.45, 1.45],
    ['hijab', '#f5d76e', '#e8a13a', 3.85, 2.55, 1.5],
  ];
  if (sc.mode !== 'job') for (const [kind, hair, body, fx0, fz0, fs] of fg) {
    // keep foreground backs at a safe distance from the (moving) camera
    const fz = Math.min(fz0, camPos.z - 2.35);
    const fx = camPos.x + Math.sign(fx0 - camPos.x || 1) * Math.max(Math.abs(fx0 - camPos.x), 2.35);
    const card = plane(g, [fx, 0.55 * fs, fz], 1.05 * fs, 1.31 * fs, backTex(kind, hair, body));
    card.rotation.y = Math.atan2(camPos.x - fx, camPos.z - fz);
    shadowBlob(g, fx, fz, 0.55 * fs);
  }
  plasticChair(g, -1.75, 2.5, '#c0392b', Math.PI + 0.35);
  plasticChair(g, 1.95, 2.65, '#2e8b6e', Math.PI - 0.3);
  // snack boxes, aqua cups, plates scattered near foreground chairs
  for (let i = 0; i < 8; i++) {
    const px = -2.3 + (i * 53 % 46) / 10, pz = 2.15 + (i % 3) * 0.42;
    if (Math.abs(px - 0.55) < 0.95) continue;
    if (i % 2) { box(g, [px, 0.07, pz], [0.24, 0.14, 0.18], ['#fff6dd', '#e88bb0', '#7fb3d5'][i % 3], [0, i * 0.7, 0]); }
    else { cyl(g, [px, 0.07, pz], 0.055, 0.14, '#cfe8f7'); cyl(g, [px, 0.145, pz], 0.058, 0.015, '#ffffff'); }
  }
  for (let i = 0; i < 16; i++) { // grass tufts + stones foreground
    const px = -4.2 + (i * 61 % 84) / 10, pz = 1.6 + (i * 37 % 22) / 10;
    if (Math.abs(px - 0.55) < 1.0) continue;
    const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.34, 7), mat(i % 2 ? '#5da868' : '#4c9159'));
    tuft.position.set(px, 0.16, pz); g.add(tuft);
    if (i % 3 === 0) ball(g, [px + 0.3, 0.06, pz + 0.15], 0.09, '#9a8a7a', 0.6);
  }
  // golden-hour god rays (subtle translucent shafts from sun side)
  if (sc.sun && !night) for (let i = 0; i < 3; i++) {
    const ray = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 9),
      new THREE.MeshBasicMaterial({color: 0xffd9a8, transparent: true, opacity: 0.1 - i * 0.025, depthWrite: false, side: THREE.DoubleSide}));
    ray.position.set(sc.sun[0] * 0.55 + i * 1.7, 3.4, -4.5 + i * 0.8);
    ray.rotation.z = 0.62; g.add(ray);
  }
  // actors (billboard cards, contact shadows, feet planted)
  for (const a of sc.actors) {
    const h = 1.78 * (a.s ?? 1);
    const dancing = a.pose === 'joget' && a.bounce;
    // Referensi joget bubub: grup sinkron menghadap kamera, kedua tangan
    // setinggi kepala melambai kiri-kanan per beat, goyang pinggul+bahu,
    // langkah kecil di tempat. Semua penari satu fase (serempak).
    const beat = Math.floor(frame / 12) % 4; // ~150bpm wave cycle
    const pose: Pose = dancing ? (beat === 0 ? 'jogetL' : beat === 2 ? 'jogetR' : beat === 3 && Math.floor(frame / 48) % 3 === 2 ? 'jogetDown' : 'joget') : a.pose;
    const sway = dancing ? Math.sin(frame * Math.PI / 12) : 0;
    const bounce = dancing
      ? Math.abs(Math.sin(frame * Math.PI / 12)) * 0.07
      : a.bounce ? Math.abs(Math.sin(frame * 0.32 + (a.phase ?? 0))) * 0.085 : 0;
    shadowBlob(g, a.x, a.z, 0.42 * (a.s ?? 1));
    const card = plane(g, [a.x + sway * 0.05, h / 2 + bounce + (a.y ?? 0), a.z], h * 0.625, h, charTex(a.char, pose, a.expr, a.prop));
    card.rotation.y = Math.atan2(camPos.x - a.x, camPos.z - a.z);
    if (dancing) card.rotation.z = sway * 0.05; // bahu+pinggul goyang, kepala ikut miring
    if (a.flip) card.scale.x = -1;
  }
  scene.add(g);
  // warm key + fill (painted look, no crushed blacks)
  scene.add(new THREE.AmbientLight(night ? 0xdfe8ff : 0xffe6c4, night ? 1.0 : 1.28));
  const sun = new THREE.DirectionalLight(night ? 0xbcd0ff : 0xffc98a, night ? 0.75 : 1.65);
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
  const {idx, t} = sceneAt(frame);
  const sc = SCENES[idx];
  const e = smooth(Math.min(1, t * 1.15)); // sentak lalu merayap: most move early, creep continues
  const camPos = new THREE.Vector3(
    lerp(sc.camA[0], sc.camB[0], e), lerp(sc.camA[1], sc.camB[1], e), lerp(sc.camA[2], sc.camB[2], e));
  const look = new THREE.Vector3(
    lerp(sc.lookA[0], sc.lookB[0], e), lerp(sc.lookA[1], sc.lookB[1], e), lerp(sc.lookA[2], sc.lookB[2], e));
  const cam = new THREE.PerspectiveCamera(sc.fov, 1080 / 1920, 0.1, 80);
  cam.position.copy(camPos); cam.lookAt(look); cam.rotateZ(sc.roll);
  renderer.render(buildScene(idx, frame, camPos), cam);
}

// ---------- captions (1-3 words, spoken word yellow, ~66% height) ----------
type Group = {words: Word[]; s: number; e: number};
const GROUPS: Group[] = (() => {
  const out: Group[] = []; let cur: Word[] = [];
  const flush = () => { if (cur.length) { out.push({words: cur, s: cur[0].s, e: cur[cur.length - 1].e}); cur = []; } };
  for (const w of WORDS) {
    const chars = cur.reduce((n, x) => n + x.w.length + 1, 0) + w.w.length;
    if (cur.length >= 3 || chars > 16) flush();
    cur.push(w);
    if (/[.,?:]$/.test(w.w)) flush();
  }
  flush(); return out;
})();
const Captions: React.FC<{frame: number}> = ({frame}) => {
  const t = frame / FPS;
  const grp = GROUPS.find((g) => t >= g.s - 0.03 && t <= g.e + 0.12);
  if (!grp) return null;
  return (
    <div style={{position: 'absolute', top: '63%', left: 0, right: 0, display: 'flex', justifyContent: 'center', gap: 46, padding: '0 70px', flexWrap: 'wrap'}}>
      {grp.words.map((w, i) => {
        const active = t >= w.s - 0.03 && t <= w.e + 0.05;
        return (
          <span key={i} style={{
            fontFamily: '"Baloo 2", sans-serif', fontWeight: 800, fontSize: 92, lineHeight: 1.05,
            color: active ? '#ffd84a' : '#ffffff', textTransform: 'uppercase',
            transform: active ? 'scale(1.12)' : 'scale(1)',
            WebkitTextStroke: `8px ${INK}`, paintOrder: 'stroke fill',
            textShadow: `0 8px 0 ${INK}, 0 12px 26px rgba(0,0,0,0.45)`,
          }}>{w.w.replace(/[.,:;]$/, '')}</span>
        );
      })}
    </div>
  );
};
const HookTitle: React.FC<{frame: number; cover?: boolean}> = ({frame, cover}) => {
  const show = cover || frame < 140;
  if (!show) return null;
  const fade = cover ? 1 : frame > 120 ? 1 - (frame - 120) / 20 : 1;
  const pop = cover ? 1 : 0.82 + 0.18 * smooth(frame / 9);
  return (
    <div style={{position: 'absolute', top: 0, left: 0, right: 0, paddingTop: cover ? 120 : 84, opacity: fade,
      background: 'linear-gradient(rgba(20,10,24,0.55), rgba(20,10,24,0))', textAlign: 'center'}}>
      <div style={{transform: `rotate(-3deg) scale(${pop})`, fontFamily: '"Baloo 2", sans-serif', fontWeight: 800, lineHeight: 0.98}}>
        <div style={{fontSize: cover ? 190 : 168, color: '#ffffff', WebkitTextStroke: `14px ${INK}`, paintOrder: 'stroke fill', textShadow: `0 12px 0 ${INK}`}}>BUBAR</div>
        <div style={{fontSize: cover ? 190 : 168, color: '#ffd84a', WebkitTextStroke: `14px ${INK}`, paintOrder: 'stroke fill', textShadow: `0 12px 0 ${INK}`}}>JAM 6?!</div>
      </div>
    </div>
  );
};

export const Hajatan: React.FC<{captions?: boolean; cover?: boolean}> = ({captions = true, cover = false}) => {
  const frame = useCurrentFrame();
  const canvasA = useRef<HTMLCanvasElement>(null);
  const canvasB = useRef<HTMLCanvasElement>(null);
  const renderers = useRef<{a?: THREE.WebGLRenderer; b?: THREE.WebGLRenderer}>({});
  const [handle] = React.useState(() => delayRender('hajatan-frame'));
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
    const {idx, local} = sceneAt(frame);
    const dissolving = SCENES[idx].dissolve && local < 8 && idx > 0;
    const ra = mk(canvasA.current, 'a'); const rb = mk(canvasB.current, 'b');
    if (ra) renderInto(ra, dissolving ? SCENE_STARTS[idx] - 1 : frame);
    if (rb) renderInto(rb, frame);
    if (canvasB.current) canvasB.current.style.opacity = dissolving ? String((local + 1) / 8) : '1';
    continueRender(handle);
  }, [frame, handle]);
  return (
    <AbsoluteFill style={{background: '#1c1420'}}>
      <canvas ref={canvasA} width={1080} height={1920} style={{position: 'absolute', inset: 0, width: '100%', height: '100%'}} />
      <canvas ref={canvasB} width={1080} height={1920} style={{position: 'absolute', inset: 0, width: '100%', height: '100%'}} />
      <div style={{position: 'absolute', inset: 0, pointerEvents: 'none',
        background: 'radial-gradient(ellipse at 50% 42%, rgba(255,190,120,0.10) 0%, rgba(0,0,0,0) 55%, rgba(30,14,24,0.34) 100%)'}} />
      <HookTitle frame={frame} cover={cover} />
      {captions && !cover && <Captions frame={frame} />}
    </AbsoluteFill>
  );
};
