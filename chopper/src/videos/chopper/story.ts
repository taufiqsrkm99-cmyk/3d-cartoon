// Chopper LUNALIFE 700ml (Raka) — timing VO Bram asli 46,524 dtk (SRT bubub, watermark dibuang).
export const TOTAL = 1420; // 47,3 dtk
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
  { id: 1, a: 0, b: 270, light: "day", crowd: "hook", tau: (t) => t },
  { id: 2, a: 270, b: 560, light: "day", crowd: "nangis", tau: (t) => t },
  { id: 3, a: 560, b: 785, light: "day", crowd: "masuk", tau: (t) => t },
  { id: 4, a: 785, b: 960, light: "day", crowd: "pencet", tau: (t) => t },
  { id: 5, a: 960, b: 1095, light: "day", crowd: "makan", tau: (t) => t }, // v5: golden menggelapkan ungu + bawah kosong; siang terang
  { id: 6, a: 1095, b: TOTAL, light: "day", crowd: "hero", tau: (t) => t },
];
export const XFADE: Record<number, number> = { 5: 10 };
export const FLASH_AT = 270;
// hook mulai -8 supaya judul sudah opacity penuh di frame 0 (fade Root 8 frame)
export const CHIPS = { hook: [-8, 78] as const, wadah: [640, 780] as const, pencet: [800, 945] as const, tips: [1105, 1235] as const };
/** chopper dynamics: bahan jatuh masuk (u per bahan di world), tutup, putaran pisau, tekan tombol */
export const chopAt = (id: number, f: number) => ({
  show: id >= 3,
  // chopper meluncur masuk di atas meja dari kanan (sejajar Raka) pada awal shot 3
  slide: id === 3 ? seg(f, 562, 642) : id > 3 ? 1 : 0,
  masuk: id === 3 ? seg(f, 650, 775) : id > 3 ? 1 : 0,
  tutup: id === 4 ? seg(f, 790, 835) : id > 4 ? 1 : 0,
  spin: id === 4 ? seg(f, 845, 880) * (1 - seg(f, 935, 960)) : 0,
  halus: id === 4 ? seg(f, 855, 940) : id > 4 ? 1 : 0,
  press: id === 4 ? seg(f, 838, 855) * (1 - seg(f, 940, 958)) : 0,
  steam: id === 5 ? seg(f, 960, 1010) : id === 6 ? seg(f, 1215, 1250) * (1 - seg(f, 1295, 1310)) : 0,
});

// ---------------- camera (template grammar) ----------------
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

