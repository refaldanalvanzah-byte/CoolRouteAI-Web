# CoolRoute AI — Web

Migrasi awal dari aplikasi Android Kotlin/Jetpack Compose ke aplikasi web React + Vite.

## Menjalankan di VS Code
1. Install **Node.js LTS**.
2. Ekstrak folder `CoolRouteAI-Web`.
3. Buka folder tersebut di VS Code (`File > Open Folder`).
4. Buka terminal VS Code (`Terminal > New Terminal`).
5. Jalankan:
   ```bash
   npm install
   npm run dev
   ```
6. Buka alamat lokal yang muncul di terminal (biasanya `http://localhost:5173`).

Untuk membuat versi produksi: `npm run build`.

## Fitur migrasi tahap awal
- Peta OpenStreetMap dengan Leaflet, fokus awal Kota Bekasi.
- Lokasi pengguna melalui Geolocation browser (perlu izin dan HTTPS saat online).
- Cari alamat dengan Nominatim.
- Minta hingga 3 alternatif rute dari OSRM (jumlah aktual bergantung pada server/jaringan jalan).
- Mengambil titik pohon / barisan pohon yang dipetakan OpenStreetMap melalui Overpass API.
- Menghitung indikasi kedekatan rute dengan pohon: rute disampling tiap ±35 m, lalu titik sampel dianggap dekat pohon jika berjarak maksimal 22 m.
- Mengurutkan alternatif dengan skor prototipe: 80% indikasi kedekatan pohon + 20% efisiensi jarak terhadap rute terpendek. Pengguna dapat memilih rute dan melihat garis alternatif pada peta.
- Tab Kota Panas, AI Agent (asisten UI tahap awal), dan Riwayat pencarian lokal.
- Pilihan tampilan 2D / 3D Canopy (3D saat ini berupa mode visual, bukan model kanopi 3D).

## Batasan penting
- Data suhu dan persentase teduh di daftar kota adalah data contoh/statik yang dipindahkan dari aplikasi Android, bukan pengukuran langsung.
- Skor kedekatan pohon adalah indikator awal dari objek pohon yang dipetakan OSM, BUKAN persentase tutupan kanopi, pengukuran bayangan, suhu permukaan, atau jaminan rute paling sejuk. Data pohon OSM dapat tidak lengkap dan titik pohon tidak selalu berarti pohon menaungi jalur.
- Skor kenyamanan adalah bobot heuristik prototipe, bukan model ilmiah atau AI. Jika Overpass gagal / tidak menemukan objek pohon, aplikasi tetap menampilkan alternatif dan jarak tetapi tidak membuat skor teduh palsu.
- AI Agent masih berupa UI prototipe dan belum terhubung ke model AI.
- Endpoint demo publik OSRM umumnya dikonfigurasi untuk profil kendaraan. Permintaan profil `foot` bisa ditolak. Untuk navigasi pejalan kaki yang andal, pasang backend routing berbasis Valhalla/GraphHopper/OSRM dengan profil berjalan kaki.
- Nominatim publik memiliki kebijakan penggunaan; jangan mengirim permintaan berlebihan. Overpass API publik juga memiliki batas kapasitas; untuk penggunaan ramai, siapkan instance / layanan data sendiri.
- Jangan menaruh API key rahasia di kode frontend. Jika kelak memakai ORS ber-key, panggil melalui backend/proxy.
- Browser tidak dapat membaca GPS tanpa izin pengguna; localhost dan HTTPS didukung browser modern.

## Struktur
```
CoolRouteAI-Web/
├── public/
├── src/
│   ├── App.jsx
│   ├── main.jsx
│   └── styles.css
├── index.html
├── package.json
└── vite.config.js
```
