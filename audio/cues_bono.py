# Ombak Bono soundtrack cues, built ONLY from the template audio modules copied verbatim beside this file
# (dsp.py / instruments.py / sfx_gen.py). Conventions follow templates/audio/cues.md + SKILL.md:
# voice gain-only (tempo untouched), music march ducked -3 dB under speech (key = words.json),
# music ~10 LU under voice ("music +3 dB" standard), SFX stem -6 dB relative, master -15 LUFS, TP <= -1.2.
# Output: ../voice/mix-3d.wav (48 kHz stereo) + cues_bono.md. Run: python3 cues_bono.py
import json, os, subprocess, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import dsp as D
import instruments as I
import sfx_gen as S

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))          # ombak-bono/
DUR = 2622 / 30                                        # 87.4 s, follows the voice as-is
N = D.ns(DUR)
r = D.rng(20261210)

voice_mp3 = os.path.join(ROOT, "voice", "voice_elevenlabs_asli.mp3")
voice_wav = os.path.join(HERE, "voice48.wav")
subprocess.run(["ffmpeg", "-y", "-nostdin", "-v", "error", "-i", voice_mp3, "-ar", "48000", "-ac", "2", voice_wav], check=True)
voice, _ = D.read_wav(voice_wav)
voice = voice[:, :N] if voice.shape[1] >= N else np.pad(voice, ((0, 0), (0, N - voice.shape[1])))
words = json.load(open(os.path.join(ROOT, "voice", "words.json")))

music = np.zeros((2, N)); sfx = np.zeros((2, N))
def add(buf, x, t, gain=1.0, pan=0.0):
    if x.ndim == 1: x = D.pan(x, pan)
    D.place(buf, x * gain, t)

# ---------- music: original march (Bb major, 120 bpm), sections per shot ----------
Q = 0.5  # quarter at 120 bpm
CH = {"Bb": (46, [58, 62, 65]), "Eb": (39, [55, 58, 63]), "F": (41, [57, 60, 65]), "Gm": (43, [55, 58, 62]), "Cm": (36, [55, 60, 63])}
# (start, end, chord cycle, intensity, melody?) — hook tutti, village light, legend low, moon pad,
# funnel build, flip stop, warn, kitchen music-box, wall march, surf, record swell, moon close
SECTIONS = [
    (0.0, 4.57, ["Bb", "Eb", "Bb", "F"], 1.0, True),
    (4.57, 10.47, ["Bb", "Gm", "Eb", "F"], 0.55, True),
    (10.47, 16.77, ["Gm", "Eb", "Gm", "F"], 0.5, False),
    (16.77, 22.3, ["Eb", "Bb", "Cm", "F"], 0.45, False),
    (22.3, 29.3, ["Bb", "Eb", "Cm", "F"], 0.8, True),
    (29.3, 34.55, ["Gm", "Gm", "Eb", "F"], 0.35, False),   # tension, then DEAD STOP at the flip
    (36.9, 45.53, ["Bb", "Eb", "Bb", "F"], 0.6, True),
    (45.53, 56.37, ["Eb", "Bb", "Eb", "F"], 0.4, True),    # kitchen: music-box colour below
    (56.37, 68.0, ["Bb", "F", "Bb", "Eb"], 0.85, True),
    (68.0, 74.47, ["Bb", "Eb", "F", "Bb"], 0.9, True),
    (74.47, 81.63, ["Bb", "Eb", "Bb", "F"], 1.0, True),
    (81.63, DUR, ["Eb", "Bb", "Eb", "Bb"], 0.4, False),
]
MELODY = [70, 74, 77, 74, 72, 70, 69, 70, 74, 74, 77, 79, 77, 74, 72, 70]  # original march tune, Bb major
for (t0, t1, cycle, inten, mel) in SECTIONS:
    bar = 0; t = t0
    while t < t1 - 0.01:
        name = cycle[bar % len(cycle)]; root, tri = CH[name]
        for beat in range(4):
            bt = t + beat * Q
            if bt >= t1: break
            if beat % 2 == 0: add(music, I.brass(I.m2f(root), Q * 0.92, vel=0.55 * inten, r=r, kind="tuba"), bt, 0.8)
            else:
                for m in tri: add(music, I.brass(I.m2f(m), Q * 0.7, vel=0.30 * inten, r=r, kind="horn"), bt, 0.55)
            add(music, I.snare(vel=0.32 * inten, r=r), bt, 0.5)
            if mel:
                note = MELODY[(bar * 4 + beat) % len(MELODY)]
                inst = I.musicbox if 45.53 <= t0 < 56.37 else I.glock
                add(music, inst(I.m2f(note), vel=0.5 * inten, r=r), bt, 0.8, pan=0.15)
        t += 4 * Q; bar += 1
# final chord ring-out on "apa."
for m in [46, 58, 62, 65, 70]:
    add(music, I.pad([I.m2f(m)], 2.6, vel=0.4, r=r), 86.55, 0.8)
add(music, I.triangle(vel=0.35, r=r), 86.55, 0.7)

# ---------- SFX events (cue sheet) ----------
EVENTS = []
def ev(t, name, x, gain=1.0, pan=0.0):
    add(sfx, x, t, gain, pan); EVENTS.append((t, name))
