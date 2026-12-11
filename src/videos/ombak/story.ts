// Timeline of "Kenapa Ombak Sungai Ini Ikut Jadwal Bulan?" (Ombak Bono, Sungai Kampar) — INDONESIA version.
// Shots timed to the voice words (voice/words.json, 179 kata, 87,4 s; the ElevenLabs voice is used as-is,
// never re-tempoed). Camera grammar follows the template: continuous slow push-ins, symmetric smootherstep
// glides 18-40 f, big reframes are cuts, impacts are 7-frame flip kicks, no hand-held float.
// World layout: the river runs along z. Sea / muara at z = +90, upstream (hulu) at z = -90. The Bono tidal
// bore travels from +z toward -z. Village (Teluk Meranti) on the west bank (x < 0) around z = -25..15.
// The kitchen analogy set sits apart at x = 200. Water level y = 0, bank top y = D0.
export const FPS = 30;
export const TOTAL = 2622; // 87.4 s
export const D0 = 2.0; // bank top height (m)
export type V3 = [number, number, number];

export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
export const smooth = (x: number) => { const u = clamp01(x); return u * u * (3 - 2 * u); };
export const easeOut = (u: number) => 1 - (1 - clamp01(u)) ** 4;
const lin = (pts: [number, number][], x: number) => {
  if (x <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) if (x <= pts[i][0]) {
    const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
    return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
  }
  return pts[pts.length - 1][1];
};

/** river half-width (m) at z: wide funnel mouth at the sea, narrowing upstream */
export const halfW = (z: number) => lin([[95, 30], [60, 21], [30, 15], [0, 11], [-40, 8.5], [-95, 7]], z);

// ---------------- story physics ----------------
/** the Bono wall per shot: z position of the crest face and its height (m); h = 0 hides it */
export const bonoAt = (id: number, t: number): { z: number; h: number } => {
  switch (id) {
    case 1: return { z: 26 - 3.4 * t, h: 4.0 };                       // hook: wall runs upstream, chasing the boat
    case 2: return { z: 44 - 1.1 * (t - 4.57), h: 3.2 };              // far off, heard before seen
    case 3: return { z: 30 - 2.6 * (t - 10.47), h: 4.2 };             // Tujuh Hantu: looming golden wall
    case 4: return { z: 78 - 4.5 * (t - 16.77), h: 2.6 };             // tide entering the muara under the moon
    case 5: return { z: 46 - 3.2 * (t - 22.3), h: 3.4 };              // funnel: wall stands up as it narrows
    case 6: return { z: 20 - 3.0 * (t - 29.3), h: 4.0 };              // flips the empty boat (~t 34.6 at z 4)
    case 7: return { z: 34 - 1.5 * (t - 36.87), h: 3.6 };             // approaching the village again
    case 8: return { z: 0, h: 0 };                                    // kitchen
    case 9: return { z: 18 - 3.6 * (t - 56.37), h: 3.8 };             // the walking wall, kilometres upstream
    case 10: return { z: 6 - 3.4 * (t - 68.0), h: 3.6 };              // surfer rides it
    case 11: return { z: -2 - 3.2 * (t - 74.47), h: 3.6 };            // record ride
    case 12: return { z: -38 - 1.2 * (t - 81.63), h: 2.8 };           // far upstream under the moon
    default: return { z: 0, h: 0 };
  }
};
/** the hero fishing boat: flees upstream in the hook, moored empty when the wall flips it in shot 6 */
export const boatAt = (id: number, t: number): { x: number; z: number; yaw: number; roll: number; pitch: number } => {
  if (id === 1) return { x: -2.5, z: 12.5 - 3.1 * t, yaw: Math.PI, roll: 0.06 * Math.sin(t * 3.1), pitch: 0.04 * Math.sin(t * 2.3 + 1) };
  if (id === 6) {
    const u = clamp01((t - 33.9) / 0.9); // wave toe reaches the stern ~33.9, boat rolls over as the face arrives
    return { x: 1.5, z: -1.2 - 2.2 * u, yaw: Math.PI + 0.5 * u, roll: u * u * 2.6, pitch: 0.25 * Math.sin(u * Math.PI) };
  }
  if (id === 3) return { x: 2, z: 8 - 1.4 * (t - 10.47), yaw: Math.PI, roll: 0.08 * Math.sin(t * 2.6), pitch: 0.03 * Math.sin(t * 2) };
  return { x: -6.5, z: -6, yaw: 0.4, roll: 0.03 * Math.sin(t * 1.7), pitch: 0.02 * Math.sin(t * 1.3) };
};
/** surfer standing on the wave face (shots 10-11): just upstream of the crest, board under feet */
export const surferAt = (id: number, t: number) => {
  const b = bonoAt(id, t);
  return { x: -1.2 + 1.6 * Math.sin(t * 0.55), y: b.h * 0.6, z: b.z - 1.15, lean: 0.16 * Math.sin(t * 0.9) };
};

