// Timeline of "Payung Lipat Mini (Sinta)" — Reels afiliasi Facebook Ngubekin id, INDONESIA version.
// Script locked (VO V3); words.json is an ESTIMATE at ~2.3 kata/detik (Bram VO not recorded yet), so every
// beat below is keyed to the estimated word times and must be re-timed when the real VO lands.
// Camera grammar follows the template: continuous slow push-ins, symmetric smootherstep glides 18-40 f,
// big reframes are cuts, impacts are 7-frame flip kicks, no hand-held float.
// World layout: one kampung street along z. Road x -3.5..3.5, sidewalks to |x| 5.6, house fronts |x| ~7.
// Sinta's journey runs south -> north: home (z -19) -> warung (z 14) -> emperan toko (z 2.5, she runs back
// south to it) -> tracking north under the mini umbrella -> golden street (z 16..30) -> hero (z 34).
// Ground level y = 0 everywhere (D0 = 0; build.ts house() defaults to it).
export const FPS = 30;
export const TOTAL = 1420; // 47.3 s (VO Bram asli 46,524 dtk + tail hold)
export const D0 = 0; // street level (m)
export type V3 = [number, number, number];

export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
export const smooth = (x: number) => { const u = clamp01(x); return u * u * (3 - 2 * u); };
export const easeOut = (u: number) => 1 - (1 - clamp01(u)) ** 4;
const lerp = (a: number, b: number, u: number) => a + (b - a) * u;
/** smoothstep between two frames */
const seg = (f: number, a: number, b: number) => smooth((f - a) / (b - a));

// ---------------- story physics ----------------
/** Sinta's ground position per shot (x, z). Card scale 0.9: crown ~1.51 m, raised right hand ~1.29 m. */
export const sintaAt = (id: number, f: number): { x: number; z: number } => {
  switch (id) {
    case 1: return { x: -4.3, z: -19 };
    case 2: { // out of the warung door, pause as the sky breaks, then run south to the emperan
      const walk = seg(f, 295, 362), run = seg(f, 404, 529);
      const x = lerp(lerp(-6.1, -5.0, walk), -5.05, run);
      const z = lerp(lerp(13.6, 12.7, walk), 4.1, run);
      return { x, z };
    }
    case 3: return { x: -5.05, z: 4.1 }; // under the emperan awning (awning edge x -4.35)
    case 4: { // steps out into the rain and strolls north, camera tracking ahead of her
      const u = clamp01((f - 788) / 80);
      return { x: lerp(-4.4, -1.8, smooth(u)), z: lerp(4.6, 11.2, u) };
    }
    case 5: { // beat 1 fold while strolling slowly; beat 2 (cut) walk in the sun for shade
      if (f < 983) { const u = clamp01((f - 868) / 115); return { x: -1.8, z: lerp(15.5, 18.6, u) }; }
      const u = clamp01((f - 983) / 151); return { x: -1.25, z: lerp(23.5, 29.5, u) };
    }
    case 6: return { x: -0.85, z: 34 };
    default: return { x: 0, z: 0 };
  }
};
/** rain intensity 0..1 and ground wetness 0..1 per shot (sky/fog/puddles/wet road follow these) */
export const rainAt = (id: number, f: number): number => {
  if (id === 2) return seg(f, 355, 409); // "langit yang tadi cerah langsung tumpah" (tumpah ~f399)
  if (id === 3 || id === 4) return 1;
  if (id === 5) return 0.12 * (1 - seg(f, 868, 920)); // last drizzle as the golden light breaks
  return 0;
};
export const wetAt = (id: number, f: number): number => {
  if (id === 2) return seg(f, 366, 500);
  if (id === 3 || id === 4) return 1;
  if (id === 5) return lerp(0.6, 0.3, clamp01((f - 868) / 266));
  if (id === 6) return 0.22;
  return 0;
};
/**
 * Mini umbrella state. `o` = openness 0..1 (canopy radius/ribs follow it in world.ts).
 * `carry` = capsule travel 0 = in the selempang bag (right hip), 1 = in the raised right hand.
 * Click lands 0-3 f before the word "klik" (est. f741): opening f738-756 with a small overshoot in world.
 */