# river bed under everything except the kitchen
add(sfx, S.water_bed(45.5, r, close=0.8), 0.0, 0.30)
add(sfx, S.water_bed(DUR - 56.37, r, close=0.9), 56.37, 0.32)
# hook: rumble swell + whoosh as the wall runs in
ev(0.2, "gemuruh Bono (hook)", D.lp(D.colored(D.ns(4.4), r, slope=1.6), 320) * D.curve(D.ns(4.4), [(0, 0.15), (3.2, 1.0), (4.4, 0.55)]), 0.85)
ev(1.4, "whoosh dinding air", S.whoosh(2.6, r, peak=0.5), 0.8)
ev(4.57, "flash button", I.cymbal(vel=0.5, r=r), 0.55)
# village: rumble far off, birds burst at 8.4
ev(6.9, "gemuruh jauh", D.lp(D.colored(D.ns(3.4), r, slope=1.8), 240) * D.curve(D.ns(3.4), [(0, 0.1), (2.6, 0.8), (3.4, 0.4)]), 0.6)
for i in range(7):
    f0 = 2400 + r.random() * 1800
    chirp = D.modal(0.22, [(f0, 0.5, 0.05), (f0 * 1.34, 0.3, 0.04)], r=r, glide=0.25)
    ev(8.4 + i * 0.16, "burung kaget" if i == 0 else "", chirp, 0.35, pan=-0.4 + i * 0.12)
# legend: low swell + creaks
ev(10.6, "gemuruh legenda", D.lp(D.colored(D.ns(6.0), r, slope=1.7), 280) * D.curve(D.ns(6.0), [(0, 0.12), (4.4, 1.0), (6.0, 0.5)]), 0.8)
ev(13.5, "kayu berderit", S.creak(1.6, r), 0.4)
# moon/tide + funnel: whoosh in, water rising
ev(17.2, "pasang masuk muara", S.whoosh(4.2, r, peak=0.4, f_lo=220, f_hi=1100), 0.75)
ev(24.5, "arus bertabrakan", S.splash_big(r), 0.5)
ev(27.6, "dinding berdiri", S.whoosh(1.8, r, peak=0.45), 0.7)
# flip: dead stop in music (section gap), splash + timber + kick
ev(34.55, "perahu terbalik (splash)", S.splash_big(r), 1.0)
ev(34.6, "kayu patah", S.wood_crack(r), 0.7)
ev(35.4, "gelembung", S.bubbles(1.4, r, rate=26), 0.4)
# warn: rumble returns
ev(42.1, "gemuruh mendekat", D.lp(D.colored(D.ns(3.4), r, slope=1.7), 300) * D.curve(D.ns(3.4), [(0, 0.15), (3.0, 1.0), (3.4, 0.6)]), 0.75)
# kitchen: pour + overflow splash + clinks
ev(49.1, "menuang air ke corong", S.bubbles(4.6, r, rate=40, f_lo=500, f_hi=3200), 0.55)
ev(53.25, "air tumpah", S.splash_big(r), 0.45)
ev(54.6, "gelas berdenting", S.clink(r), 0.4)
# walking wall + surf + record
ev(56.6, "dinding berjalan", S.whoosh(5.0, r, peak=0.42, f_lo=200, f_hi=900), 0.7)
ev(68.2, "peselancar (spray)", S.whoosh(3.4, r, peak=0.4), 0.65)
ev(74.6, "sorak warga", S.babble(3.2, r, base=180, scale=1.0), 0.4)
ev(79.5, "rekor dunia (cymbal)", I.cymbal(vel=0.65, r=r), 0.7)
ev(81.7, "malam tenang", S.bubbles(2.0, r, rate=14), 0.25)

# ---------- ducking + levels (cues.md convention) ----------
spans = [(w["s"], w["e"]) for w in words]
ctrl = 100; nc = int(DUR * ctrl) + 2
duck = np.ones(nc)
for a, b in spans:
    duck[int(a * ctrl):int(b * ctrl) + 1] = D.dbg(-3.0)
# smooth duck edges (~90 ms)
k = np.ones(9) / 9; duck = np.convolve(np.pad(duck, 4, mode="edge"), k, mode="valid")[:nc]
env = np.interp(np.arange(N) / D.SR, np.arange(nc) / ctrl, duck)
music *= env
# level targets relative to voice integrated loudness
vI = D.integrated(voice)
def scale_to(buf, target_lufs):
    return buf * D.dbg(target_lufs - D.integrated(buf))
music = scale_to(music, vI - 10.0)          # ~10 LU under voice after duck ("music +3" standard)
sfx = scale_to(sfx, vI - 16.0)              # SFX stem -6 dB relative to music bed
mix = voice + music + sfx
# master to -15 LUFS with simple ceiling
mix *= D.dbg(-15.0 - D.integrated(mix))
tp = D.true_peak(mix)
if tp > -1.2: mix *= D.dbg(-1.2 - tp)
out = os.path.join(ROOT, "voice", "mix-3d.wav")
D.write_wav(out, mix, bits=24)
print(f"voice {vI:.1f} LUFS | music {D.integrated(music):.1f} | sfx {D.integrated(sfx):.1f} | mix {D.integrated(mix):.1f} LUFS TP {D.true_peak(mix):.2f} dBTP -> {out}")
with open(os.path.join(HERE, "cues_bono.md"), "w") as fh:
    fh.write("# Ombak Bono — cue sheet (template audio modules, verbatim)\n\n")
    fh.write(f"Voice gain-only, tempo utuh. Music march Bb 120bpm duck -3 dB (words.json), ~10 LU di bawah voice; SFX stem -6 dB relatif. Master {D.integrated(mix):.1f} LUFS, TP {D.true_peak(mix):.2f} dBTP.\n\n| t (s) | event |\n|---|---|\n")
    for t, name in EVENTS:
        if name: fh.write(f"| {t:.2f} | {name} |\n")
