# DeMuvie IPTV API (repo sendiri)

API statis channel TV yang di-generate otomatis dari data publik
[iptv-org](https://iptv-org.github.io/api), lalu dipublish ke GitHub Pages.
Tidak ada server, tidak ada database: GitHub Actions fetch data upstream,
script `scripts/build.mjs` menggabungkan channels + streams + logos + feeds
(bahasa) + guides (EPG id), hasilnya file JSON + playlist M3U statis.

Update otomatis **setiap 6 jam** lewat GitHub Actions (`.github/workflows/update.yml`).
Kalau upstream iptv-org mati, API ini berhenti update tapi file terakhir
tetap terpublish di GitHub Pages.

Channel `xxx`/`is_nsfw`, channel `closed`, dan channel di blocklist upstream
otomatis dibuang.

## Endpoint (setelah publish)

Ganti `USERNAME` dengan username GitHub kamu, `iptv` dengan nama repo:

- Manifest: `https://USERNAME.github.io/iptv/api/v1/index.json`
- Semua channel: `.../api/v1/channels.json`
- Channel yang ada stream-nya: `.../api/v1/channels.playable.json`
- Detail channel: `.../api/v1/channels/{id}.json` (contoh `RCTI.id.json`)
- Per negara: `.../api/v1/by-country/ID.json`
- Per kategori: `.../api/v1/by-category/sports.json`
- Per bahasa: `.../api/v1/by-language/ind.json`
- Index pencarian ringan: `.../api/v1/search.json`
- Playlist: `https://USERNAME.github.io/iptv/playlists/best.m3u`

Catatan jujur: builder ini **tidak** mengecek stream satu-satu (health check),
jadi `playable` artinya "ada URL stream di upstream", bukan jaminan stream
sedang online. Stream publik bisa geo-block/CORS/mati sewaktu-waktu.
Hak siar isi stream milik broadcaster masing-masing.

## Panduan upload ke GitHub (step by step)

Repo sudah dibuat (public, nama `iptv`). Lanjut:

1. Extract ZIP ini di komputer. Isinya folder-file repo, **bukan** file ZIP-nya
   yang diupload.
2. Buka repo di GitHub → tombol **Add file** → **Upload files**.
3. Drag **semua isi** folder hasil extract (termasuk folder `.github`,
   `scripts`, `test`, dan file `README.md`, `package.json`, `.gitignore`)
   ke kotak upload. Kalau folder `.github` tidak kelihatan di Windows,
   aktifkan dulu **View → Show → Hidden items** di File Explorer.
   Alternatif kalau drag folder bermasalah: pakai GitHub Desktop / `git push`.
4. Scroll bawah → **Commit changes**.
5. Buka tab **Settings** repo → menu kiri **Pages** →
   bagian **Build and deployment → Source** pilih **GitHub Actions**.
6. Buka tab **Actions**. Kalau muncul tombol untuk mengaktifkan workflow,
   klik **I understand my workflows, go ahead and enable them**.
7. Klik workflow **Update IPTV API** → tombol **Run workflow** →
   **Run workflow** (hijau). Tunggu sampai centang hijau (±1-3 menit).
8. Buka `https://USERNAME.github.io/iptv/api/v1/index.json`.
   Kalau JSON manifest muncul, API sudah live.
9. Setelah itu tidak perlu diapa-apakan: workflow jalan sendiri tiap 6 jam.
   Cek tab **Actions** kalau mau lihat riwayat update/gagalnya.

## Tes lokal (opsional)

Butuh Node.js >= 20:

```bash
npm test     # unit test merge data
npm run build  # fetch upstream, hasil di folder dist/
```

## Lisensi data

Data channel/stream berasal dari proyek iptv-org (database & API).
Script builder di repo ini bebas dipakai untuk kebutuhan DeMuvie.
