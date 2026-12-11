// Timeline "Kenapa Kucing Oren Terkenal Paling Nakal?" — INDONESIA, Ngubekin id.
// VO Bram 86,2 s (words.json), tempo utuh. Kampung set around origin: warung
// Bu Sari at z=-2 facing +z, houses behind, gang right (+x). Chromosome set x=200.
export const FPS = 30;
export const TOTAL = 2587;
export const D0 = 0;
export type V3 = [number, number, number];
export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
export const smooth = (x: number) => { const u = clamp01(x); return u * u * (3 - 2 * u); };
export const easeOut = (u: number) => 1 - (1 - clamp01(u)) ** 4;

// Oyen beside the falling pot (shots 2 & 9): the pot topples away to the
// left (see potAt) while Oyen hops right, so they never overlap/clip.
// (Moving Oyen far right instead pushed him out of shot 2's tight frame.)
const dodgePot = (t: number, t0: number) => {
  const u = clamp01((t - t0) / 0.5);
  return {
    x: -2.6 + 0.08 * Math.sin(t * 0.7) + 0.22 * smooth(u),
    y: u > 0 && u < 1 ? Math.sin(u * Math.PI) * 0.38 : 0,
    z: 1.6,
  };
};
export const oyenAt = (id: number, t: number): { x: number; y: number; z: number } => {
  switch (id) {
    case 1: return { x: 1.15, y: 1.02, z: -1.55 };
    case 2: return dodgePot(t, 6.55);
    case 3: {
      if (t < 16.4) return { x: -1.4, y: 3.3, z: -3.2 };
      if (t < 19.7) return { x: 2.9, y: 1.22, z: -0.5 };
      return { x: 5.6, y: 0, z: 2.2 };
    }
    case 4: return { x: 199.5, y: 0, z: 1.3 };
    case 5: return { x: 201.9, y: 0, z: 0.5 };
    case 6: return { x: -1.9, y: 0, z: 1.55 };
    case 7: { const u = clamp01((t - 47.4) / 6.5); return { x: -7 + 14 * u, y: 0, z: 3.4 - 1.2 * Math.sin(u * Math.PI) }; }
    case 8: return { x: 0.4, y: 0, z: 1.8 };
    case 9: return dodgePot(t, 63.4);
    case 10: return { x: 0.9, y: 0, z: 1.9 };
    case 11: return { x: 0.4, y: 0, z: 1.8 };
    case 12: return { x: 0.2, y: 0, z: 2.0 };
    default: return { x: 0, y: 0, z: 2 };
  }
};
export const blackAt = (id: number, t: number): { x: number; y: number; z: number } => {
  if (id === 10) { const u = clamp01((t - 68.9) / 5.5); return { x: 3.4 + 3.4 * u, y: 0, z: 0.4 + 1.2 * u }; }
  if (id === 2) return { x: 6.8, y: 0, z: -0.8 };
  return { x: 7.5, y: 0, z: -1.5 };
};
export const potAt = (id: number, t: number): { x: number; y: number; z: number; rot: number } => {
  const t0 = id === 2 ? 6.55 : id === 9 ? 63.4 : 1e9;
  const u = clamp01((t - t0) / 0.45);
  const bounce = u > 0 && u < 1 ? Math.sin(u * Math.PI) * 0.12 : 0;
  // slide left as it falls: leaves end near x=-3.45, clear of Oyen (~-2.4)
  return { x: -3.45 - 0.55 * u, y: bounce, z: 1.7, rot: -1.35 * easeOut(u) };
};

