# Hajatan Sarolangun — project-3d (world v2, menunggu penilaian bubub)

Komposisi `HajatanSarolangun` 1080x1920 30fps, **13 adegan**, 1942 frame
= 64,73 dtk. `src/videos/hajatan/words.json` = timing SRT VO Bram asli
(kibot_dedi.mp3 64,13 dtk, tempo tidak diubah; ejaan kibot/Dedi/bubar/
razia/diundang, watermark TurboScribe dibuang). Adegan dikunci indeks
kata 0/13/22/31/42/56/70/75/91/97/108/119/130.
Mix final `audio/mix.wav` (VO + lagu asli referensi keputusan bubub,
ducking -8 dB, -14,99 LUFS) — lihat audio/README-MIX.md + risiko hak
cipta di ../METADATA.md.

World v2 (2026-12-14): foreground berisi (karpet motif, punggung tamu,
kursi, snack), tanah bertekstur, lampion/lampu hias menyala, swag +
pilar emas pelaminan, tamu bervariasi, rumah kampung/jemuran/motor/
pohon pisang, cahaya sore keemasan. Stills: `../preview-v2/` (sheet,
cover, strip gerak). Render ulang stills: `npm run stills`
(TMPDIR di disk bila /tmp penuh bundle Remotion lama).

**Render final DITAHAN** sampai bubub menilai stills v2. Setelah
disetujui: push branch `hajatan-sarolangun` repo
taufiqsrkm99-cmyk/3d-cartoon, pasang `render-workflow-hajatan.yml`
sebagai .github/workflows (konektor GitHub 403 untuk path itu -> perlu
browser), picu 5 chunk paralel scale 1.3333 (1440x2560; chunk
0-399/400-799/800-1199/1200-1599/1600-1941, batas di luar dissolve),
unduh artifact (perlu browser), assemble lokal concat copy + mux
mix.wav AAC 192k faststart, QA antar-frame + sambungan chunk, zip
2K+1080+cover unggah Drive. Patch postinstall
scripts/patch-remotion-scale.js sudah terpasang. Guard fx.ink.dispose
tidak relevan (proyek three.js polos, bukan R3F).
