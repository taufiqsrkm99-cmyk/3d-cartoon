# Victor Lustig — project-3d (preview stage)

Komposisi `VictorLustig` 1080x1920 30fps 2505 frame (83,5 dtk, VO Bram utuh dari
`voice/menara_eifel.mp3`, words.json dari SRT-nya, 190 kata).

Pipeline: cartoon-3d-short-indo **versi original Indo** (bean-head kartu outline
tinta di dunia 3D lukis three.js + Remotion), disalin dari proyek Kucing Oren.
Engine verbatim: Bridge/Captions/Thumbnail/build/paint/toon/ink/lensblur/grade/
shade/lights/cardshade. Yang ditulis baru: `story.ts` (13 adegan, kamera lensa
lebar dekat tokoh sentak-merayap, dissolve antar-set), `cast.ts` (Victor/Andre/
istri/pedagang/polisi berkostum zaman + prop di tangan), `world.ts` (jalan Paris
+ Menara Eiffel lattice, hotel mewah, rumah Andre, stasiun + kereta dinamis,
Amerika, jeruji Alcatraz), `words.json`, `audio/make_mix.py`.

Audio: `audio/mix.wav` — VO Bram + musik waltz Paris sintetis ducking mengikuti
words.json + SFX ringan, master -15,2 LUFS / TP -3,1 dBTP.

Preview: `../preview/` (stills 13 adegan + sheet + mp4 540x960).
Render final (setelah preview disetujui bubub): `render-workflow-matrix.yml`
paralel 5 chunk di GitHub Actions (0-599/600-1199/1200-1799/1800-2399/2400-2504,
batas chunk tidak di tengah dissolve), scale 1.3333 (1440x2560), assemble lokal
(concat copy + mux mix AAC 192k faststart), lalu zip Drive + ingatkan label AI.