// ---------------- shots ----------------
export type Light = "day" | "golden";
export type Crowd = "boat" | "village" | "legend" | "none" | "funnel" | "flip" | "warn" | "kitchen" | "wall" | "surf" | "record" | "moon";
export type ShotDef = { id: number; a: number; b: number; light: Light; crowd: Crowd; tau: (t: number) => number; towns?: boolean };
export const SHOTS: ShotDef[] = [
  { id: 1, a: 0, b: 137, light: "day", crowd: "boat", tau: (t) => t },        // hook: "Di Riau, ombak 4 meter berlari masuk ke sungai"
  { id: 2, a: 137, b: 314, light: "day", crowd: "village", tau: (t) => t, towns: true }, // Teluk Meranti hears the rumble
  { id: 3, a: 314, b: 503, light: "golden", crowd: "legend", tau: (t) => t },  // Tujuh Hantu
  { id: 4, a: 503, b: 668, light: "golden", crowd: "none", tau: (t) => t },    // full moon, tide enters the muara
  { id: 5, a: 668, b: 879, light: "day", crowd: "funnel", tau: (t) => t },     // two currents collide, funnel mouth
  { id: 6, a: 879, b: 1106, light: "day", crowd: "flip", tau: (t) => t },      // "Tunggu, kok bisa...?" wall flips the boat
  { id: 7, a: 1106, b: 1366, light: "day", crowd: "warn", tau: (t) => t, towns: true }, // Untungnya / Sialnya
  { id: 8, a: 1366, b: 1691, light: "day", crowd: "kitchen", tau: (t) => t }, // Ternyata / funnel analogy in the kitchen
  { id: 9, a: 1691, b: 2040, light: "day", crowd: "wall", tau: (t) => t },     // walking wall, tens of km upstream
  { id: 10, a: 2040, b: 2234, light: "day", crowd: "surf", tau: (t) => t },    // surfers chase the wave
  { id: 11, a: 2234, b: 2448, light: "golden", crowd: "record", tau: (t) => t, towns: true }, // James Cotton 17,2 km
  { id: 12, a: 2448, b: TOTAL, light: "golden", crowd: "moon", tau: (t) => t }, // "tanya bulannya sedang apa"
];
/** crossfades (frames) at place/time changes; a white 4-frame flash after the hook */
export const XFADE: Record<number, number> = { 3: 8, 4: 8, 5: 8, 8: 8, 9: 8, 12: 8 };
export const FLASH_AT = 137;

export const shotAt = (f: number) => SHOTS.find((s) => f >= s.a && f < s.b) ?? SHOTS[SHOTS.length - 1];
export const layersAt = (f: number): { id: number; alpha: number }[] => {
  for (const s of SHOTS) {
    const x = XFADE[s.id];
    if (x && f >= s.a - x / 2 && f < s.a + x / 2) return [{ id: s.id - 1, alpha: 1 }, { id: s.id, alpha: (f - (s.a - x / 2) + 1) / (x + 1) }];
  }
  return [{ id: shotAt(f).id, alpha: 1 }];
};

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
const zoom = (pos: V3, look: V3, fov: number, k: number, rest: Partial<Cam> = {}): Shot =>
  ({ pos, look, fov: (360 / Math.PI) * Math.atan(Math.tan((fov * Math.PI) / 360) * k), ...rest });
const rolled = (s: (f: number) => Shot, roll: number) => (f: number): Shot => ({ ...s(f), roll });

