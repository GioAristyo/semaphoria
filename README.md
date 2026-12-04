# Semaphoria — Semaphore Translator

Penerjemah **sandi semaphore pramuka** realtime dari kamera laptop. Gerakan lengan dideteksi dengan
**MediaPipe Pose**, diubah menjadi 13 fitur geometris, diklasifikasi **Logistic Regression**, lalu dirangkai
oleh decoder temporal menjadi huruf, kata, dan suara. Semua berjalan **offline di laptop CPU**.

Tugas besar mata kuliah **Proyek Sains Data**; demo di pameran **11 Desember 2026**.

---

## Fitur Demo

| Fitur | Keterangan |
|---|---|
| Mode per huruf / per kalimat | huruf besar + indikator tahan pose, atau teks kalimat dengan *Hapus huruf*, *Hapus semua*, *Bacakan* |
| Huruf ↔ angka | tombol *Huruf · Angka*, atau isyarat `NUMERALS` (**toggle**: sekali masuk mode angka, sekali lagi kembali; `J` juga kembali ke huruf). Di mode angka A–I = 1–9, K = 0 |
| Logo | Semaphoria: dua bendera menyilang berkibar dengan kilau lewat (`web/js/logo.js`) |
| Layar awal | lapangan perkemahan bergerak (awan, burung, api unggun, bendera tenda, kupu-kupu) dengan kelima karakter di rumput yang acak berlatih semaphore, tidur, duduk, berjalan, hormat, atau melompat (`web/js/crew.js`) |
| Kontrol | tombol, sakelar geser beranimasi, dan dropdown (`web/js/dropdown.js`) bergaya kayu dengan font pixel; tombol speaker untuk suara nyala/mati |
| Halaman Tentang | peta penjelajahan cara kerja (6 pos beranimasi), lencana angka hasil, api unggun malam dengan kartu anggota (nama dieja semaphore), tombol Putar kredit (`web/js/about.js`) yang memutar film kredit layar penuh sore→malam (Spasi jeda, panah ganti adegan, Esc tutup; `web/js/film.js`) |
| Tema | bumi perkemahan pixel halus (latar & tekstur kayu digambar di browser, `web/js/scene.js`), peraga 128×124 px, huruf hasil raksasa, konfeti saat berhasil |
| Panduan posisi | petunjuk teks (maju/mundur/geser, tangan keluar layar) dan siluet "berdiri di sini" pada kamera |
| Kunci 1 orang | opsi di bar bawah untuk pameran: mengikuti orang terbesar & paling tengah walau ada yang lewat (maks 3 orang dilihat; lebih berat, mati bawaan) |
| Garis pose (overlay) | skeleton lengan di atas video (lengan kanan merah, kiri kuning), bisa dimatikan |
| Suara (TTS) | Bahasa Indonesia offline (Piper), diucapkan pelan dengan jeda di setiap titik/koma: huruf saat terbaca, kata di mode kalimat, petunjuk & pujian di mode belajar |
| Mode belajar | peraga pixel besar memperagakan target, huruf raksasa (terbaca dari jauh), petunjuk per lengan ("Angkat tangan kiri lebih tinggi"), garis panduan dari bahu, bintang |
| Susun Kalimat (mode fun) | susun **SAINS DATA** dan 9 kalimat lain (atau kalimat sendiri) huruf demi huruf; tiap kata selesai dibacakan, kalimat penuh dibacakan utuh, lalu lanjut ke kalimat berikutnya |
| Laci *Atur* | di Belajar & Susun Kalimat, tombol (sebelumnya/berikutnya, pilih isyarat, lewati huruf, kalimat lain, kalimat sendiri) disimpan di laci yang meluncur dari kanan lewat tab **‹ Atur** |
| Pilihan peraga | Kak Sema (maskot) atau anggota tim — Naufal R, Naufal G, Kevin, Giofani — digambar pixel dari wujud mereka di video data, berseragam pramuka |
| Video contoh | di Belajar & Susun Kalimat ada tombol **Video contoh · Kamera**; video contoh memutar rekaman asli huruf yang sedang diminta **dari anggota tim yang dipilih sebagai peraga** (Kak Sema memakai rekaman Naufal G), diproses persis seperti kamera — demo berjalan tanpa orang di depan kamera |
| Kecepatan baca | *Cepat* (tahan 0,7 s) · *Normal* (0,9 s) · *Santai* (1,1 s) |
| Model pose | *Full* (lebih akurat, default) · *Lite* (lebih ringan) |
| Putar video rekaman | cadangan kalau kamera bermasalah |

