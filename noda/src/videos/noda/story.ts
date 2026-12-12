// Loxus Fabric Cleaner (Bima) — timing VO Bram asli 40,986 dtk (SRT bubub, watermark dibuang).
// v4: hook masalah sejak frame 1 (kemeja bersih + mangkuk sambal di tangan), aksi dianimasikan
// mengikuti VO (ciprat ~11,0 dtk, kucek 12,9-15,9, rendam 24,5-27,3, memudar 27,3-28,5,
// tes-dulu 33,7-37,3, pertanyaan 37,7-40,7). VO tidak dipercepat/dipangkas; ekor visual bervariasi.
export const TOTAL = 1255; // 41,8 dtk
export const FPS = 30;
export const D0 = 0;
export type V3 = [number, number, number];
export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
export const smooth = (x: number) => { const u = clamp01(x); return u * u * (3 - 2 * u); };
export const easeOut = (u: number) => 1 - (1 - clamp01(u)) ** 4;
const lerp = (a: number, b: number, u: number) => a + (b - a) * u;
const seg = (f: number, a: number, b: number) => smooth((f - a) / (b - a));
export type Light = "day" | "golden";
export type ShotDef = { id: number; a: number; b: number; light: Light; crowd: string; tau: (t: number) => number; towns?: boolean };
export const shotAt = (f: number) => SHOTS.find((s) => f >= s.a && f < s.b) ?? SHOTS[SHOTS.length - 1];
export const layersAt = (f: number): { id: number; alpha: number }[] => {
  for (const s of SHOTS) {
    const x = XFADE[s.id];
    if (x && f >= s.a - x / 2 && f < s.a + x / 2) return [{ id: s.id - 1, alpha: 1 }, { id: s.id, alpha: (f - (s.a - x / 2) + 1) / (x + 1) }];
  }
  return [{ id: shotAt(f).id, alpha: 1 }];
};

export const SHOTS: ShotDef[] = [
  { id: 1, a: 0, b: 280, light: "day", crowd: "rapi", tau: (t) => t },
  { id: 2, a: 280, b: 480, light: "day", crowd: "sambal", tau: (t) => t },
  { id: 3, a: 480, b: 620, light: "day", crowd: "lemari", tau: (t) => t },
  { id: 4, a: 620, b: 810, light: "day", crowd: "rendam", tau: (t) => t },
  { id: 5, a: 810, b: 955, light: "golden", crowd: "bersih", tau: (t) => t },
  { id: 6, a: 955, b: TOTAL, light: "day", crowd: "hero", tau: (t) => t },
];
export const XFADE: Record<number, number> = { 5: 10 };
/** flash putih tepat saat cipratan mengenai dada ("nyiprat" 10,98 dtk = f329, kontak ~f340) */
export const FLASH_AT = 340;
export const CHIPS = { hook: [0, 84] as const, rendam: [752, 808] as const, tes: [1012, 1122] as const };
/** beat aksi bersama cast.ts/world.ts (frame @30fps, selaras kata VO) */
export const ACT = {
  bowlDown: [140, 205] as const,      // mangkuk ditaruh, Bima melangkah keluar (sepatu terlihat)
  scoop: [292, 330] as const,         // sendok menyendok sambal
  splash: [330, 348] as const,        // cipratan meluncur ke dada
  react: [348, 398] as const,         // kaget, tangan melayang di atas noda
  kucek: [398, 478] as const,         // dua tangan mengucek, noda melebar
  bottleHero: [620, 695] as const,    // kemasan Loxus diangkat, label terbaca
  pourCup: [695, 742] as const,       // takaran dituang botol -> gelas takar
  pourBasin: [742, 778] as const,     // gelas takar -> baskom
  soakHands: [778, 810] as const,     // tangan menekan kemeja di baskom bergelembung
  rinse: [818, 892] as const,         // dibilas, noda memudar bertahap (bukan hilang instan)
  cleanWear: [898, 955] as const,     // kemeja balik bersih, dipakai lagi
  testDab: [1012, 1122] as const,     // tes sedikit di bagian dalam baju
  walkOut: [1128, 1196] as const,     // pakai kemeja bersih, berangkat ke pintu
  question: [1196, TOTAL] as const,   // pertanyaan ke kamera: ganti baju vs bersihkan
};
/** stain: 0 bersih -> 1 cipratan -> 1,6 melebar dikucek -> memudar bertahap saat rendam+bilas -> 0 */
export const nodaAt = (id: number, f: number) => ({
  stain:
    id === 2 ? seg(f, 340, 354) * (1 + 0.6 * seg(f, 405, 470)) :
    id === 3 ? 1.6 :
    id === 4 ? 1.35 - 0.75 * seg(f, 738, 808) :
    id === 5 ? 0.6 * (1 - seg(f, 820, 888)) ** 1.25 : 0,
  soak: id === 4 ? seg(f, 742, 782) : 0,
  bubbles: id === 4 ? seg(f, 752, 798) : id === 5 ? 0.35 * (1 - seg(f, 818, 872)) : 0,
});