// shot 1 hook: low over the water ahead of the fleeing boat, wall looming behind -> closer on the fisherman
const S1a = (f: number) => { const b = boatAt(1, T(f)), w = bonoAt(1, T(f)); return dolly([2.5, 5.4, b.z - 20], [-1.2, 2.4, w.z - 5], pushK(f, 0, 0.0025), { fov: 44 }); };
const S1b = (f: number) => { const b = boatAt(1, T(f)); return dolly([2.2, 3.6, b.z - 13.5], [b.x + 0.4, 2.2, b.z + 3.5], pushK(f, 55, 0.002, 0.005, 30), { fov: 42, roll: -0.04 }); };
// shot 2 village: aerial over Teluk Meranti -> MS of villagers on the dermaga hearing the rumble
const S2a = (f: number) => zoom([-26, 15, -34], [-8, 3.5, 2], 44, pushK(f, 137, 0.002));
const S2b = (f: number) => dolly([-3.5, 4.2, -17], [-10.5, 3.4, -6], pushK(f, 210, 0.002), { fov: 42, roll: 0.03 });
// shot 3 legend: golden, low on the water, wall of ghosts approaching the boat
const S3a = (f: number) => { const w = bonoAt(3, T(f)); return dolly([7.5, 2.2, w.z - 26], [0, 3.4, w.z], pushK(f, 314, 0.0025), { fov: 44 }); };
const S3b = (f: number) => { const b = boatAt(3, T(f)); return dolly([-7.5, 3.6, b.z - 15], [b.x + 1.5, 3.0, b.z + 7], pushK(f, 415, 0.002), { fov: 42, roll: 0.04 }); };
// shot 4 moon + muara aerial
const S4a = (f: number) => zoom([24, 20, 18], [0, 6, 78], 42, pushK(f, 503, 0.002));
const S4b = (f: number) => { const w = bonoAt(4, T(f)); return dolly([13, 9, w.z - 30], [0, 3, w.z + 6], pushK(f, 585, 0.002), { fov: 44, roll: -0.03 }); };
// shot 5 funnel aerial: high over the narrowing mouth, then lower following the wall
const S5a = (f: number) => zoom([-18, 23, -8], [0, 0, 40], 46, pushK(f, 668, 0.002));
const S5b = (f: number) => { const w = bonoAt(5, T(f)); return dolly([-16, 13, w.z - 24], [0, 2.4, w.z + 4], pushK(f, 775, 0.002), { fov: 42, roll: 0.03 }); };
// shot 6 flip: MS fisherman on dermaga (shock) -> wide as the wall flips the empty boat
const S6a = (f: number) => dolly([-4.2, 3.6, -9.5], [-9.5, 3.2, -2], pushK(f, 879, 0.0025), { fov: 40 });
const S6b = (f: number) => dolly([9.5, 5.2, -16], [0.5, 2.2, -1], pushK(f, 985, 0.0018, 0.005, 30), { fov: 44, roll: -0.04 });
// shot 7 warn: villagers relief -> closer nervous as rumble grows
const S7a = (f: number) => dolly([-2.5, 4.4, -16], [-10.5, 3.3, -5], pushK(f, 1106, 0.002), { fov: 42 });
const S7b = (f: number) => dolly([-5.2, 3.5, -11.5], [-10, 3.2, -4], pushK(f, 1235, 0.002, 0.004, 30), { fov: 38, roll: 0.04 });
// shot 8 kitchen (x=200): MS ibu at table with funnel -> CU funnel overflowing
const S8a = (f: number) => dolly([204.9, 2.6, -7.4], [200.9, 1.5, 0.3], pushK(f, 1366, 0.002), { fov: 48 });
const S8b = (f: number) => dolly([204.5, 2.35, -6.4], [201.45, 1.6, 0.2], pushK(f, 1510, 0.0012), { fov: 42, roll: -0.03 });
// shot 9 walking wall: tracking side view past bakau + village, then aerial upstream
const S9a = (f: number) => { const w = bonoAt(9, T(f)); return dolly([15, 6.5, w.z - 6], [-2, 2.6, w.z], pushK(f, 1691, 0.0015), { fov: 44 }); };
const S9b = (f: number) => { const w = bonoAt(9, T(f)); return dolly([-19, 17, w.z + 14], [0, 1.5, w.z - 12], pushK(f, 1880, 0.002), { fov: 44, roll: 0.03 }); };
// shot 10 surfer MS tracking
const S10a = (f: number) => { const s = surferAt(10, T(f)); return dolly([s.x + 7.5, 4.4, s.z - 8], [s.x, 2.8, s.z + 1.5], pushK(f, 2040, 0.002), { fov: 42, roll: -0.03 }); };
const S10b = (f: number) => { const s = surferAt(10, T(f)); return dolly([s.x - 5.5, 3.4, s.z - 7.5], [s.x, 2.9, s.z + 1], pushK(f, 2145, 0.0025), { fov: 40, roll: 0.04 }); };
// shot 11 record: golden wide, crowd on bank, surfer small on the long wall -> closer
const S11a = (f: number) => { const s = surferAt(11, T(f)); return dolly([-14, 7.5, s.z - 13], [s.x + 2, 2.8, s.z + 3], pushK(f, 2234, 0.0018), { fov: 44 }); };
const S11b = (f: number) => { const s = surferAt(11, T(f)); return dolly([s.x + 6.5, 4.2, s.z - 8.5], [s.x, 2.9, s.z + 1.5], pushK(f, 2350, 0.0025, 0.004, 30), { fov: 40, roll: -0.04 }); };
// shot 12 moon close: villagers silhouetted on dermaga, crane up to the full moon over the river
const S12a = (f: number) => dolly([-4.5, 3.8, -15], [-9.5, 3.4, -3], pushK(f, 2448, 0.0015), { fov: 42 });
const S12b = (f: number) => { const u = glide((f - 2545) / 70); return { pos: [-4.5 - 6 * u, 3.8 + 5.6 * u, -15 - 9 * u] as V3, look: [-2 + 2 * u, 3.6 + 5.6 * u, 28 + 42 * u] as V3, fov: 42, roll: 0.02 }; };

