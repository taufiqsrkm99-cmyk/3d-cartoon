# Panduan Render Ombak Bono di GitHub Actions

Render final dijalankan di mesin GitHub (gratis untuk repositori publik),
bukan di komputer wawa. Sekali setup, render berikutnya tinggal klik.

## Yang bubub lakukan (sekali saja)

1. **Buat akun GitHub** di https://github.com/signup (harus bubub sendiri;
   wawa tidak bisa mendaftarkan akun untuk bubub).
2. **Buat repositori PUBLIK baru**, nama misalnya `ombak-bono`.
   Publik adalah syarat menit render gratis tanpa batas. Kode proyek ini
   original, aman untuk publik — jangan pernah taruh password/kredensial
   apa pun di repo.
3. **Upload isi folder `project-3d`** ke repo itu (termasuk folder
   `.github`, `src`, `public`, `audio`, `package.json`,
   `package-lock.json`). Folder `node_modules` dan `out` tidak perlu.
   Cara termudah: GitHub Desktop, atau "uploading an existing file" di
   halaman repo kosong lalu seret file-file-nya.
4. **Jalankan render**: tab **Actions** → **Render Ombak Bono** →
   **Run workflow** → mode `full`, skala `1.3333` (2K final) →
   **Run workflow**.
5. Setelah centang hijau, unduh **hasil-render-ombak-bono** di bagian
   Artifacts. Isinya `ombak-bono.mp4` (87,4 detik). Artifact tersimpan
   7 hari.

Mode `stills` merender 7 gambar adegan saja untuk cek gaya dengan cepat.

Catatan: paket upload final disiapkan wawa setelah preview 3D disetujui,
supaya yang ter-upload adalah kode versi final.