---

## Mulai Cepat

Prasyarat: Python 3.14, Node.js ≥ 20, `ffmpeg`/`ffprobe`, Chrome atau Edge (butuh WebGL).

```bash
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
```

Unduh model pose MediaPipe dan model suara Piper Bahasa Indonesia (sekali saja):

```bash
mkdir -p models/mediapipe && for m in lite full; do curl -fsSL -o models/mediapipe/pose_landmarker_$m.task "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_$m/float16/latest/pose_landmarker_$m.task"; done
```

```bash
.venv/bin/python -m piper.download_voices --download-dir models/tts id_ID-news_tts-medium
```

Siapkan file web (MediaPipe JS, font, model, dan 4 × 28 video contoh 360p disiapkan lokal agar jalan tanpa internet; ±1 menit):

```bash
cd web && npm install && npm run setup
```

Jalankan (Ctrl+C untuk berhenti):

```bash
cd web && npm run serve
```

Buka **http://localhost:8000**, klik **Nyalakan kamera**, berdiri 2–3 langkah dari kamera sampai pinggang
terlihat. Untuk pameran tekan F11. Status kanan atas harus menunjukkan **"Siap · pose full · GPU · suara: Piper"**.

> Selalu pakai `npm run serve` (bukan server statis biasa): suara dibuat oleh `web/server.py`.
> Chrome di Linux tidak punya suara TTS bawaan, jadi tanpa server ini web akan diam.

---

## Cara Kerja

```
kamera → MediaPipe Pose (33 titik) → normalisasi badan → 13 fitur → Logistic Regression (29 kelas)
       → decoder temporal → huruf / angka / kata → suara Piper
```

**Data.** 112 video (4 orang × 28 kelas: A–Z, `SPACE`, `NUMERALS`) direkam dengan kamera HP, 1080p, tanpa
bendera. Video asli frame rate-nya tidak konstan (22,6–30 fps efektif), jadi semua di-re-encode ke 30 fps konstan
720p. Window "tahan pose" tiap video dianotasi di `data/annotations/holds.csv` (15.790 frame hold).
Referensi gerakan: chart *Semaphore flag signals* (Britannica 2013), dikodekan di `src/semaphore/semaphore_table.py`.

**Landmark.** MediaPipe Pose Landmarker (Python & JS versi 1.2.2, mode VIDEO). Pose terdeteksi di 100% frame.

**Normalisasi.** Titik pusat = tengah kedua bahu, satuan = panjang badan (tengah bahu → tengah pinggul), sehingga
fitur tidak bergantung pada jarak orang ke kamera. Panjang badan dipilih karena paling stabil
(koefisien variasi panjang lengan 0,067 vs 0,108 bila memakai lebar bahu).

**13 fitur (F-geo).**

| Fitur | Arti |
|---|---|
| `r_sw_sin/cos`, `l_sw_sin/cos` | arah lengan kanan & kiri, bahu → pergelangan |
| `r_ew_sin/cos`, `l_ew_sin/cos` | arah lengan bawah kanan & kiri, siku → pergelangan |
| `wrist_dist` | jarak antar-pergelangan (pembeda SPACE vs pose istirahat) |
| `r_wrist_x/y`, `l_wrist_x/y` | posisi kedua pergelangan relatif tengah bahu |

Sudut disimpan sebagai (sin, cos) agar 2° dan 358° tetap berdekatan.

**Kelas & data latih.** 28 isyarat + `NONE` (frame ≥ 1 detik di luar window hold: bersiap, istirahat, transisi).
Maks 60 frame hold + 20 frame `NONE` per video → 8.902 sampel.

**Evaluasi.** *Nested leave-one-subject-out*: tiap orang bergiliran jadi data uji; hyperparameter dituning hanya
dari 3 orang lainnya (`GridSearchCV`). Metrik utama macro-F1 29 kelas; angka yang dilaporkan (0,954) adalah rata-rata 4 fold luar
(`reports/modeling/compare_folds_full_geo_none.csv`). Split acak per frame tidak dipakai karena
frame satu video hampir identik.

**Keputusan model.**
- Baseline rule-based (cocokkan sudut ke tabel) sudah 97,8% pada frame hold, tapi tidak bisa mengenali `NONE`
  dan tidak bisa membedakan SPACE dari pose istirahat → macro-F1 hanya 0,897.
