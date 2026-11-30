# Ashwood Vale — build notes (survival-game-20261201)

Game survival top-down 2D orisinal untuk kompetisi make.fun
`best-survival-game-20261130-2200` ($100, 50 tempat, deadline 2 Des 2026
05:00 WIB). Dibangun dari kit starter kompetisi (bukan dari entry lain):
main.ts/serve.ts/LICENSE/vendor dari kit, game ditulis baru.

## Game
- **Ashwood Vale** — Rin the Forager di dunia seeded 2400x1800 (rumput,
  danau, pohon, batu, semak berry, fiber). Kamera mengikuti pemain.
- Siklus siang/malam: siang 90 detik, malam 60 detik; gelap membatasi
  pandangan di malam hari kecuali dekat cahaya; bintang, fireflies, awan.
- Kumpul (klik/E): pohon → wood, batu → stone, semak → berry, fiber tuft
  → fiber. Node punya HP dan habis, tumbuh lagi saat fajar.
- Craft (tombol 1–4 atau klik): Campfire (2 wood + 2 stone, ditempatkan
  dengan klik, mengusir serigala, memasak), Torch (1 wood + 1 fiber,
  cahaya portabel), Spear (2 wood + 1 stone, serangan lebih kuat),
  Cooked Berry (1 berry, hanya dekat campfire).
- Ancaman: serigala muncul di malam hari, mengejar dan menggigit (10 dmg);
  rusa jinak yang melarikan diri. Lapar berkurang terus; makan berry
  memulihkan lapar, HP regen lebih cepat dekat campfire saat kenyang.
  Menang: bertahan 5 hari penuh. Kalah: HP 0.
- Polish: partikel + floating text, screen shake saat terluka, chime
  pergantian siang/malam, mata serigala bersinar di gelap, suara synth
  WebAudio (tanpa file), title / pause / game over / win screen.
- Kontrol: WASD/panah gerak, klik/E kumpul, Space serang, Q makan,
  1–4 craft, P pause, R restart.
- Struktur (satu tugas per file): `game/src/config.js` (tuning + palet),
  `world.js` (terrain seeded, jam siang/malam, satu tick simulasi),
  `resources.js` (node kumpul), `creatures.js` (serigala + rusa),
  `player.js` (gerak, HP/lapar, makan), `craft.js` (resep + campfire),
  `input.js` (keyboard + mouse), `render.js` (dunia, cahaya, HUD, layar),
  `sounds.js` (synth), `shots.js` (scene screenshot deterministik),
  `main.js` (loop 60 Hz, state machine).

## File
- `main.ts` (Node 22, stdlib only, pola kit), `serve.ts`, `LICENSE` (MIT),
  `README.md` (tiga badge live make.fun dari template req.json),
  `shots.json`, `vendor/makefun-game.ts` (salinan kit, tidak diubah).
- `game/index.html` + `game/src/*.js` (12 file), `screenshots/` 4 JPEG.

## Screenshot (render asli kode game, headless Chrome)
- Diambil dengan Playwright headless shell
  `~/.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell`
  (tambah `--no-sandbox` karena jalan sebagai root),
  window 1280x720, serve lokal `python3 -m http.server 8131`, drive via
  CDP (WebSocket Node): tunggu `window.__shotReady`, lalu PNG → JPEG q82
  via PIL. Semua file sudah dibuka dan diperiksa visual satu per satu.
- `1-start.jpg` (94.249 B) — title ASHWOOD VALE, pemain terlihat di kanan
  panel, HUD lengkap, dunia siang.
- `2-play.jpg` (86.222 B) — siang: pemain menebang pohon (1/3 HP tersisa),
  "+1 Wood", Wood 2 di inventory, bar penuh, rusa di kejauhan.
- `3-night.jpg` (54.186 B) — malam: campfire menyala, pemain bawa torch,
  3 serigala dengan mata bersinar mendekat, bintang + fireflies.
- `4-build.jpg` (50.604 B) — senja: campfire, torch + spear + 2 cooked
  berry di inventory, serigala tertahan di tepi cahaya api.
- Semua 1280x720, di bawah cap 256 KiB.

## Uji
- Logika (Node, tanpa DOM, `/tmp/sim-survival.mjs`): autopilot bertahan
  5 hari penuh (750 detik, 45.000 langkah): HP 100, lapar 75, 198
  terkumpul, 8 serigala dibunuh, 1 campfire — lalu `won=true` setelah
  5 langkah tambahan (batas floating-point 750,0 detik). Bertahan 5 hari
  MUNGKIN. — LULUS.
- `node --check` semua 12 file JS game — OK. `grep` game/: tidak ada
  referensi `http(s):`, `fetch`, XHR, `eval` — tanpa network.
- Console browser saat keempat `?shot=` URL dan saat play-test live:
  0 error. Play-test live (CDP, kirim tombol): Space mulai game, WASD
  bergerak, E mengumpulkan (Wood 3, Berry 2), tombol 1 memberi toast
  "Campfire needs 2 wood + 2 stone", P pause/resume — semua jalan.
- `main.ts` dijalankan 2x (`MAKEFUN_OUTPUT_DIR=out` / `out2`):
  keduanya sukses, `diff -r` identik (deterministik). Isi output:
  `dossier.json` (di bawah cap 1,5 MB), `game/` (12 file sumber),
  `screenshots/` (4 file). `out/`/`out2/` sudah dihapus sesudah verifikasi.
- Perbaikan visual selama build: kamera title digeser supaya pemain
  terlihat di kanan panel; scene play berhenti di wood 2 supaya pohon
  masih berdiri saat difoto; wolf dipindah ke tepi cahaya api supaya
  siluet + matanya terlihat; autopilot shot dibatasi (caps) supaya
  inventory tidak terlihat seperti gudang.

## Status
**SIAP SUBMIT** — repo dan submit dilakukan parent (bukan tugas builder ini).
Regenerasi output: `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`.
Mainkan lokal: `node serve.ts` lalu buka http://localhost:8080.
