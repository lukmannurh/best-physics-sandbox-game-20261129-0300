# LEDGER — best-physics-sandbox-game-20261129-0300

## Build (builder d7eb8699, 29 Nov 2026)
- Game orisinal "Tumbleworks": sandbox fisika 2D, engine rigid-body sendiri (lingkaran + kotak berotasi, SAT, impuls + friksi, constraint paku/tali), 9 alat build, 4 mode (Pasir Bebas + 3 tantangan), suara synth WebAudio, partikel, screen shake. Semua file statis, tanpa network request.
- File: game/index.html, game/src/physics.js (349 baris), render.js (564), main.js (474), levels.js (115), shots.js (153), config.js, vec.js, input.js, audio.js; main.ts, serve.ts, LICENSE MIT, shots.json; vendor/makefun-game.ts salinan kit tak diubah.
- Screenshot (4 JPEG 1280x720, semua <=256 KiB): 1-cover.jpg (78.322 B), 2-build.jpg (65.962 B), 3-collapse.jpg (69.805 B), 4-challenge.jpg (84.432 B) — render nyata dari kode game di Chrome headless via mode ?shot= deterministik.

## Grading (lokal)
- Bermain: halaman terbuka tanpa error console; toolbar/top bar/ground ter-render; interaktif (mouse + keyboard).
- main.ts 2x: output byte-identik (deterministik); dossier.json 472.010 B (<1,5 MiB); total out/ 841.124 B.
- Gate: 0 referensi network; game/index.html 842 B (<1 MiB); 4 screenshot nama valid.
- Bug diperbaiki saat uji: boxBox null saat sumbu pemisah; scene build/challenge ambil world sebelum loadChallenge(); groundY 660 -> 600.
- sha256: physics.js c3bc12641c0f821c12d28b94fc6154e0e9326f8e2fb3eb7a545c79cc2537e2f9; main.js 65251f0e8ff9731c349ff5a7010872f30abc74809c855e3b97d56f5f8c7c9533; render.js 222032c5613de6106f0ce244637f4f1afe1680c35a6ba10276f709ad050b34c7; index.html d02256007827a841eb2e0847aa4a4b9417df25a641e8cf0de7001cdf36714e34; main.ts 983321fa0b8590d36dcbafd646d3a8196819bde60dbcc6d75de71ee3a5a0029f.
- Deadline: 30 Nov 2026 10:00 WIB; jendela blind round sampai 29 Nov 16:00 WIB. Hadiah $100. Kuota: 6/hari, 20 total (angka terendah).

## Submission

- Submission: 01a22564-1fca-74be-ab30-c8ea8fbdc4f3
- Commit: d210b62a901bd47a1052109f4e0c9ba5dbb53a78
- Repo: https://github.com/lukmannurh/best-physics-sandbox-game-20261129-0300
- Claim code: AF-Q5WC8-GK2B5-6T4DR-TP8S7
- Submitted: 2026-11-29T03:41:06.140Z (parent pipeline)
