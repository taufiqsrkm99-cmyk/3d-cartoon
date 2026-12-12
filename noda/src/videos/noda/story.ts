// Loxus Fabric Cleaner (Bima) — timing VO Bram asli 40,986 dtk (SRT bubub, watermark dibuang).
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
export const FLASH_AT = 280;
export const CHIPS = { hook: [0, 78] as const, rendam: [705, 800] as const, tes: [965, 1095] as const };
/** stain: 0 bersih, 1 cipratan, 1.6 melebar dikucek, memudar di shot 5 */
export const nodaAt = (id: number, f: number) => ({
  stain: id === 2 ? seg(f, 300, 322) * (1 + 0.6 * seg(f, 395, 455)) : id === 3 ? 1.6 : id === 4 ? 1.2 : 0,
  soak: id === 4 ? seg(f, 640, 700) : 0,
  bubbles: id === 4 ? seg(f, 680, 740) : 0,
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

const S1a = (f: number) => dolly([0.90, 2.1, -4.6], [0.7, 1.25, 0.8], pushK(f, 0, 0.002), { fov: 44 });
const S1b = (f: number) => dolly([-0.20, 1.95, -3.8], [0.8, 1.28, 0.8], pushK(f, 140, 0.0018, 0.004, 30), { fov: 42, roll: -0.03 });
const S2a = (f: number) => dolly([-0.40, 1.95, -3.4], [1.2, 1.3, 0.7], pushK(f, 280, 0.0016), { fov: 42 });
const S2b = (f: number) => dolly([-0.80, 1.85, -2.8], [1.3, 1.32, 0.7], pushK(f, 390, 0.0012, 0.005, 26), { fov: 41, roll: 0.03 });
const S3a = (f: number) => dolly([-0.2, 2.0, -4.4], [-1.7, 1.45, 1.9], pushK(f, 480, 0.0018), { fov: 43 });
const S4a = (f: number) => dolly([0.90, 4.4, -3.1], [0.1, 0.8, 0.1], pushK(f, 620, 0.0016), { fov: 42 });
const S4b = (f: number) => dolly([0.40, 3.8, -2.5], [0.1, 0.85, 0.0], pushK(f, 710, 0.0014), { fov: 41, roll: -0.025 });
const S5a = (f: number) => dolly([-0.2, 2.05, -4.5], [0.55, 1.3, 0.8], pushK(f, 810, 0.0016), { fov: 43, roll: -0.03 });
const S6a = (f: number) => dolly([0.10, 2.05, -4.1], [0.6, 1.28, 0.8], pushK(f, 955, 0.0016), { fov: 42 });
const S6b = (f: number) => dolly([-0.40, 1.95, -3.6], [0.6, 1.3, 0.8], pushK(f, 1110, 0.0014, 0.0035, 30), { fov: 41, roll: 0.03 });
const CAMS: Record<number, Key[]> = {
  1: [{ f: 0, s: S1a }, { f: 140, dur: 34, s: S1b }],
  2: [{ f: 280, s: S2a }, { f: 390, dur: 28, s: S2b }],
  3: [{ f: 480, s: S3a }],
  4: [{ f: 620, s: S4a }, { f: 710, dur: 30, s: S4b }],
  5: [{ f: 810, s: S5a }],
  6: [{ f: 955, s: S6a }, { f: 1110, dur: 30, s: S6b }],
};
const KICKS: [number, number][] = [[308 / FPS, 0.55]];
export const kickAt = (t: number) => {
  let a = 0;
  for (const [t0, g] of KICKS) { const n = Math.floor((t - t0) * FPS + 1e-6); if (n >= 0 && n < 7) a += g * (n % 2 ? -1 : 1) * (1 - n / 7) ** 1.5; }
  return a;
};
const F = (x: number, y: number, z: number) => () => [x, y, z] as V3;
export const DOF: Dof[] = [
  { f: 0, cInf: 9, focus: F(-0.3, 1.4, 1.2) }, { f: 280, cInf: 13, focus: F(-0.2, 1.45, 1.1) },
  { f: 480, cInf: 9, focus: F(-1.9, 1.5, 1.7) }, { f: 620, cInf: 11, focus: F(0, 0.95, 0.7) },
  { f: 810, cInf: 8, focus: F(0.2, 1.4, 1.1) }, { f: 955, cInf: 11, focus: F(-0.1, 1.4, 0.9) },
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