export type Light = "day" | "golden";
export type Crowd = "warung" | "pot" | "tkp" | "kromo" | "gen" | "delapan" | "patroli" | "rompi" | "ketahuan" | "hitam" | "bukti" | "tutup";
export type ShotDef = { id: number; a: number; b: number; light: Light; crowd: Crowd; tau: (t: number) => number; towns?: boolean };
export const SHOTS: ShotDef[] = [
  { id: 1, a: 0, b: 170, light: "day", crowd: "warung", tau: (t) => t },
  { id: 2, a: 170, b: 380, light: "day", crowd: "pot", tau: (t) => t },
  { id: 3, a: 380, b: 659, light: "day", crowd: "tkp", tau: (t) => t },
  { id: 4, a: 659, b: 872, light: "day", crowd: "kromo", tau: (t) => t },
  { id: 5, a: 872, b: 1140, light: "day", crowd: "gen", tau: (t) => t },
  { id: 6, a: 1140, b: 1422, light: "day", crowd: "delapan", tau: (t) => t },
  { id: 7, a: 1422, b: 1643, light: "day", crowd: "patroli", tau: (t) => t },
  { id: 8, a: 1643, b: 1872, light: "day", crowd: "rompi", tau: (t) => t },
  { id: 9, a: 1872, b: 2067, light: "day", crowd: "ketahuan", tau: (t) => t },
  { id: 10, a: 2067, b: 2275, light: "golden", crowd: "hitam", tau: (t) => t },
  { id: 11, a: 2275, b: 2465, light: "golden", crowd: "bukti", tau: (t) => t },
  { id: 12, a: 2465, b: TOTAL, light: "golden", crowd: "tutup", tau: (t) => t },
];
export const XFADE: Record<number, number> = { 4: 8, 6: 8, 10: 8 };
export const FLASH_AT = 170;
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
const zoom = (pos: V3, look: V3, fov: number, k: number, rest: Partial<Cam> = {}): Shot =>
  ({ pos, look, fov: (360 / Math.PI) * Math.atan(Math.tan((fov * Math.PI) / 360) * k), ...rest });

const S1a = (f: number) => dolly([3.6, 2.45, 8.2], [-0.1, 1.55, -1.8], pushK(f, 0, 0.0022), { fov: 44 });
const S1b = (f: number) => dolly([2.6, 2.1, 3.4], [1.15, 1.45, -1.55], pushK(f, 98, 0.002, 0.005, 30), { fov: 40, roll: -0.035 });
const S2a = (f: number) => dolly([-0.6, 1.7, 6.4], [-3.1, 0.75, 1.7], pushK(f, 170, 0.0022), { fov: 42 });
const S2b = (f: number) => dolly([1.8, 2.2, 7.2], [-1.6, 1.5, -0.5], pushK(f, 262, 0.002), { fov: 42, roll: 0.03 });
const S3a = (f: number) => zoom([-9.5, 6.5, 13.5], [0.5, 1.6, -2], 44, pushK(f, 380, 0.0018));
const S3b = (f: number) => dolly([5.8, 3.2, 7.5], [1.2, 1.7, -1.6], pushK(f, 500, 0.002), { fov: 42, roll: -0.03 });
const S3c = (f: number) => dolly([8.6, 2.6, 8.2], [4.6, 1.1, 1.2], pushK(f, 591, 0.0022), { fov: 40 });
const S4a = (f: number) => dolly([204.6, 2.9, 8.6], [200, 1.9, -0.6], pushK(f, 659, 0.002), { fov: 44 });
const S4b = (f: number) => dolly([204.2, 2.6, 7.4], [199.5, 1.9, -0.6], pushK(f, 776, 0.002, 0.004, 30), { fov: 40, roll: 0.03 });
const S5a = (f: number) => dolly([205.2, 2.4, 6.4], [200.6, 1.6, -0.2], pushK(f, 872, 0.002), { fov: 42 });
const S5b = (f: number) => dolly([203.8, 2.0, 4.6], [201.2, 1.25, 0.2], pushK(f, 1034, 0.0022), { fov: 40, roll: -0.03 });
const S6a = (f: number) => zoom([0.5, 3.6, 11.5], [0.2, 0.95, 1.0], 44, pushK(f, 1140, 0.0018));
const S6b = (f: number) => dolly([-3.8, 2.4, 8.8], [0.8, 0.85, 1.0], pushK(f, 1280, 0.002), { fov: 42, roll: 0.03 });
const S7a = (f: number) => { const o = oyenAt(7, T(f)); return dolly([o.x + 3.5, 8.5, 13.5], [o.x, 0.8, 0.5], pushK(f, 1422, 0.0015), { fov: 44 }); };
const S7b = (f: number) => { const o = oyenAt(7, T(f)); return dolly([o.x - 4.5, 4.6, 9.5], [o.x + 0.6, 0.9, 1.6], pushK(f, 1540, 0.002), { fov: 42, roll: -0.03 }); };
const S8a = (f: number) => dolly([2.2, 1.55, 5.9], [0.4, 0.68, 1.8], pushK(f, 1643, 0.0022), { fov: 40 });
const S8b = (f: number) => dolly([2.0, 1.5, 6.2], [0.4, 0.62, 1.8], pushK(f, 1790, 0.002, 0.004, 30), { fov: 38, roll: 0.035 });
const S9a = (f: number) => dolly([0.4, 2.3, 7.4], [-2.2, 1.0, 1.2], pushK(f, 1872, 0.002), { fov: 42 });
const S9b = (f: number) => dolly([-0.4, 1.9, 5.6], [-2.6, 0.8, 1.6], pushK(f, 1976, 0.0022), { fov: 40, roll: -0.03 });
const S10a = (f: number) => dolly([1.2, 2.8, 9.6], [1.9, 1.05, 0.2], pushK(f, 2067, 0.0018), { fov: 44 });
const S10b = (f: number) => dolly([2.8, 1.8, 6.1], [0.9, 0.7, 1.9], pushK(f, 2160, 0.0022), { fov: 40, roll: 0.03 });
const S11a = (f: number) => dolly([3.2, 2.4, 7.6], [0.2, 1.25, 0.6], pushK(f, 2275, 0.002), { fov: 42 });
const S11b = (f: number) => dolly([2.4, 2.0, 5.8], [0.4, 1.05, 1.4], pushK(f, 2395, 0.002), { fov: 40, roll: -0.025 });
const S12a = (f: number) => dolly([1.9, 1.45, 5.6], [0.2, 0.66, 2.0], pushK(f, 2465, 0.0016, 0.0035, 40), { fov: 38 });