export const umbrellaAt = (id: number, f: number): { o: number; carry: number; show: boolean } => {
  switch (id) {
    case 3: return { show: true, carry: seg(f, 547, 593), o: seg(f, 738, 756) };
    case 4: return { show: true, carry: 1, o: 1 };
    case 5: {
      if (f < 983) return { show: true, o: 1 - seg(f, 886, 922), carry: 1 - seg(f, 925, 966) }; // fold, back in the bag
      return { show: true, carry: seg(f, 993, 1029), o: seg(f, 1034, 1054) }; // out again for shade
    }
    case 6: return { show: true, carry: 1, o: 1 };
    default: return { show: false, carry: 0, o: 0 };
  }
};
/** label-chip windows (Root.tsx overlay; frames, inclusive start / exclusive end) */
export const CHIPS = {
  hook: [0, 70] as const,          // "PAYUNG SELALU KETINGGALAN?!" big hook title
  segenggaman: [625, 734] as const,
  klik: [738, 806] as const,       // carries a few frames into the tracking shot
  varian: [1150, 1261] as const,   // "PILIH VARIAN OTOMATIS YA" over the checkout line
};

// ---------------- shots ----------------
export type Light = "day" | "golden";
export type Crowd = "home" | "warung" | "emperan" | "tracking" | "reda" | "hero";
export type ShotDef = { id: number; a: number; b: number; light: Light; crowd: Crowd; tau: (t: number) => number; towns?: boolean };
export const SHOTS: ShotDef[] = [
  { id: 1, a: 0, b: 295, light: "day", crowd: "home", tau: (t) => t },        // hook: payung tongkat ronda di pintu rumah
  { id: 2, a: 295, b: 541, light: "day", crowd: "warung", tau: (t) => t },    // sialnya: hujan tumpah, lari ke emperan
  { id: 3, a: 541, b: 788, light: "day", crowd: "emperan", tau: (t) => t },   // produk: kapsul segenggaman, klik kebuka
  { id: 4, a: 788, b: 868, light: "day", crowd: "tracking", tau: (t) => t },  // jalan santai, belanjaan kering
  { id: 5, a: 868, b: 1134, light: "golden", crowd: "reda", tau: (t) => t },  // reda dilipat + panas buat teduh
  { id: 6, a: 1134, b: TOTAL, light: "day", crowd: "hero", tau: (t) => t },   // penutup: varian otomatis + pertanyaan tim
];
/** crossfade at the weather/time change into golden; a white 4-frame flash (lightning) into the rain shot */
export const XFADE: Record<number, number> = { 5: 10 };
export const FLASH_AT = 295;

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

// shot 1 hook: wide down the kampung street (houses layered, stall far east) -> glide in on Sinta vs the
// tongkat-ronda umbrella leaning by her door (umbrella at x -6.35, z -16.9, top ~2.35 m)
const S1a = (f: number) => dolly([3.4, 3.1, -28.5], [-4.7, 1.75, -18.4], pushK(f, 0, 0.0022), { fov: 44 });
const S1b = (f: number) => dolly([1.1, 2.35, -25.2], [-5.0, 1.6, -18.1], pushK(f, 134, 0.0018, 0.004, 30), { fov: 42, roll: -0.035 });
// shot 2 sialnya: warung wide -> side tracking as she runs south past the toko fronts to the emperan
const S2a = (f: number) => dolly([4.6, 3.3, 21.5], [-5.6, 1.7, 13.2], pushK(f, 295, 0.002), { fov: 44 });
const S2b = (f: number) => { const s = sintaAt(2, f); return dolly([3.3, 2.5, s.z + 2.2], [-5.1, 1.45, s.z - 0.4], pushK(f, 404, 0.0012), { fov: 43, roll: 0.04 }); };
// shot 3 produk close-up under the emperan: capsule in hand -> push-in punch on the click
const S3a = (f: number) => dolly([-0.4, 2.15, 10.4], [-5.0, 1.62, 4.1], pushK(f, 541, 0.0016), { fov: 42 });
const S3b = (f: number) => dolly([-1.5, 2.0, 8.9], [-5.0, 1.66, 4.1], pushK(f, 714, 0.0012, 0.006, 26), { fov: 41, roll: -0.03 });
// shot 4 tracking: camera ahead of her, walking north under the open umbrella, shops/trees passing
const S4a = (f: number) => { const s = sintaAt(4, f); return dolly([s.x + 3.6, 2.45, s.z + 7.6], [s.x - 0.2, 1.58, s.z], pushK(f, 788, 0.0015), { fov: 43, roll: 0.03 }); };
const S4b = (f: number) => { const s = sintaAt(4, f); return dolly([s.x + 4.6, 2.2, s.z + 6.4], [s.x - 0.2, 1.55, s.z], pushK(f, 831, 0.0018), { fov: 42, roll: -0.03 }); };
// shot 5 reda + panas: golden fold-in MS -> cut to sunnier tracking with the umbrella back up for shade
const S5a = (f: number) => { const s = sintaAt(5, f); return dolly([s.x + 4.3, 2.5, s.z - 6.8], [s.x, 1.6, s.z], pushK(f, 868, 0.0016), { fov: 43, roll: -0.03 }); };
const S5b = (f: number) => { const s = sintaAt(5, f); return dolly([s.x + 3.9, 2.6, s.z + 7.4], [s.x, 1.62, s.z], pushK(f, 983, 0.0016), { fov: 43, roll: 0.035 }); };
// shot 6 hero: frontal grin under the open umbrella, street receding behind; this framing is also the cover
// (look y 1.7 at ~6 m: canopy top ~2.3 m sits ~37% from frame top, clear of the cover title)
const S6a = (f: number) => dolly([1.7, 2.55, 41.6], [-0.9, 1.72, 34], pushK(f, 1134, 0.0016), { fov: 42 });
const S6b = (f: number) => dolly([1.0, 2.35, 40.1], [-0.9, 1.7, 34], pushK(f, 1255, 0.0014, 0.0035, 30), { fov: 41, roll: 0.03 });

