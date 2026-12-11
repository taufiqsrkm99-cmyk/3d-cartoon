#!/usr/bin/env python3
"""Synthesize music bed + SFX for 12.12 short; ducking/mix done in ffmpeg."""
import numpy as np, wave, pathlib

SR = 48000
DUR = 75.8
N = int(SR * DUR)
rng = np.random.default_rng(1212)
t = np.arange(N) / SR

def env(n, a=0.01, d=0.1):
    e = np.ones(n)
    na, nd = int(a * SR), int(d * SR)
    if na: e[:na] = np.linspace(0, 1, na)
    if nd: e[-nd:] *= np.linspace(1, 0, nd)
    return e

def add(buf, sig, at):
    i = int(at * SR); j = min(N, i + len(sig))
    if j > i: buf[i:j] += sig[:j - i]

# ---- music: warm pad Am-F-C-G, soft plucks, gentle pulse; lifts at morning
music = np.zeros((N, 2))
chords = [(220.0, 261.63, 329.63), (174.61, 220.0, 261.63),
          (130.81, 196.0, 261.63), (196.0, 246.94, 293.66)]
bar = 2.4  # seconds per chord
for k in range(int(DUR / bar) + 1):
    at = k * bar
    bright = 1.25 if at > 62.45 else 1.0
    fade = min(1.0, max(0.0, (DUR - at) / 3.0)) if at > DUR - 3 else 1.0
    for f in chords[k % 4]:
        n = int(bar * 1.15 * SR)
        tt = np.arange(n) / SR
        pad = (np.sin(2*np.pi*f*tt) + 0.4*np.sin(2*np.pi*f*2*tt) + 0.15*np.sin(2*np.pi*f*3*tt))
        pad *= env(n, 0.5, 0.7) * 0.055 * bright * fade
        add(music[:, 0], pad, at); add(music[:, 1], pad * 0.92, at + 0.012)
    # pluck arpeggio on chord tones (octave up), sparse eighth notes
    for step in range(8):
        if rng.random() < 0.35: continue
        f = chords[k % 4][step % 3] * 2
        n = int(0.5 * SR); tt = np.arange(n) / SR
        pl = np.sin(2*np.pi*f*tt) * np.exp(-tt * 7) * 0.05 * bright * fade
        pan = 0.3 + 0.4 * (step % 2)
        add(music[:, 0], pl * (1 - pan), at + step * bar / 8)
        add(music[:, 1], pl * pan, at + step * bar / 8)
    # soft pulse on beats 1 & 3
    for beat in (0, bar / 2):
        n = int(0.16 * SR); tt = np.arange(n) / SR
        th = np.sin(2*np.pi*72*tt) * np.exp(-tt * 22) * 0.10 * fade
        add(music[:, 0], th, at + beat); add(music[:, 1], th, at + beat)

# ---- SFX
sfx = np.zeros((N, 2))
def tone(f, dur, vol, at, slide=0.0, pan=0.5):
    n = int(dur * SR); tt = np.arange(n) / SR
    fr = f * (1 + slide * tt / dur)
    sig = np.sin(2*np.pi*np.cumsum(fr)/SR) * env(n, 0.005, dur*0.6) * vol
    add(sfx[:, 0], sig * (1-pan), at); add(sfx[:, 1], sig * pan, at)
def noise(dur, vol, at, lp=0.2, pan=0.5):
    n = int(dur * SR); x = rng.standard_normal(n)
    y = np.convolve(x, np.ones(int(lp*SR/10)+1)/(int(lp*SR/10)+1), mode='same')
    sig = y / (np.max(np.abs(y)) + 1e-9) * env(n, dur*0.3, dur*0.5) * vol
    add(sfx[:, 0], sig * (1-pan), at); add(sfx[:, 1], sig * pan, at)

noise(1.1, 0.10, 2.0, lp=0.05, pan=0.35)          # cart rolls in
tone(880, 0.18, 0.06, 3.15)                       # cart stop ding
for i in range(11):                                # countdown ticks shot 3
    tone(1250, 0.05, 0.035, 17.1 + i * 1.0)
tone(1568, 0.35, 0.07, 26.45); tone(2093, 0.4, 0.06, 26.62)  # voucher ding
dropAt = [0.9, 3.9, 5.0, 6.1, 7.2, 8.3, 9.3, 10.2, 11.1, 11.9, 12.7, 13.5]
for i, d in enumerate(dropAt):                     # items land in cart
    tone(300 + i * 45, 0.14, 0.09, 28.13 + d + 0.48, slide=-0.4, pan=0.35 + 0.03*i)
tone(196, 0.7, 0.10, 44.21, slide=-0.15)           # "Tunggu." freeze sting
noise(7.6, 0.035, 54.45, lp=0.03)                  # market murmur bed
for i in range(5):                                 # morning birds
    tone(2400 + 300*i, 0.16, 0.03, 62.7 + i * 1.3, slide=0.25, pan=0.3+0.1*i)
tone(1318, 0.6, 0.05, 72.3); tone(1760, 0.8, 0.045, 72.55)  # closing chime

for name, buf in [("music.wav", music), ("sfx.wav", sfx)]:
    peak = np.max(np.abs(buf)); print(name, "peak", round(float(peak), 3))
    pcm = (np.clip(buf, -1, 1) * 32767).astype(np.int16)
    with wave.open(str(pathlib.Path(__file__).parent / name), "wb") as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes(pcm.tobytes())
print("done")