const CAMS: Record<number, Key[]> = {
  1: [{ f: 0, s: S1a }, { f: 98, dur: 30, s: S1b }],
  2: [{ f: 170, s: S2a }, { f: 262, dur: 30, s: S2b }],
  3: [{ f: 380, s: S3a }, { f: 500, dur: 32, s: S3b }, { f: 591, dur: 30, s: S3c }],
  4: [{ f: 659, s: S4a }, { f: 776, dur: 30, s: S4b }],
  5: [{ f: 872, s: S5a }, { f: 1034, dur: 30, s: S5b }],
  6: [{ f: 1140, s: S6a }, { f: 1280, dur: 32, s: S6b }],
  7: [{ f: 1422, s: S7a }, { f: 1540, dur: 30, s: S7b }],
  8: [{ f: 1643, s: S8a }, { f: 1790, dur: 30, s: S8b }],
  9: [{ f: 1872, s: S9a }, { f: 1976, dur: 30, s: S9b }],
  10: [{ f: 2067, s: S10a }, { f: 2160, dur: 30, s: S10b }],
  11: [{ f: 2275, s: S11a }, { f: 2395, dur: 30, s: S11b }],
  12: [{ f: 2465, s: S12a }],
};

const KICKS: [number, number][] = [[6.7, 0.9], [63.55, 0.9], [85.2, 0.45]];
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
  for (const k of CAMS[id]) if (f >= k.f) e = k.f + (k.cut ? 0 : k.dur ?? 24);
  return Math.max(f, e);
};

export type Dof = { f: number; dur?: number; cInf: number; focus?: (f: number) => V3 };
export const DOF: Dof[] = [
  { f: 0, cInf: 10 }, { f: 98, dur: 30, cInf: 13 },
  { f: 170, cInf: 11 }, { f: 380, cInf: 0 }, { f: 500, dur: 32, cInf: 8 },
  { f: 659, cInf: 9 }, { f: 872, cInf: 11 }, { f: 1140, cInf: 5 },
  { f: 1422, cInf: 0 }, { f: 1643, cInf: 14 }, { f: 1872, cInf: 10 },
  { f: 2067, cInf: 7 }, { f: 2275, cInf: 10 }, { f: 2465, cInf: 14 },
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
  { a: 0, b: 170, kit: "daun", pos: [4.6, 0, 3.6], s: 2.6, yaw: 0.4 },
  { a: 1643, b: 1872, kit: "daun", pos: [-2.2, 0, 4.2], s: 2.4, yaw: -0.5 },
  { a: 2465, b: TOTAL, kit: "daun", pos: [-2.0, 0, 4.4], s: 2.2, yaw: 0.3 },
];