// ---------------- camera (template grammar) ----------------
// Framing v4: aksi kunci (wajah/dada/mangkuk/botol/baskom) di paruh atas frame; caption karaoke
// (tengah 66%) jatuh di area meja depan/pinggang-kaki, bukan menimpa dada/produk. Kamera lebar
// dekat (fov 44-47) dan selalu bergerak: push-in pelan + geser antar-beat di tiap shot.
export type Cam = { pos: V3; look: V3; fov: number; roll: number };
type Shot = Partial<Cam> & { pos: V3; look: V3 };
type Key = { f: number; dur?: number; cut?: boolean; s: (f: number) => Shot };
export const glide = (u: number) => { const x = clamp01(u); return x * x * x * (x * (6 * x - 15) + 10); };
const mix = (a: Cam, b: Cam, k: number): Cam => ({
  pos: a.pos.map((v, i) => v + (b.pos[i] - v) * k) as V3, look: a.look.map((v, i) => v + (b.look[i] - v) * k) as V3,
  fov: a.fov + (b.fov - a.fov) * k, roll: a.roll + (b.roll - a.roll) * k,
});
const full = (c: Shot): Cam => ({ fov: 40, roll: 0, ...c });
const run = (keys: Key[], f: number) => {
  let cur = full(keys[0].s(f));
  for (let i = 1; i < keys.length; i++) {
    const k = keys[i];
    if (f < k.f) break;
    cur = k.cut ? full(k.s(f)) : mix(cur, full(k.s(f)), glide((f - k.f) / (k.dur ?? 24)));
  }
  return cur;
};
const T = (f: number) => f / FPS;
const pushK = (f: number, f0: number, rate: number, punch = 0, n = 35) => {
  const x = Math.max(0, f - f0);
  let s = rate * x;
  if (punch > rate) for (let i = 0; i < Math.min(x, n); i++) s += (punch - rate) * Math.max(0, Math.min(1, (i + 0.5) / 8, (n - i - 0.5) / 8));
  return Math.exp(-s);
};
const dolly = (pos: V3, look: V3, k: number, rest: Partial<Cam> = {}): Shot =>
  ({ pos: [look[0] + (pos[0] - look[0]) * k, look[1] + (pos[1] - look[1]) * k, look[2] + (pos[2] - look[2]) * k], look, ...rest });