// Kamera lebar-dekat, selalu DI BAWAH plafon ruangan (pelat plafon y=4,35; lampu gantung y~3,5).
// v4: S3 lama y=4,9/4,2 di atas plafon -> segmen putih 18,67-19,50 dtk. Sekarang maks y=1,78.
// Putaran 2: Raka di belakang meja (x=0,48, z=1,45; +x = kiri layar), prop di x~0,10, z~1,0.
// Sumbu look x~0,0-0,28 supaya kepala Raka (setengah lebar 0,24) utuh di dalam frame 9:16
// di semua shot; shot berdua (2/5/6b) lebih lebar agar teman (x=-0,62) ikut utuh.
// v5: kamera dilonggarkan (proyeksi dicek di akhir push-in tiap key): kepala+tangan Raka utuh,
// chopper tidak terpotong kanan, counter solid mengisi bawah frame (lantai kosong hilang).
// Shot berdua (2/5/6b) look x=-0,04 supaya span Raka..teman terpusat dengan margin dua sisi.
const S1a = (f: number) => dolly([0.44, 1.62, -2.2], [0.2, 1.08, 0.95], pushK(f, 0, 0.0012), { fov: 46 });
const S1b = (f: number) => dolly([0.4, 1.58, -2.15], [0.2, 1.08, 0.95], pushK(f, 130, 0.001, 0.0025, 30), { fov: 46, roll: -0.03 });
const S2a = (f: number) => dolly([0.46, 1.64, -2.85], [-0.04, 1.04, 1.0], pushK(f, 270, 0.001), { fov: 47 });
const S2b = (f: number) => dolly([0.44, 1.62, -2.7], [-0.02, 1.05, 1.0], pushK(f, 440, 0.0009), { fov: 46, roll: 0.035 });
// awal shot 3: dapur utuh dari depan, Raka menyeka air mata, chopper meluncur masuk di samping Raka
const S3a = (f: number) => dolly([0.52, 1.7, -2.7], [0.0, 1.02, 0.95], pushK(f, 560, 0.001), { fov: 47 });
const S3b = (f: number) => dolly([0.46, 1.62, -2.5], [0.02, 1.04, 0.95], pushK(f, 680, 0.0009), { fov: 46, roll: -0.025 });
const S4a = (f: number) => dolly([0.38, 1.6, -2.25], [0.16, 1.1, 0.95], pushK(f, 785, 0.0012), { fov: 46 });
const S4b = (f: number) => dolly([0.36, 1.56, -2.15], [0.18, 1.12, 0.95], pushK(f, 860, 0.001, 0.003, 26), { fov: 45, roll: 0.03 });
const S5a = (f: number) => dolly([0.46, 1.64, -2.85], [-0.04, 1.04, 1.0], pushK(f, 960, 0.001), { fov: 47, roll: -0.03 });
// ekor bervariasi mengikuti VO: tips potong kecil -> nasi goreng/teman makan -> pertanyaan ke kamera
// S6a look x=0,42: talenan tips digeser ke depan Raka (+0,62) dan chopper di kanan, keduanya utuh
const S6a = (f: number) => dolly([0.5, 1.6, -2.45], [0.42, 1.05, 1.0], pushK(f, 1095, 0.0012), { fov: 46 });
const S6b = (f: number) => dolly([0.46, 1.64, -2.85], [-0.04, 1.04, 1.0], pushK(f, 1210, 0.0009), { fov: 47, roll: -0.025 });
const S6c = (f: number) => dolly([0.38, 1.58, -2.25], [0.2, 1.08, 1.05], pushK(f, 1304, 0.001, 0.0025, 30), { fov: 46, roll: 0.02 });
const CAMS: Record<number, Key[]> = {
  1: [{ f: 0, s: S1a }, { f: 130, dur: 34, s: S1b }],
  2: [{ f: 270, s: S2a }, { f: 440, dur: 32, s: S2b }],
  3: [{ f: 560, s: S3a }, { f: 680, dur: 30, s: S3b }],
  4: [{ f: 785, s: S4a }, { f: 860, dur: 28, s: S4b }],
  5: [{ f: 960, s: S5a }],
  6: [{ f: 1095, s: S6a }, { f: 1210, dur: 30, s: S6b }, { f: 1304, dur: 30, s: S6c }],
};
const KICKS: [number, number][] = [[848 / FPS, 0.5]];
export const kickAt = (t: number) => {
  let a = 0;
  for (const [t0, g] of KICKS) { const n = Math.floor((t - t0) * FPS + 1e-6); if (n >= 0 && n < 7) a += g * (n % 2 ? -1 : 1) * (1 - n / 7) ** 1.5; }
  return a;
};
const F = (x: number, y: number, z: number) => () => [x, y, z] as V3;
export const DOF: Dof[] = [
  { f: 0, cInf: 9, focus: F(0.3, 1.1, 1.2) }, { f: 270, cInf: 9, focus: F(0.3, 1.1, 1.2) },
  { f: 560, cInf: 11, focus: F(0.15, 1.05, 1.0) }, { f: 785, cInf: 13, focus: F(0.12, 1.1, 1.0) },
  { f: 960, cInf: 8, focus: F(0.0, 1.1, 1.2) }, { f: 1095, cInf: 11, focus: F(0.15, 1.1, 1.1) },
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
