# 12.12 Kalap Checkout — project-3d

Preview stills build (2026-12-11 malam), naskah final versi gabungan
176 kata disetujui user. Full-3D painted diorama + bean-head cards,
skill `cartoon-3d-short-indo` ORIGINAL versi Indo. Engine pieces copied
from the skill templates (toon/paint/ink/lensblur/grade/shade/Captions);
sets/scene/cast written for this story. No postinstall patch, no GitHub
upload, no final render yet.

VO Bram tiba 2026-12-11 21.43 WIB (74,84 dtk): retime selesai,
words.json dari SRT asli, mix audio final di public/mix.mp3.b64
(musik ducking ±25 dB di bawah VO). Paket render: MANIFEST-RENDER.md.

## Timing
Real VO timing: 74,84 dtk + tail = 75,8 dtk, 2274 frame @30fps.
SHOTS anchored to SRT sentence starts: 0 / 5,39 / 17,03 / 28,13 /
44,21 / 54,41 / 62,45 / 69,63 / 75,8. Audio asli tidak dipercepat.

## Shots (final script beats)
1. 0–6,6 Hook: satu charger di atas kasur vs keranjang penuh 12 barang
   masuk frame, Sinta kaget.
2. 6,6–18,4 Jam 23.59 siap: santai scroll di kamar, janji lihat-lihat,
   lalu aplikasi siap perang (cahaya HP menguat).
3. 18,4–31,6 Dunia aplikasi: HP raksasa, hitung mundur berdetak,
   stok tersisa 2, harga coret Rp500rb→Rp199rb, bubble grup chat
   "CEPAT!! / VOUCHER MAU HANGUS! / CHECKOUT SEKARANG".
4. 31,6–48,6 Keranjang: bar gratis ongkir kurang sedikit, papan
   BELI 2 GRATIS 1, charger jatuh pertama lalu 11 barang lain makin cepat.
5. 48,6–60,3 "Tunggu." — freeze sejenak, Sinta mikir di tepi kasur.
6. 60,3–69,1 Analogi bakso: gerobak BAKSO + papan MAU TUTUP!, antrean
   ibu-ibu merayap maju, Sinta ikut antre di belakang.
7. 69,1–77,7 Pagi: 12 paket menumpuk, jam 07.05, Sinta garuk kepala.
8. 77,7–84,5 Penutup: cahaya HP padam perlahan.

## Anti-clipping design
- Sinta duduk tepi kasur: bidang kartu z=-0,40, muka kasur z=-0,55.
- Antrean bakso: jalur x/z terpisah, kepala antrean z=-0,55 vs muka
  gerobak z=-1,22; penjual di samping gerobak; Sinta masuk dari belakang
  tanpa melintasi kartu lain.
- Barang keranjang jatuh vertikal murni ke titik di dalam bibir
  keranjang (CART_SPOTS), dua lapis bertumpu; papan promo di atas
  belakang, tidak dilintasi barang jatuh.
- Paket pagi di kanan, Sinta di kiri dengan celah.
- Bubble chat/voucher/koin melayang di belakang bidang Sinta.
- QA frames awal/tengah/akhir adegan bergerak di `../out/qa/`.