- Dari 5 model, **Logistic Regression** dipilih: macro-F1 setara terbaik (0,954 vs RF 0,958, selisih di bawah variasi
  antar orang), paling stabil (std 0,014), JSON hanya 9 KB dan berjalan di browser tanpa library.
- Augmentasi landmark (rotasi lengan, jitter, mirror dengan pemetaan huruf) diuji tapi **tidak menaikkan** skor
  leave-one-subject-out → model final dilatih tanpa augmentasi (diuji ulang setelah ada data orang baru).
- Pose **full** dipakai (classifier 0,954 vs 0,923 dengan landmark lite, karena lite noisy saat lengan menyilang).

**Decoder temporal.** Probabilitas diperhalus (EMA α 0,3); huruf ditulis bila stabil ≥ 900 ms dengan confidence
≥ 0,7, lalu dikunci sampai pose berubah (huruf ganda perlu turun ke istirahat dulu). Dituning pada sambungan video
asli dengan model yang tidak pernah melihat orang tersebut. Hold lebih pendek membuat lengan yang sedang bergerak
"melewati" huruf lain dan ikut tertulis.

**Web.** Fitur, classifier, dan decoder di-port 1:1 ke JavaScript; hasilnya diuji identik dengan Python
(`npm test`). Suara dibuat oleh Piper TTS (`id_ID-news_tts-medium`) di `web/server.py`, hanya untuk `127.0.0.1`:
teks dipecah per kalimat/klausa, diucapkan 18% lebih lambat dari default, dengan jeda 0,45 s setelah titik,
0,3 s setelah titik dua/titik koma, dan 0,18 s setelah koma. Piper dibatasi 2 thread dan server berjalan dengan
prioritas rendah (`nice 5`): kecepatan bicara sama, tetapi CPU yang dipakai turun dari ±8 inti menjadi ±2 inti
sehingga tidak merebut CPU dari deteksi pose (sebelumnya terasa lag setiap kali ada suara). Di browser, peraga hanya
digambar ulang saat terlihat dan berubah, teks di layar hanya ditulis ulang bila isinya berubah, dan suara nama huruf
dimuat bertahap. Video contoh berukuran 360p (ringan didekode, 17 MB untuk 112 video), dan pemrosesan frame dijamin hanya satu loop meski video
contoh berganti tiap huruf (sebelumnya loop menumpuk dan aplikasi makin berat selama/setelah demo). Peraga pixel berseragam pramuka digambar
prosedural di `web/js/characters.js` (bendera tidak pernah terpotong di 28 isyarat) dari ciri tiap anggota: kacamata (Naufal R), rambut ikal + kumis-jenggot dan
badan lebih lebar (Naufal G), kulit coklat + rambut jabrik (Kevin), poni penuh (Giofani). Wajah asli tim tidak dipakai di web (privasi): halaman Tentang dan film
kredit menampilkan karakter pixel. Video contoh (`web/demo/`, ikut di-commit) adalah rekaman asli yang kepalanya
ditutup kepala karakter oleh `scripts/make_demo_videos.py`.

---

## Hasil

| Eksperimen | Hasil |
|---|---|
| Deteksi pose (lite & full) | 100% dari 29.565 frame |
| Latensi pose, CPU, Python | lite 9,3 ms (±108 FPS) · full 16,1 ms (±62 FPS) |
| Baseline rule-based, frame hold | akurasi 0,978 (full) / 0,976 (lite), 111/112 video |
| Fitur: geo vs koordinat vs gabungan (LR) | macro-F1 0,954 vs 0,874 vs 0,903 |
| Augmentasi none / mirror / light / angle / full (LR) | 0,954 / 0,949 / 0,945 / 0,932 / 0,939 |
| Perbandingan model (macro-F1, 29 kelas) | RF 0,958 · SVM 0,957 · **LR 0,954** · kNN 0,945 · MLP 0,944 · baseline 0,897 |
| **Model final: Logistic Regression, pose full** | macro-F1 **0,954 ± 0,014** · akurasi isyarat 0,975 · akurasi video 0,982 · NONE presisi/recall 0,99/0,86 · F1 SPACE 0,84 |
| Kelas terlemah (F1) | L 0,82 · SPACE 0,83 · I 0,89 · Q 0,90 |
| Deployment | JSON 9 KB, 0,36 ms/sampel, paritas JSON↔sklearn 100% |
| Decoder (hold 900 ms) | kesalahan per huruf di kalimat 5,8% · 94,6% video → tepat 1 huruf benar |
| Uji web di laptop tim (Chrome, kamera) | pose full GPU, ±10 FPS, berjalan lancar |

