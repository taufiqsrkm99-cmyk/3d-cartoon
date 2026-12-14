# Mix audio final — Hajatan Sarolangun (dibuat 2026-12-14)

File: `mix.wav` 48kHz stereo, 64,733 dtk (= 1942 frame / 30fps, persis
durasi komposisi). Terukur: **-14,99 LUFS, true peak -2,22 dBTP**.

- VO Bram asli `~/workspace/user/files/kibot_dedi.mp3` (64,13 dtk,
  -17,65 LUFS), tempo TIDAK diubah/dipercepat/dipangkas, gain +2,4 dB.
- Lagu asli referensi diekstrak dari video joget bubub
  (`media_library/video/5c/5cb0...mp4`, 28,8 dtk, -10,32 LUFS, ada vokal),
  di-loop crossfade 2 dtk. Keputusan bubub 2026-12-14: pakai lagu asli.
  ⚠️ Risiko Content ID/takedown/monetisasi hilang — lihat ../METADATA.md.
- Level musik dasar = VO-17 LUFS; ducking -8 dB saat VO bicara
  (envelope dari aktivitas VO, attack 60ms/release 350ms).
- Sentuhan cerita: musik anjlok -10 dB ekstra di 51,7–52,7 dtk
  ("kabel dicabut"), penutup (mulai 55,19 dtk) musik -3 dB, fade-in
  0,3 dtk, fade-out 1,4 dtk di ekor.
- Tanpa SFX tambahan (stab/scratch tidak dipakai; lagu asli sudah ramai).
- Assemble nanti: mux mix.wav -> AAC 192k faststart (concat copy chunk).