// Shot 1 hook: dekat dada/wajah Bima (kemeja bersih kanan-tengah), mangkuk sambal di tangan kiri
// foreground; judul di atas kepala. Lalu pull-back mengikuti langkah keluar + sepatu + tas.
const S1a = (f: number) => dolly([-0.4, 1.72, -2.15], [0.32, 1.1, 0.95], pushK(f, 0, 0.0022), { fov: 46 });
const S1b = (f: number) => dolly([-0.95, 1.52, -3.95], [0.62, 0.98, 0.8], pushK(f, 140, 0.0016, 0.004, 30), { fov: 44, roll: -0.02 });
const S1c = (f: number) => dolly([0.15, 1.58, -3.55], [1.08, 1.05, 0.7], pushK(f, 222, 0.0018), { fov: 44, roll: 0.02 });
// Shot 2: close sendok->cipratan->dada, lalu geser sisi untuk kucek dua tangan.
const S2a = (f: number) => dolly([-0.62, 1.6, -2.55], [0.22, 1.14, 0.85], pushK(f, 280, 0.002), { fov: 46 });
const S2b = (f: number) => dolly([0.95, 1.52, -2.7], [0.35, 1.08, 0.85], pushK(f, 398, 0.0016, 0.004, 26), { fov: 45, roll: 0.025 });
// Shot 3: lemari kiri terbaca (baju gantung + lipatan), Bima kanan mengendus/fanning.
const S3a = (f: number) => dolly([-0.7, 1.64, -2.35], [-1.7, 1.32, 2.0], pushK(f, 480, 0.0018), { fov: 48 });
const S3b = (f: number) => dolly([-1.15, 1.66, -1.85], [-1.85, 1.28, 2.1], pushK(f, 552, 0.0016), { fov: 48, roll: -0.02 });
// Shot 4: botol hero dekat, lalu top-down miring ke baskom (tuang + rendam terlihat dari atas).
const S4a = (f: number) => dolly([-0.5, 1.72, -2.8], [0.38, 1.14, 0.95], pushK(f, 620, 0.002), { fov: 46 });
const S4b = (f: number) => dolly([-0.72, 2.55, -2.75], [0.22, 0.92, 0.45], pushK(f, 695, 0.0016), { fov: 46, roll: -0.02 });
const S4c = (f: number) => dolly([0.78, 2.35, -2.55], [0.28, 0.95, 0.5], pushK(f, 778, 0.0018, 0.0035, 24), { fov: 45, roll: 0.02 });
// Shot 5: kemeja diangkat dibilas close-up noda memudar, lalu pull-back bangga bersih.
const S5a = (f: number) => dolly([-0.3, 1.72, -2.0], [0.38, 1.18, 0.95], pushK(f, 810, 0.002), { fov: 46, roll: -0.02 });
const S5b = (f: number) => dolly([-0.45, 1.66, -2.35], [0.4, 1.12, 0.9], pushK(f, 898, 0.0016), { fov: 45, roll: 0.02 });
// Shot 6 ekor bervariasi: tes hem close -> jalan berangkat (pan kanan) -> pertanyaan ke kamera.
const S6a = (f: number) => dolly([-0.35, 1.66, -2.1], [0.38, 1.14, 0.92], pushK(f, 955, 0.0018), { fov: 46 });
const S6b = (f: number) => dolly([0.35, 1.58, -3.9], [1.3, 1.02, 0.7], pushK(f, 1128, 0.0014), { fov: 44 });
const S6c = (f: number) => dolly([1.62, 1.58, -1.5], [2.24, 1.32, 0.66], pushK(f, 1196, 0.002, 0.0035, 28), { fov: 46, roll: 0.02 });
const CAMS: Record<number, Key[]> = {
  1: [{ f: 0, s: S1a }, { f: 140, dur: 42, s: S1b }, { f: 222, dur: 34, s: S1c }],
  2: [{ f: 280, s: S2a }, { f: 398, dur: 34, s: S2b }],
  3: [{ f: 480, s: S3a }, { f: 552, dur: 34, s: S3b }],
  4: [{ f: 620, s: S4a }, { f: 695, dur: 36, s: S4b }, { f: 778, dur: 30, s: S4c }],
  5: [{ f: 810, s: S5a }, { f: 898, dur: 36, s: S5b }],
  6: [{ f: 955, s: S6a }, { f: 1128, dur: 38, s: S6b }, { f: 1196, dur: 34, s: S6c }],
};
const KICKS: [number, number][] = [[342 / FPS, 0.55]];
export const kickAt = (t: number) => {
  let a = 0;
  for (const [t0, g] of KICKS) { const n = Math.floor((t - t0) * FPS + 1e-6); if (n >= 0 && n < 7) a += g * (n % 2 ? -1 : 1) * (1 - n / 7) ** 1.5; }
  return a;
};
const F = (x: number, y: number, z: number) => () => [x, y, z] as V3;
export const DOF: Dof[] = [
  { f: 0, cInf: 9, focus: F(0.35, 1.15, 0.95) }, { f: 280, cInf: 11, focus: F(0.3, 1.12, 0.85) },
  { f: 480, cInf: 9, focus: F(-1.6, 1.3, 1.8) }, { f: 620, cInf: 11, focus: F(0.35, 1.05, 0.8) },
  { f: 810, cInf: 9, focus: F(0.4, 1.1, 0.9) }, { f: 955, cInf: 10, focus: F(0.5, 1.1, 0.85) },
];

export const camAt = (id: number, f: number): Cam => {
  const c = run(CAMS[id], f), a = kickAt(T(f));
  if (!a) return c;
  const d: V3 = [c.look[0] - c.pos[0], c.look[1] - c.pos[1], c.look[2] - c.pos[2]];
  const L = Math.hypot(...d), h = Math.hypot(d[0], d[2]) || 1;
  const m = (3 / 640) * Math.tan((c.fov * Math.PI) / 360) * L * a;
  return { ...c, look: [c.look[0] - (d[2] / h) * m, c.look[1] + 0.6 * m, c.look[2] + (d[0] / h) * m], roll: c.roll + a * 0.004 };
};
export const keyEnd = (id: number, f: number) => {
  let e = 0;
  for (const k of CAMS[id]) if (f >= k.f) e = k.f + (k.cut ? 0 : k.dur ?? 24);
  return Math.max(f, e);
};
export type Dof = { f: number; dur?: number; cInf: number; focus?: (f: number) => V3 };
export const dofAt = (f: number) => {
  let i = 0; while (i + 1 < DOF.length && f >= DOF[i + 1].f) i++;
  const d = DOF[i], p = DOF[Math.max(0, i - 1)];
  const k = d.dur ? Math.min(1, (f - d.f) / d.dur) : 1;
  return { cInf: p.cInf + (d.cInf - p.cInf) * k, focus: d.focus };
};
export const focusAt = (id: number, f: number): V3 => {
  const d = dofAt(f);
  return d.focus ? d.focus(f) : camAt(id, f).look;
};
export type Fg = { a: number; b: number; kit: string; pos: V3; s?: number; yaw?: number };
export const FOREGROUND: Fg[] = [];
export { lerp, seg };