const CAMS: Record<number, Key[]> = {
  1: [{ f: 0, s: S1a }, { f: 55, dur: 30, s: S1b }],
  2: [{ f: 137, s: S2a }, { f: 210, dur: 32, s: S2b }],
  3: [{ f: 314, s: S3a }, { f: 415, dur: 30, s: S3b }],
  4: [{ f: 503, s: S4a }, { f: 585, dur: 30, s: S4b }],
  5: [{ f: 668, s: S5a }, { f: 775, dur: 32, s: S5b }],
  6: [{ f: 879, s: S6a }, { f: 985, dur: 30, s: S6b }],
  7: [{ f: 1106, s: S7a }, { f: 1235, dur: 28, s: S7b }],
  8: [{ f: 1366, s: S8a }, { f: 1510, dur: 32, s: S8b }],
  9: [{ f: 1691, s: S9a }, { f: 1880, cut: true, s: S9b }],
  10: [{ f: 2040, s: S10a }, { f: 2145, dur: 28, s: S10b }],
  11: [{ f: 2234, s: S11a }, { f: 2350, dur: 30, s: S11b }],
  12: [{ f: 2448, s: S12a }, { f: 2545, cut: true, s: S12b }],
};

// impact kicks: boat flip slam, funnel overflow splash, record punch
const KICKS: [number, number][] = [[34.6, 1.2], [53.2, 0.6], [79.5, 0.5]];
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

// ---------------- lens: depth of field + foreground framing ----------------
export type Dof = { f: number; dur?: number; cInf: number; focus?: (f: number) => V3 };
export const DOF: Dof[] = [
  { f: 0, cInf: 13 },          // hook: boat + wall sharp, banks soft
  { f: 137, cInf: 0 },         // village aerial establishing
  { f: 210, dur: 32, cInf: 10 }, // villagers MS
  { f: 314, cInf: 8 },         // legend golden wall
  { f: 503, cInf: 0 },         // moon muara aerial
  { f: 668, cInf: 0 },         // funnel aerial
  { f: 879, cInf: 12 },        // fisherman shock MS
  { f: 985, dur: 30, cInf: 6 }, // flip wide
  { f: 1106, cInf: 10 },       // warn MS
  { f: 1366, cInf: 12 },       // kitchen MS
  { f: 1510, dur: 32, cInf: 14 }, // funnel CU
  { f: 1691, cInf: 5 },        // walking wall tracking
  { f: 1880, cInf: 0 },        // aerial upstream
  { f: 2040, cInf: 12 },       // surfer MS
  { f: 2234, cInf: 6 },        // record golden wide
  { f: 2448, cInf: 8 },        // moon close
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

/** near framing props (nipah fronds / bakau roots built by world.ts): visible while a <= f < b */
export type Fg = { a: number; b: number; kit: string; pos: V3; s?: number; yaw?: number };
export const FOREGROUND: Fg[] = [
  { a: 210, b: 314, kit: "nipah", pos: [-6.2, 0, -13.5], s: 3.2, yaw: 0.5 },
  { a: 879, b: 985, kit: "nipah", pos: [-6.4, 0, -8], s: 3.0, yaw: -0.4 },
  { a: 1106, b: 1366, kit: "nipah", pos: [-5.6, 0, -13], s: 3.4, yaw: 0.8 },
  { a: 2448, b: 2545, kit: "nipah", pos: [-6.0, 0, -12.5], s: 3.2, yaw: 0.3 },
];
