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
    case 1: return { x: -5.15, z: -17.9 }; // beside (not in front of) the long umbrella at z -16.75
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
    case 5: { // one continuous stroll home: fold -> bag -> reopen for shade, no location jump mid-demo
      const u = clamp01((f - 868) / 266);
      return { x: lerp(-1.8, -1.25, u), z: lerp(15.5, 29.5, u) };
    }
    case 6: { // tail beats: walk home, stop for the fold/bag + re-click demo, then face camera for the question
      if (f < 1180) { const u = clamp01((f - 1134) / 46); return { x: lerp(-1.1, -0.95, u), z: lerp(31.6, 33.0, u) }; }
      if (f < 1285) { const u = clamp01((f - 1180) / 105); return { x: lerp(-0.95, -0.85, u), z: lerp(33.0, 33.6, u) }; }
      return { x: -0.85, z: 33.6 };
    }
    default: return { x: 0, z: 0 };
  }
};
/** rain intensity 0..1 and ground wetness 0..1 per shot (sky/fog/puddles/wet road follow these) */
export const rainAt = (id: number, f: number): number => {
  // hook: the first drops are already clearly falling in frame 0 ("pas hujan turun" f61-78),
  // then ease off; 0.75 (was 0.42, near-invisible in the round-1 still) so frame 0 reads as rain
  if (id === 1) return 0.75 * (1 - 0.5 * seg(f, 85, 170));
  if (id === 2) return seg(f, 380, 432); // "langsung tumpah" f419-434
  if (id === 3 || id === 4) return 1;
  if (id === 5) return 0.12 * (1 - seg(f, 868, 920)); // last drizzle as the golden light breaks
  return 0;
};
export const wetAt = (id: number, f: number): number => {
  if (id === 1) return lerp(0.3, 0.45, clamp01(f / 295)); // reflective puddles in the hook foreground
  if (id === 2) return seg(f, 395, 520);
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
    // capsule out of the bag on "payung lipat mini ini" (f650-690), held segenggaman, click opens
    // just before the word "klik" (f776): opening f773-791, finishing as she steps out in shot 4
    case 3: return { show: true, carry: seg(f, 605, 662), o: seg(f, 773, 791) };
    case 4: return { show: true, carry: 1, o: seg(f, 773, 791) };
    case 5: {
      // "dilipat lagi" f973-997 (fold leads the word slightly), capsule into the bag on
      // "tas tetap ringan" (f997-1030), out again and re-clicked for shade on "kepakai buat teduh"
      if (f < 1038) return { show: true, o: 1 - seg(f, 938, 982), carry: 1 - seg(f, 985, 1025) };
      return { show: true, carry: seg(f, 1038, 1060), o: seg(f, 1062, 1082) };
    }
    case 6: {
      // tail demo, varied per VO beat: fold + into the bag over "checkout / varian otomatis",
      // capsule back out, re-click opening just before "klik" (f1268), then held open for the question
      if (f < 1245) return { show: true, o: 1 - seg(f, 1185, 1215), carry: 1 - seg(f, 1218, 1242) };
      return { show: true, carry: seg(f, 1245, 1259), o: seg(f, 1260, 1278) };
    }
    default: return { show: false, carry: 0, o: 0 };
  }
};
/** label-chip windows (Root.tsx overlay; frames, inclusive start / exclusive end) */
export const CHIPS = {
  hook: [0, 78] as const,          // "PAYUNG SELALU KETINGGALAN?!" until "hujan turun?" ends (f78)
  segenggaman: [700, 770] as const, // "ukurannya segenggaman" f699-737, held while she grips it
  klik: [770, 845] as const,       // click pop + into the tracking shot
  varian: [1170, 1248] as const,   // "pas checkout, pilih varian otomatisnya ya" f1166-1229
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

// v4 camera grammar: wide lens (fov 50-54) close and low (y 1.4-1.9, subject 4-6 m), always pushing
// or gliding. Look height is set per shot so the word captions (centre 66%) land on shins/ankles or
// foreground ground, never on the face, bag, capsule or canopy; Sinta sits off-centre where the
// caption line would otherwise cross the product. No foreground leaf blobs anywhere (see FOREGROUND).
// Round-2 reframe (from the round-1 stills): captions sit at centre 66% and cannot move, so the
// subject moves instead. Shots 1/5/6 (+cover) go closer with a HIGHER look point: Sinta is bigger,
// her feet land ~79-85% y (empty foreground shrinks from ~40% to ~15-20%), and the bag drops below
// the caption line. Shot 3 goes the other way (LOWER look) so the caption falls under the bag on
// shins/ground instead of across her chest. Screen % below are projection estimates at the stills.
// shot 1 hook: closer MS from the north-east. Sinta (-5.15,-17.9) ~78% x, crown ~42% y, feet ~79% y;
// the long umbrella (base -5.95,-16.75, top y 2.22) fully visible at ~19% x, tip ~25% y, below the
// hook title (ends ~21% y); first rain already falling at full title opacity in frame 0.
const S1a = (f: number) => dolly([-1.7, 1.62, -15.65], [-5.6, 1.18, -17.4], pushK(f, 0, 0.0026), { fov: 52 });
const S1b = (f: number) => dolly([-2.05, 1.58, -15.95], [-5.62, 1.14, -17.42], pushK(f, 134, 0.0022, 0.004, 30), { fov: 50, roll: -0.03 });
// shot 2 sialnya: closer warung MS from the south-east (crosswalk + puddles fill the foreground,
// ibu warung visible left behind the counter) -> cut to closer side tracking for the run south
// (crown ~38% y, feet ~75% y: the whole card, dress included, reads as one body)
const S2a = (f: number) => dolly([-1.2, 1.75, 9.2], [-5.5, 0.8, 13.4], pushK(f, 295, 0.0026), { fov: 52 });
const S2b = (f: number) => { const s = sintaAt(2, f); return dolly([-1.65, 1.58, s.z + 1.85], [-5.05, 1.0, s.z - 0.15], pushK(f, 404, 0.0016), { fov: 54, roll: 0.035 }); };
// shot 3 produk under the emperan, LOW look: face ~46% y, bag ~57-63% y, so the 66% caption lands
// under the bag; capsule grip by the segenggaman chip arrow (640,815), canopy apex ~22% y by the
// klik chip arrow (650,445)
const S3a = (f: number) => dolly([-1.15, 1.78, 7.9], [-5.3, 0.98, 3.9], pushK(f, 541, 0.002), { fov: 52 });
const S3b = (f: number) => dolly([-1.8, 1.72, 7.05], [-5.24, 1.08, 3.97], pushK(f, 714, 0.0016, 0.006, 26), { fov: 50, roll: -0.03 });
// shot 4 tracking: camera ahead-east of her, closer + higher look, arcing to a side angle; bag
// below the caption line, less empty road in the foreground
const S4a = (f: number) => {
  const s = sintaAt(4, f), u = seg(f, 788, 868);
  return dolly([s.x + lerp(2.8, 3.8, u), lerp(1.68, 1.56, u), s.z + lerp(4.2, 2.4, u)],
    [s.x - 0.15, lerp(1.3, 1.16, u), s.z], pushK(f, 788, 0.0018), { fov: 52, roll: lerp(0.03, -0.03, u) });
};
// shot 5 reda + panas, one continuous stroll, three closer angles per beat with higher look
// (feet ~80% y, bag ~70% y under the caption, road no longer a big empty black foreground):
// front-east fold, side for capsule-into-bag, front reopen for shade
const S5a = (f: number) => { const s = sintaAt(5, f); return dolly([s.x + 3.0, 1.66, s.z + 3.9], [s.x, 1.32, s.z], pushK(f, 868, 0.0018), { fov: 52, roll: -0.03 }); };
const S5b = (f: number) => { const s = sintaAt(5, f); return dolly([s.x + 4.0, 1.58, s.z + 1.3], [s.x + 0.1, 1.12, s.z], pushK(f, 985, 0.0018), { fov: 54, roll: 0.03 }); };
const S5c = (f: number) => { const s = sintaAt(5, f); return dolly([s.x + 2.4, 1.5, s.z + 4.4], [s.x, 1.4, s.z], pushK(f, 1062, 0.0018), { fov: 52, roll: -0.025 }); };
// shot 6 tail, varied per VO beat, all closer + higher look: side-tracking walk home -> front-side
// fold/into-bag -> grip close-up re-click -> frontal question, which is also the cover framing
// (frame ~1355: Sinta crown ~50% y, feet ~85% y, canopy apex ~30% y at the cover title's lower
// edge, bag ~72% y clear under the caption; road foreground cut to ~15% of frame)
const S6a = (f: number) => { const s = sintaAt(6, f); return dolly([s.x + 4.1, 1.64, s.z + 1.9], [s.x, 1.16, s.z], pushK(f, 1134, 0.0018), { fov: 54, roll: 0.03 }); };
const S6b = (f: number) => { const s = sintaAt(6, f); return dolly([s.x + 3.3, 1.5, s.z + 2.9], [s.x + 0.15, 1.06, s.z], pushK(f, 1180, 0.002), { fov: 52, roll: -0.03 }); };
const S6c = (f: number) => { const s = sintaAt(6, f); return dolly([s.x + 1.8, 1.7, s.z + 3.1], [s.x + 0.3, 1.34, s.z], pushK(f, 1235, 0.0016, 0.005, 26), { fov: 50, roll: 0.025 }); };
const S6d = (f: number) => { const s = sintaAt(6, f); return dolly([s.x + 1.0, 1.7, s.z + 4.5], [s.x - 0.05, 1.42, s.z], pushK(f, 1285, 0.0016, 0.0035, 30), { fov: 52, roll: -0.02 }); };

const CAMS: Record<number, Key[]> = {
  1: [{ f: 0, s: S1a }, { f: 134, dur: 36, s: S1b }],
  2: [{ f: 295, s: S2a }, { f: 404, cut: true, s: S2b }],
  3: [{ f: 541, s: S3a }, { f: 714, dur: 40, s: S3b }],
  4: [{ f: 788, s: S4a }],
  5: [{ f: 868, s: S5a }, { f: 985, dur: 34, s: S5b }, { f: 1062, dur: 30, s: S5c }],
  6: [{ f: 1134, s: S6a }, { f: 1180, dur: 34, s: S6b }, { f: 1235, dur: 30, s: S6c }, { f: 1285, dur: 34, s: S6d }],
};

// impact kicks: thunder as the rain dumps, the three click pops (emperan, shade, tail re-click)
const KICKS: [number, number][] = [[404 / FPS, 0.4], [773 / FPS, 0.55], [1062 / FPS, 0.4], [1260 / FPS, 0.5]];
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
  { f: 0, cInf: 10, focus: focusSinta(1) },    // hook medium shot
  { f: 134, dur: 36, cInf: 12, focus: focusSinta(1) },
  { f: 295, cInf: 8, focus: focusSinta(2) },   // warung MS
  { f: 404, cInf: 10, focus: focusSinta(2) },  // run tracking (cut)
  { f: 541, cInf: 13, focus: focusSinta(3) },  // produk close-up
  { f: 714, dur: 40, cInf: 14, focus: focusSinta(3) }, // click punch
  { f: 788, cInf: 10, focus: focusSinta(4) },  // tracking under umbrella
  { f: 868, cInf: 10, focus: focusSinta(5) },  // golden fold
  { f: 985, dur: 34, cInf: 12, focus: focusSinta(5) },  // capsule into bag, side angle
  { f: 1062, dur: 30, cInf: 11, focus: focusSinta(5) }, // shade reopen, front-low
  { f: 1134, cInf: 10, focus: focusSinta(6) }, // walk home, side tracking
  { f: 1180, dur: 34, cInf: 12, focus: focusSinta(6) }, // fold / into bag
  { f: 1235, dur: 30, cInf: 14, focus: focusSinta(6) }, // re-click grip close-up
  { f: 1285, dur: 34, cInf: 12, focus: focusSinta(6) }, // question frontal / cover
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

/** near framing props (leaf clusters built by world.ts): visible while a <= f < b.
 *  v4: intentionally EMPTY — the old "daun" clusters sat ~4 m from the hook camera and rendered as a
 *  big green blob covering the top of frame 0 (blind-rater point 1). Foreground interest now comes
 *  from low props in world.ts (puddles, pots, crosswalk, parked motors) that never cover a face. */
export type Fg = { a: number; b: number; kit: string; pos: V3; s?: number; yaw?: number };
export const FOREGROUND: Fg[] = [];
