# Ombak Bono — rebuild persis skill cartoon-3d-short-indo (ORIGINAL, versi Indo)

"Kenapa Ombak Sungai Ini Ikut Jadwal Bulan?" — 1080×1920, 30 fps, 2622 frame = 87,4 dtk
(mengikuti suara ElevenLabs asli `../voice/voice_elevenlabs_asli.mp3`, tempo tidak diubah).

## Kesetiaan template
Disalin **byte-for-byte** dari `~/workspace/custom-skills/cartoon-3d-short-indo/templates/`
(terverifikasi `cmp` bersih + `VERBATIM.sha256`):
`src/videos/ombak/{Bridge,Captions,Thumbnail}.tsx`, `{build,cardshade,grade,ink,lensblur,lights,paint,shade,toon}.ts`,
dan `audio/{dsp,instruments,sfx_gen,sfx,music,mix,timeline}.py`.
Look engine tidak diubah: outline tinta plum, cat painterly, two-tone light day/golden, ink pass,
lens DOF, bloom, NEUTRAL tone map, grade, caption Baloo 2 kata-per-kata, thumbnail.

Yang diisi untuk cerita (memang dirancang skill): `story.ts` (12 shot mengikuti words.json),
`world.ts` (dunia 3D Sungai Kampar: muara corong, desa panggung Teluk Meranti, dermaga, warung,
jemuran, tiang listrik, bakau/nipah/kelapa, dinding air Bono, perahu, dapur analogi corong,
peselancar, bulan purnama), `cast.ts` (nelayan, warga, ibu+anak, peselancar — bean-head toon.ts),
`words.json` (179 kata), `audio/cues_bono.py` (cue memakai modul audio template verbatim).

Catatan jujur:
- Tidak ada kit GLB Kenney di proyek ini; vegetasi/props dibangun prosedural dari primitif
  `build.ts` + tekstur `paint.ts` (bukan gambar datar).
- Shadow map 4096 sesuai template (dipulihkan di putaran peningkatan v2; stills lokal sanggup).
- Cover memakai `ThumbTitle` dari Thumbnail.tsx verbatim di atas frame peselancar 2180
  (komposisi `OmbakCover`, Sequence offset) karena `Freeze` pada `BridgeThumb` tidak
  menerapkan frame di Remotion lokal ini; `OmbakThumb` tetap terdaftar sesuai template.

## Audio
`python3 audio/cues_bono.py` → `../voice/mix-3d.wav` (48 kHz stereo, 87,4 dtk):
suara gain-only, march Bb 120 bpm duck −3 dB (words.json), musik −26,1 LUFS (~10 LU di bawah
suara −16,1), SFX −32,1 LUFS (−6 dB relatif), master −15,0 LUFS, TP −1,85 dBTP.
Cue sheet: `audio/cues_bono.md`.

## Render
Stills preview (skala 0,5): `remotion still src/index.ts OmbakBono out/stills/<nama>.png --frame=<f> --scale=0.5`
Final (GitHub Actions, setelah preview disetujui):
`remotion render src/index.ts OmbakBono out/video.mp4 --codec h264 --crf 16 --scale 1.3333 --concurrency=1`
lalu mux audio: `ffmpeg -y -nostdin -i out/video.mp4 -i ../voice/mix-3d.wav -map 0:v:0 -map 1:a:0 -c:v copy -c:a aac -b:a 192k out/final.mp4`
Cover final: `remotion still src/index.ts OmbakCover out/cover-3d.png --scale=1.3333`

## Putaran peningkatan v2 (2026-12-10, sebelum render final)
Perbaikan hanya di `world.ts`/`story.ts`/`cast.ts`; engine verbatim terverifikasi `cmp` bersih.
Dinding Bono melengkung berundak dengan crest lip melengkung ke hulu, ribbon busa crest+kaki
menyatu, percikan kaki gelombang, tekstur aliran lebih hidup; perahu lambung loft melengkung
(haluan naik, stripe, kabin berjendela, motor tempel, jaring, lentera); desa lebih rapat
(+9 rumah, vegetasi lebih rapat, 8 perahu tertambat, lampu dermaga, props); bank sungai
bergelombang alami + tree line + patch pasir; dapur ruangan utuh (dinding penuh, rak, panci,
jam, tirai, bangku, keranjang buah — bidang rumput bank tidak lagi menembus set dapur);
bulan dengan glitter path di air + lampu dermaga. Stills: `../out/stills-3d-v2/`,
cover `../cover-3d-v2.png`. Berhenti sebelum render final/upload GitHub untuk persetujuan user.