const CAMS: Record<number, Key[]> = {
  1: [{ f: 0, s: S1a }, { f: 134, dur: 36, s: S1b }],
  2: [{ f: 295, s: S2a }, { f: 404, dur: 30, s: S2b }],
  3: [{ f: 541, s: S3a }, { f: 714, dur: 28, s: S3b }],
  4: [{ f: 788, s: S4a }, { f: 831, dur: 26, s: S4b }],
  5: [{ f: 868, s: S5a }, { f: 983, cut: true, s: S5b }],
  6: [{ f: 1134, s: S6a }, { f: 1255, dur: 30, s: S6b }],
};

// impact kicks: the click pop, a thunder rumble as the rain dumps, the shade reopen
const KICKS: [number, number][] = [[738 / FPS, 0.55], [404 / FPS, 0.4], [1036 / FPS, 0.4]];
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
  const m = (3 / 572) * Math.tan((c.fov * Math.PI) / 322) * L * a;
  return { ...c, look: [c.look[0] - (d[2] / h) * m, c.look[1] + 0.6 * m, c.look[2] + (d[0] / h) * m], roll: c.roll + a * 0.004 };
};
export const keyEnd = (id: number, f: number) => {
  let e = 0;
  for (const k of CAMS[id]) if (f >= k.f) e = k.f + (k.cut ? 0 : k.dur ?? 24);
  return Math.max(f, e);
};

// ---------------- lens: depth of field + foreground framing ----------------
export type Dof = { f: number; dur?: number; cInf: number; focus?: (f: number) => V3 };
const focusSinta = (id: number) => (f: number): V3 => { const s = sintaAt(id, f); return [s.x, 1.45, s.z]; };
export const DOF: Dof[] = [
  { f: 0, cInf: 7, focus: focusSinta(1) },     // hook wide: street depth softens far
  { f: 134, dur: 36, cInf: 10, focus: focusSinta(1) },
  { f: 295, cInf: 5, focus: focusSinta(2) },   // warung wide
  { f: 404, dur: 30, cInf: 8, focus: focusSinta(2) }, // run tracking
  { f: 541, cInf: 13, focus: focusSinta(3) },  // produk close-up
  { f: 788, cInf: 10, focus: focusSinta(4) },  // tracking under umbrella
  { f: 868, cInf: 9, focus: focusSinta(5) },   // golden fold
  { f: 983, cInf: 8, focus: focusSinta(5) },  // shade walk
  { f: 1134, cInf: 12, focus: focusSinta(6) }, // hero / cover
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

/** near framing props (leaf clusters built by world.ts): visible while a <= f < b */
export type Fg = { a: number; b: number; kit: string; pos: V3; s?: number; yaw?: number };
export const FOREGROUND: Fg[] = [
  { a: 0, b: 295, kit: "daun", pos: [1.9, 0, -24.8], s: 3.4, yaw: 0.6 },
  { a: 788, b: 868, kit: "daun", pos: [1.6, 0, 14.6], s: 3.0, yaw: -0.5 },
  { a: 1134, b: TOTAL, kit: "daun", pos: [2.2, 0, 38.2], s: 3.2, yaw: 0.4 },
];
