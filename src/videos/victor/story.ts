// Timeline "Kenapa Menara Eiffel Pernah Dijual Sebagai Besi Tua?" — INDONESIA, Ngubekin id.
// VO Bram 83,49 s (words.json dari menara_eifel.srt, tempo utuh). Set clusters:
// Paris street+Eiffel origin, hotel x=100, rumah Andre x=150, stasiun x=200,
// Amerika x=300, Alcatraz x=400. Kamera lensa lebar dekat tokoh (FOV 68-82),
// beat sentak-merayap: glide 18-26 f + creep push ~7%/s selalu nyala.
export const FPS = 30;
export const TOTAL = 2505;
export const D0 = 0;
export type V3 = [number, number, number];
export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
export const smooth = (x: number) => { const u = clamp01(x); return u * u * (3 - 2 * u); };
export const easeOut = (u: number) => 1 - (1 - clamp01(u)) ** 4;
export const trainAt = (t: number) => {
  const u = clamp01((t - 54.55) / 2.1);
  return -2.6 + 6.2 * u * u * (0.55 + 0.45 * u);
};
export type Light = "day" | "golden";
export type Crowd = string;
export type ShotDef = { id: number; a: number; b: number; light: Light; crowd: Crowd; tau: (t: number) => number; towns?: boolean };
export const SHOTS: ShotDef[] = [
  { id: 1, a: 0, b: 198, light: "day", crowd: "hook", tau: (t) => t },
  { id: 2, a: 198, b: 503, light: "day", crowd: "koran", tau: (t) => t },
  { id: 3, a: 503, b: 719, light: "day", crowd: "sementara", tau: (t) => t },
  { id: 4, a: 719, b: 852, light: "day", crowd: "kopsurat", tau: (t) => t },
  { id: 5, a: 852, b: 1001, light: "day", crowd: "rahasia", tau: (t) => t },
  { id: 6, a: 1001, b: 1122, light: "day", crowd: "tur", tau: (t) => t },
  { id: 7, a: 1122, b: 1278, light: "day", crowd: "andre", tau: (t) => t },
  { id: 8, a: 1278, b: 1646, light: "day", crowd: "suap", tau: (t) => t },
  { id: 9, a: 1646, b: 1684, light: "day", crowd: "wina", tau: (t) => t },
  { id: 10, a: 1684, b: 1902, light: "day", crowd: "malu", tau: (t) => t },
  { id: 11, a: 1902, b: 2146, light: "day", crowd: "kedua", tau: (t) => t },
  { id: 12, a: 2146, b: 2309, light: "day", crowd: "alcatraz", tau: (t) => t },
  { id: 13, a: 2309, b: TOTAL, light: "golden", crowd: "tutup", tau: (t) => t },
];
export const XFADE: Record<number, number> = { 2: 8, 4: 8, 6: 8, 8: 8, 9: 8, 10: 8, 11: 8, 12: 8, 13: 11 };
export const FLASH_AT = 99999;
export const shotAt = (f: number) => SHOTS.find((s) => f >= s.a && f < s.b) ?? SHOTS[SHOTS.length - 1];
export const layersAt = (f: number): { id: number; alpha: number }[] => {
  for (const s of SHOTS) {
    const x = XFADE[s.id];
    if (x && f >= s.a - x / 2 && f < s.a + x / 2) return [{ id: s.id - 1, alpha: 1 }, { id: s.id, alpha: (f - (s.a - x / 2) + 1) / (x + 1) }];
  }
  return [{ id: shotAt(f).id, alpha: 1 }];
};
export type Cam = { pos: V3; look: V3; fov: number; roll: number };
type Shot = Partial<Cam> & { pos: V3; look: V3 };
type Key = { f: number; dur?: number; cut?: boolean; s: (f: number) => Shot };
export const glide = (u: number) => { const x = clamp01(u); return x * x * x * (x * (6 * x - 15) + 10); };
const mix = (a: Cam, b: Cam, k: number): Cam => ({
  pos: a.pos.map((v, i) => v + (b.pos[i] - v) * k) as V3, look: a.look.map((v, i) => v + (b.look[i] - v) * k) as V3,
  fov: a.fov + (b.fov - a.fov) * k, roll: a.roll + (b.roll - a.roll) * k,
});
const full = (c: Shot): Cam => ({ fov: 74, roll: 0, ...c });
const run = (keys: Key[], f: number) => {
  let cur = full(keys[0].s(f));
  for (let i = 1; i < keys.length; i++) {
    const k = keys[i];
    if (f < k.f) break;
    cur = k.cut ? full(k.s(f)) : mix(cur, full(k.s(f)), glide((f - k.f) / (k.dur ?? 22)));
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
const C1a = (f: number) => dolly([101.15, 1.68, 3.35], [99.95, 1.38, 0.2], pushK(f, 0, 0.0023, 0.0045, 40), { fov: 74, roll: -0.04 });
const C1b = (f: number) => dolly([98.75, 1.6, 2.45], [99.3, 1.42, 0.2], pushK(f, 105, 0.0023), { fov: 70, roll: 0.05 });
const C2a = (f: number) => dolly([1.05, 1.62, 2.55], [-0.4, 1.38, 0.45], pushK(f, 198, 0.0023), { fov: 72, roll: 0.04 });
const C2b = (f: number) => dolly([-2.6, 2.05, 4.7], [0.1, 1.75, -2.5], pushK(f, 360, 0.0021, 0.004, 35), { fov: 78, roll: -0.045 });
const C3a = (f: number) => dolly([4.2, 2.4, 7.0], [-0.4, 3.6, -6], pushK(f, 503, 0.0019), { fov: 82, roll: 0.035 });
const C3b = (f: number) => dolly([-0.9, 1.65, 3.2], [1.35, 1.4, 0.5], pushK(f, 628, 0.0023, 0.0042, 32), { fov: 72, roll: -0.05 });
const C4a = (f: number) => dolly([98.35, 1.8, 1.75], [96.9, 1.22, -1.15], pushK(f, 719, 0.0023), { fov: 70, roll: -0.04 });
const C4b = (f: number) => dolly([95.75, 1.62, 1.55], [96.9, 1.38, -1.3], pushK(f, 792, 0.0023, 0.004, 30), { fov: 68, roll: 0.05 });
const C5a = (f: number) => dolly([102.0, 1.85, 3.8], [100.0, 1.38, -0.3], pushK(f, 852, 0.0022), { fov: 76, roll: 0.04 });
const C5b = (f: number) => dolly([98.35, 1.62, 2.65], [99.7, 1.42, -0.25], pushK(f, 930, 0.0023, 0.0042, 32), { fov: 70, roll: -0.05 });
const C6a = (f: number) => dolly([-3.0, 1.8, 4.6], [0.5, 2.7, -4], pushK(f, 1001, 0.002), { fov: 80, roll: -0.04 });
const C6b = (f: number) => dolly([2.9, 1.62, 2.9], [0.7, 1.5, 0.4], pushK(f, 1075, 0.0023), { fov: 72, roll: 0.05 });
const C7a = (f: number) => dolly([2.6, 1.7, 3.2], [0.85, 1.5, 0.25], pushK(f, 1122, 0.0023), { fov: 74, roll: 0.045 });
const C7b = (f: number) => dolly([-1.2, 2.05, 4.8], [0.8, 2.3, -3], pushK(f, 1205, 0.002, 0.0038, 35), { fov: 80, roll: -0.04 });
const C8a = (f: number) => dolly([151.55, 1.68, 3.25], [149.95, 1.38, 0.15], pushK(f, 1278, 0.0023), { fov: 74, roll: -0.04 });
const C8b = (f: number) => dolly([98.55, 1.62, 2.7], [99.85, 1.42, 0.15], pushK(f, 1352, 0.0023), { fov: 70, roll: 0.05 });
const C8c = (f: number) => dolly([101.55, 1.75, 3.5], [100.0, 1.35, 0.15], pushK(f, 1497, 0.0022, 0.0045, 40), { fov: 74, roll: -0.045 });
const C9a = (f: number) => { const x = 200 + trainAt(T(f)); return dolly([x + 2.3, 2.0, 3.0], [x - 0.4, 2.05, -2.6], pushK(f, 1646, 0.0018), { fov: 76, roll: 0.04 }); };
const C10a = (f: number) => dolly([1.65, 1.62, 3.0], [0.1, 1.35, 0.35], pushK(f, 1684, 0.0022), { fov: 72, roll: -0.04 });
const C10b = (f: number) => dolly([-2.9, 2.2, 5.5], [0.2, 2.0, -3], pushK(f, 1795, 0.0019), { fov: 80, roll: 0.04 });
const C11a = (f: number) => dolly([102.0, 1.82, 3.7], [100.05, 1.38, -0.25], pushK(f, 1902, 0.0022), { fov: 76, roll: 0.04 });
const C11b = (f: number) => dolly([98.15, 1.68, 3.2], [99.9, 1.38, 0.0], pushK(f, 2025, 0.0023, 0.0042, 32), { fov: 72, roll: -0.05 });
const C11c = (f: number) => dolly([302.5, 1.9, 4.1], [300.2, 1.55, -1], pushK(f, 2121, 0.0021), { fov: 78, roll: 0.04 });
const C12a = (f: number) => dolly([298.35, 1.68, 3.1], [300.15, 1.38, 0.25], pushK(f, 2146, 0.0023), { fov: 72, roll: -0.045 });
const C12b = (f: number) => dolly([400.9, 1.7, 2.9], [399.8, 1.45, 0], pushK(f, 2235, 0.0021, 0.0036, 40), { fov: 72, roll: 0.04 });
const C13a = (f: number) => dolly([4.8, 2.3, 8.6], [-0.5, 4.4, -8], pushK(f, 2309, 0.0017), { fov: 82, roll: -0.035 });
const C13b = (f: number) => dolly([-2.1, 1.8, 4.4], [0.3, 2.0, -2], pushK(f, 2420, 0.002, 0.0038, 45), { fov: 78, roll: 0.04 });
const CAMS: Record<number, Key[]> = {
  1: [{ f: 0, s: C1a }, { f: 105, dur: 24, s: C1b }],
  2: [{ f: 198, s: C2a }, { f: 360, dur: 26, s: C2b }],
  3: [{ f: 503, s: C3a }, { f: 628, dur: 24, s: C3b }],
  4: [{ f: 719, s: C4a }, { f: 792, dur: 22, s: C4b }],
  5: [{ f: 852, s: C5a }, { f: 930, dur: 24, s: C5b }],
  6: [{ f: 1001, s: C6a }, { f: 1075, dur: 22, s: C6b }],
  7: [{ f: 1122, s: C7a }, { f: 1205, dur: 26, s: C7b }],
  8: [{ f: 1278, s: C8a }, { f: 1352, cut: true, s: C8b }, { f: 1497, dur: 24, s: C8c }],
  9: [{ f: 1646, s: C9a }],
  10: [{ f: 1684, s: C10a }, { f: 1795, dur: 26, s: C10b }],
  11: [{ f: 1902, s: C11a }, { f: 2025, dur: 22, s: C11b }, { f: 2121, cut: true, s: C11c }],
  12: [{ f: 2146, s: C12a }, { f: 2235, cut: true, s: C12b }],
  13: [{ f: 2309, s: C13a }, { f: 2420, dur: 26, s: C13b }],
};
const KICKS: [number, number][] = [[49.9, 0.55], [67.6, 0.6], [74.6, 0.5]];
export const kickAt = (t: number) => {
  let a = 0;
  for (const [t0, g] of KICKS) {
    const n = Math.floor((t - t0) * FPS + 1e-6);
    if (n >= 0 && n < 7) a += g * (n % 2 ? -1 : 1) * (1 - n / 7) ** 1.5;
  }
  return a;
};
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
  for (const k of CAMS[id]) if (f >= k.f) e = k.f + (k.cut ? 0 : k.dur ?? 22);
  return Math.max(f, e);
};
export type Dof = { f: number; dur?: number; cInf: number; focus?: (f: number) => V3 };
export const DOF: Dof[] = [
  { f: 0, cInf: 9 }, { f: 105, dur: 24, cInf: 12 },
  { f: 198, cInf: 11 }, { f: 360, dur: 26, cInf: 5 },
  { f: 503, cInf: 0 }, { f: 628, dur: 24, cInf: 11 },
  { f: 719, cInf: 12 }, { f: 852, cInf: 8 }, { f: 930, dur: 24, cInf: 11 },
  { f: 1001, cInf: 4 }, { f: 1075, dur: 22, cInf: 10 },
  { f: 1122, cInf: 10 }, { f: 1205, dur: 26, cInf: 4 },
  { f: 1278, cInf: 10 }, { f: 1352, cInf: 11 }, { f: 1497, dur: 24, cInf: 9 },
  { f: 1646, cInf: 6 }, { f: 1684, cInf: 11 }, { f: 1795, dur: 26, cInf: 4 },
  { f: 1902, cInf: 8 }, { f: 2025, dur: 22, cInf: 10 }, { f: 2121, cInf: 6 },
  { f: 2146, cInf: 10 }, { f: 2235, cInf: 9 },
  { f: 2309, cInf: 0 }, { f: 2420, dur: 26, cInf: 5 },
];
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
export const FOREGROUND: Fg[] = [
  { a: 198, b: 503, kit: "lamp", pos: [3.1, 0, 2.6], s: 1 },
  { a: 852, b: 1001, kit: "plant", pos: [103.3, 0, 2.2], s: 1.1 },
  { a: 1278, b: 1352, kit: "plant", pos: [147.6, 0, 2.4], s: 1 },
  { a: 1902, b: 2121, kit: "plant", pos: [96.9, 0, 2.4], s: 1.05 },
  { a: 2309, b: TOTAL, kit: "lamp", pos: [-3.6, 0, 3.2], s: 1 },
];
