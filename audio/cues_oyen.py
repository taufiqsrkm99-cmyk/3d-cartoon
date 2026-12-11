# Kucing Oren soundtrack cues, built ONLY from the template audio modules copied verbatim beside this file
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
DUR = 2587 / 30                                        # 87.4 s, follows the voice as-is
N = D.ns(DUR)
r = D.rng(20261211)

voice_mp3 = os.path.join(ROOT, "voice", "voice_bram_asli.mp3")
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
    (0.0, 5.67, ["Bb", "Eb", "Bb", "F"], 1.0, True),
    (5.67, 12.67, ["Bb", "Gm", "Eb", "F"], 0.6, True),
    (12.67, 21.97, ["Bb", "Eb", "Cm", "F"], 0.65, True),
    (21.97, 29.07, ["Eb", "Bb", "Eb", "F"], 0.45, True),
    (29.07, 38.0, ["Bb", "Eb", "Cm", "F"], 0.6, True),
    (38.0, 47.4, ["Bb", "F", "Bb", "Eb"], 0.8, True),
    (47.4, 54.77, ["Bb", "Eb", "Bb", "F"], 0.7, True),
    (54.77, 62.4, ["Eb", "Bb", "Eb", "F"], 0.75, True),
    (62.4, 68.9, ["Gm", "Gm", "Eb", "F"], 0.5, False),
    (68.9, 75.83, ["Gm", "Eb", "Gm", "F"], 0.45, False),
    (75.83, 82.17, ["Eb", "Bb", "Cm", "F"], 0.55, True),
    (82.17, DUR, ["Eb", "Bb", "Eb", "Bb"], 0.65, True),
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
                inst = I.musicbox if 21.97 <= t0 < 38.0 else I.glock
                add(music, inst(I.m2f(note), vel=0.5 * inten, r=r), bt, 0.8, pan=0.15)
        t += 4 * Q; bar += 1
# final chord ring-out on "apa."
for m in [46, 58, 62, 65, 70]:
    add(music, I.pad([I.m2f(m)], 2.6, vel=0.4, r=r), 84.6, 0.8)
add(music, I.triangle(vel=0.35, r=r), 84.6, 0.7)

# ---------- SFX events (cue sheet) ----------
EVENTS = []
def ev(t, name, x, gain=1.0, pan=0.0):
    add(sfx, x, t, gain, pan); EVENTS.append((t, name))
# kampung ambience bed: breeze + birds, quiet under voice
add(sfx, S.breeze(DUR, r, level=0.5), 0.0, 0.35)
add(sfx, S.bird_chirps(30.0, r, density=0.35), 0.5, 0.30)
add(sfx, S.bird_chirps(28.0, r, density=0.3), 47.0, 0.28)
add(sfx, S.crickets(18.0, r, voices=3), 68.9, 0.22)
# hook: warung clinks + suspect sting
ev(0.4, "warung pagi (denting gelas)", S.clink(r), 0.4)
ev(3.29, "tersangka Oyen (sting)", I.cymbal(vel=0.45, r=r), 0.5)
# pot falls, jemuran flap
ev(6.55, "pot bunga jatuh", S.wood_crack(r), 0.75)
ev(6.7, "pot pecah tanah", S.rattle(0.7, r, density=42), 0.6)
ev(8.75, "jemuran berkibar", S.flag_flutter(1.6, r), 0.5)
# TKP beats: roof steps, kerupuk crunch, yard
ev(13.2, "langkah di atap", S.stroll_step(r), 0.5)
ev(17.2, "kerupuk berderak", S.rattle(1.8, r, density=26), 0.45)
ev(20.4, "halaman tetangga", S.bird_chirps(1.6, r, density=0.8), 0.35)
# chromosome reveal sparkle
ev(25.89, "kromosom X (sparkle)", I.glock(I.m2f(86), vel=0.6, r=r), 0.8)
ev(26.3, "sparkle 2", I.glock(I.m2f(91), vel=0.5, r=r), 0.7)
ev(31.51, "gen menempel", I.musicbox(I.m2f(79), vel=0.55, r=r), 0.75)
ev(38.03, "delapan puluh persen (cymbal)", I.cymbal(vel=0.5, r=r), 0.55)
# patrol whoosh, vest reveal
ev(47.43, "patroli keliling kampung", S.whoosh(3.6, r, peak=0.35, f_lo=300, f_hi=1400), 0.6)
ev(59.69, "rompi petugas parkir (sting)", I.cymbal(vel=0.55, r=r), 0.6)
ev(60.1, "rompi sparkle", I.glock(I.m2f(88), vel=0.5, r=r), 0.7)
# caught again
ev(63.4, "pot jatuh lagi", S.wood_crack(r), 0.75)
ev(63.55, "warga kaget", S.babble(2.2, r, base=200, scale=1.0), 0.4)
# black cat slips away
ev(68.93, "kucing hitam kabur", S.whoosh(1.8, r, peak=0.32, f_lo=500, f_hi=2400), 0.55)
ev(72.03, "reputasi menempel (sigh bed)", S.breeze(3.0, r, level=0.7), 0.4)
# closing button
ev(85.17, "menyamar (button)", I.cymbal(vel=0.6, r=r), 0.65)
ev(85.45, "button glock", I.glock(I.m2f(82), vel=0.55, r=r), 0.75)

# ---------- ducking + levels (cues.md convention) ----------
spans = [(w["s"], w["e"]) for w in words]
ctrl = 100; nc = int(DUR * ctrl) + 2
duck = np.ones(nc)
for a, b in spans:
    duck[int(a * ctrl):int(b * ctrl) + 1] = D.dbg(-8.0)
# smooth duck edges (~90 ms)
k = np.ones(9) / 9; duck = np.convolve(np.pad(duck, 4, mode="edge"), k, mode="valid")[:nc]
env = np.interp(np.arange(N) / D.SR, np.arange(nc) / ctrl, duck)
music *= env
# level targets relative to voice integrated loudness
vI = D.integrated(voice)
def scale_to(buf, target_lufs):
    return buf * D.dbg(target_lufs - D.integrated(buf))
music = scale_to(music, vI - 17.0)          # ~10 LU under voice after duck ("music +3" standard)
sfx = scale_to(sfx, vI - 20.0)              # SFX stem -6 dB relative to music bed
mix = voice + music + sfx
# master to -15 LUFS with simple ceiling
mix *= D.dbg(-15.0 - D.integrated(mix))
tp = D.true_peak(mix)
if tp > -1.2: mix *= D.dbg(-1.2 - tp)
out = os.path.join(ROOT, "voice", "mix.wav")
D.write_wav(out, mix, bits=24)
print(f"voice {vI:.1f} LUFS | music {D.integrated(music):.1f} | sfx {D.integrated(sfx):.1f} | mix {D.integrated(mix):.1f} LUFS TP {D.true_peak(mix):.2f} dBTP -> {out}")
with open(os.path.join(HERE, "cues_oyen.md"), "w") as fh:
    fh.write("# Kucing Oren — cue sheet (template audio modules, verbatim)\n\n")
    fh.write(f"Voice gain-only, tempo utuh. Music march Bb 120bpm duck -8 dB (words.json), musik VO-17 LU (level mix v2 Ombak, tidak menabrak VO); SFX stem -6 dB relatif. Master {D.integrated(mix):.1f} LUFS, TP {D.true_peak(mix):.2f} dBTP.\n\n| t (s) | event |\n|---|---|\n")
    for t, name in EVENTS:
        if name: fh.write(f"| {t:.2f} | {name} |\n")