Tabel hasil lengkap ada di `reports/` (CSV) dan gambar di `reports/figures/`; analisis data di `notebooks/01_eda.ipynb`.

## Status

| Tahap | Status |
|---|---|
| Data, metadata, landmark, EDA | ✅ |
| Baseline, pemodelan (nested LOSO), model final + ekspor JSON | ✅ |
| Decoder temporal | ✅ |
| Web demo lengkap + suara offline, diuji dengan kamera nyata | ✅ |
| Alat rekam data webcam + evaluasi orang baru | ✅ siap dipakai |
| Rekam test set dari orang di luar tim → angka generalisasi akhir | ⏳ tim |
| Peraga pixel, kartu anggota, laci pengaturan, video contoh, suara berjeda | ✅ |
| Laporan akhir & poster | ⏳ tim |

---

### Tampilan di HP

Di layar sempit (`web/css/mobile.css` + `web/js/mobile.js`): navigasi di bawah, pengaturan di tombol **Atur**,
huruf hasil menumpang di kamera, bisa ganti kamera depan/belakang, dan layar dijaga tetap menyala.
Jika lambat, pilih *Model pose: Lite* di **Atur**.

## Deploy ke GitHub Pages

`.github/workflows/pages.yml` membangun dan menerbitkan web setiap push ke `main`
(di repo: *Settings → Pages → Source: GitHub Actions*). Versi online tidak memakai `server.py`, jadi suara
memakai suara bawaan browser. Video contoh tetap ada. Demo pameran tetap memakai `npm run serve`.

## Pipeline Data & Training

Semua perintah dari root proyek. Video mentah di `data/raw/S1..S4/{subjek}_{label}.mp4`.

```bash
PYTHONPATH=src .venv/bin/python -m semaphore.preprocess_video --workers 3
```

```bash
PYTHONPATH=src .venv/bin/python -m semaphore.metadata
```

```bash
PYTHONPATH=src .venv/bin/python -m semaphore.extract_landmarks --model full --workers 4
```

```bash
PYTHONPATH=src .venv/bin/python -m semaphore.frames --model full
```

```bash
PYTHONPATH=src .venv/bin/python -m semaphore.baseline_rule --model full
```

```bash
PYTHONPATH=src .venv/bin/python -m semaphore.dataset --model full
```

```bash
PYTHONPATH=src .venv/bin/python -m semaphore.train --exp ablation
```

```bash
PYTHONPATH=src .venv/bin/python -m semaphore.train --exp compare --features geo --aug none
```

```bash
PYTHONPATH=src .venv/bin/python -m semaphore.train --exp final --pose-model full --model logreg --features geo --aug none
```

```bash
PYTHONPATH=src .venv/bin/python -m semaphore.decoder --tune
```

Urutannya: re-encode video → metadata → landmark → kualitas deteksi → baseline → dataset → ablation →
perbandingan model → model final (JSON ke `models/`) → tuning decoder (`models/decoder_full.json`).
Setelah model atau decoder berubah, jalankan `cd web && npm run setup` agar web memakai versi terbaru.
Tambahan: `semaphore.benchmark_pose` (latensi pose), `scripts/plot_modeling_summary.py` dan
`scripts/plot_overlay_examples.py` (gambar ringkasan & contoh error), `scripts/make_demo_videos.py` (video contoh berkepala karakter).

Notebook EDA (kernel **"Python (semaphore)"**; daftarkan sekali dengan
`.venv/bin/python -m ipykernel install --user --name semaphore --display-name "Python (semaphore)"`):

```bash
.venv/bin/jupyter nbconvert --to notebook --execute --inplace --ExecutePreprocessor.kernel_name=semaphore notebooks/01_eda.ipynb
```

## Merekam Data Baru & Menguji ke Orang Baru

Perekam menampilkan huruf + petunjuk + hitung mundur, lalu mencatat waktu "tahan" otomatis:

```bash
PYTHONPATH=src .venv/bin/python -m semaphore.record_prompted --name P5
```

```bash
PYTHONPATH=src .venv/bin/python -m semaphore.record_prompted --name P5 --sentence "SALAM PRAMUKA"
```

Tombol: spasi = jeda, `r` = ulangi huruf, `q` = selesai. Hasil di `data/recordings/` (tidak masuk git; pakai kode
orang seperti P5, bukan nama). Evaluasi semua rekaman → `reports/recordings/summary.csv`
(akurasi & macro-F1 per isyarat, kesalahan per huruf decoder):

```bash
PYTHONPATH=src .venv/bin/python -m semaphore.evaluate_recordings
```

## Pengembangan Web

**Uji paritas JS ↔ Python** (fitur, probabilitas, decoder harus identik):

```bash
PYTHONPATH=src .venv/bin/python scripts/export_web_fixtures.py
```

```bash
cd web && npm test
```

**Mode replay** (uji tanpa kamera/WebGL): landmark hasil Python diputar sinkron dengan video. Buat video uji dengan
`ffmpeg -f concat` dari beberapa video `data/interim/`, lalu:

```bash
PYTHONPATH=src .venv/bin/python scripts/export_replay_landmarks.py S2_H S2_A S2_L S2_O --out web/dev/halo_landmarks.json
```

dan buka `http://localhost:8000/?video=dev/halo.mp4&replay=dev/halo_landmarks.json`.
Untuk menguji video contoh di Belajar/Susun Kalimat, simpan landmark tiap video ke
`web/dev/demo/{peraga}/{huruf}.json` (mis. `naufalG/A.json` dari `S2_A`) lalu buka `http://localhost:8000/?replay=auto`.

---

## Struktur Folder

```
semaphore/
├── README.md                  # dokumentasi (file ini)
├── requirements.txt
├── data/
│   ├── raw/, interim/         # video asli & video 30 fps 720p (tidak di git)
│   ├── landmarks/, processed/ # cache landmark & sampel training (tidak di git)
│   ├── annotations/holds.csv  # anotasi window hold per video
│   └── metadata.csv           # metadata video (fps, durasi, window hold dalam detik & frame)
├── models/
│   ├── mediapipe/, tts/       # model pose & suara (unduh, tidak di git)
│   ├── classifier_{full,lite}_logreg_geo_none.json  # classifier final (+ .meta.json)
│   └── decoder_full.json      # konfigurasi decoder hasil tuning
├── src/semaphore/
│   ├── config.py              # path & konstanta
│   ├── semaphore_table.py     # tabel arah lengan per huruf, baseline rule-based, pemetaan mirror
│   ├── video_utils.py, preprocess_video.py, metadata.py   # re-encode video & metadata
│   ├── extract_landmarks.py, frames.py, benchmark_pose.py  # landmark, kualitas deteksi, latensi
│   ├── features.py            # normalisasi badan & 13 fitur geo
│   ├── baseline_rule.py       # evaluasi baseline
│   ├── dataset.py, augment.py, train.py, export.py         # data latih, augmentasi, nested LOSO, ekspor JSON
│   ├── decoder.py             # decoder temporal + tuning
│   └── record_prompted.py, evaluate_recordings.py          # rekam & evaluasi data baru
├── notebooks/01_eda.ipynb     # EDA (sudah dijalankan)
├── reports/                   # hasil eksperimen (.csv) & gambar
├── scripts/                   # fixture uji web, landmark replay, gambar ringkasan, video contoh
└── web/
    ├── index.html, css/, js/  # aplikasi (pose, fitur, classifier, decoder, overlay, peraga, karakter,
    │                          # suara, belajar, susun kalimat, credit roll, tim)
    ├── server.py              # server lokal + TTS Piper
    ├── tests/                 # uji paritas JS↔Python
    └── scripts/setup.mjs      # salin MediaPipe, font, model ke web/ (offline)
```

## Konvensi Penting

- **Koordinat tidak di-mirror.** Frame yang masuk ke MediaPipe tidak di-flip; yang di-mirror hanya tampilan.
- **Arah lengan** memakai 8 arah di koordinat gambar (E = kanan layar, N = atas). "Lengan kanan" = lengan kanan
  orang (landmark 12/14/16), tampil di sisi kiri gambar mentah.
- **Flip horizontal mengubah huruf** (A↔G, B↔F, …; L tidak punya pasangan) — pakai `MIRROR_MAP` untuk augmentasi.
- **Angka**: konvensi internasional (A–I = 1–9, K = 0) — *masih perlu dicek ke pembina pramuka*.
- **Split data per orang**, jangan acak per frame.
- File besar (video, landmark, model pose & suara, `web/vendor`) tidak masuk git; bagikan data lewat Google Drive.

## Tim

| Peran | Nama |
|---|---|
| Data & EDA | _isi_ |
| Modeling & Evaluasi | _isi_ |
| Web inference & logic | _isi_ |
| Desain, aset, suara, laporan & poster | _isi_ |
