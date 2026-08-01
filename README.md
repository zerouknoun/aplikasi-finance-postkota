# ☕ Kopi Takalar POS (Point of Sale)

Sistem Point of Sale (POS) modern berbasis Web (Serverless) yang dirancang khusus untuk kedai Kopi Takalar. Aplikasi ini dibangun dengan mengedepankan desain *UI/UX Premium* (Glassmorphism, warna brand hangat) dan fitur *Real-time*.

## 🚀 Teknologi yang Digunakan
- **Frontend Framework**: Vite + React.js
- **Styling**: Tailwind CSS & Vanilla CSS
- **Database & Authentication**: Firebase (Firestore & Firebase Auth)
- **Charts**: Recharts (untuk grafik analitik)
- **Routing**: React Router DOM
- **Icons**: Lucide React

## 📦 Arsitektur Serverless
Aplikasi ini 100% *Serverless*. Tidak memerlukan server Backend Node.js, PHP, atau database SQL lokal. Semua proses baca-tulis (*read/write*) dan sinkronisasi data (*real-time*) dihubungkan langsung dari aplikasi React (Frontend) ke layanan Google Firebase.

---

## 🌟 Fitur Utama

### 1. Sistem Multi-Role (Kasir & Admin)
Sistem menggunakan *Firebase Authentication* yang dikombinasikan dengan metadata role di koleksi `users`.
- **Role `CASHIER`**: Hanya dapat mengakses layar pemesanan dan menginput data *shift*.
- **Role `ADMIN`**: Dapat melihat *dashboard real-time*, menarik laporan, dan mengelola menu produk.

### 2. Manajemen Shift & Stok Gelas (Cup)
- Saat Kasir pertama kali login di hari/shift tersebut, mereka **diwajibkan mengisi modal awal stok gelas (cup)**.
- Setiap kali produk kopi terjual, sistem secara **otomatis menghitung dan mengurangi stok cup**.
- Saat Kasir menekan tombol "End Shift", aplikasi otomatis mengakumulasi penggunaan cup ke database untuk direkap oleh Admin.

### 3. POS & Fitur Keranjang (Kasir)
- Tampilan menu grid visual yang mudah digunakan saat kondisi kedai ramai.
- Keranjang (*Cart*) interaktif dengan sistem kalkulasi harga otomatis.
- **Fitur Pinjaman (Kasbon)**: Jika ada pelanggan yang mengutang, transaksi dapat disematkan nama peminjam dan akan otomatis masuk ke data Piutang / Kasbon, bukan lunas.

### 4. Real-time Admin Dashboard
- Menggunakan `onSnapshot` Firestore, Admin dapat melihat total penjualan (Rupiah) dan jumlah order bergerak / bertambah secara *live* di layarnya tanpa harus menekan *refresh* F5 (layaknya saham).
- Dilengkapi **Grafik Penjualan** (Visualisasi Bar Chart dari `Recharts`) dengan dukungan filter laporan (Mingguan, Bulanan, Kuartal, dan Tahunan).
- **Manajemen Menu**: Admin dapat menambah, menghapus, atau mengubah harga menu secara dinamis melalui antarmuka, yang akan langsung diterapkan ke layar seluruh Kasir secara instan.

---

## 💻 Panduan Instalasi & Pengembangan (Developer)

### 1. Kebutuhan Sistem
- Node.js (Versi 16 atau yang lebih baru)
- NPM atau Yarn
- Akun Google / Firebase Console

### 2. Konfigurasi Firebase
Aplikasi tidak dapat berjalan tanpa konfigurasi Cloud Firebase.
1. Buat project baru di [Firebase Console](https://console.firebase.google.com/).
2. Aktifkan **Authentication (Email/Password)**.
3. Aktifkan **Firestore Database** (Pilih "Start in Test Mode" saat pengembangan).
4. Dapatkan *Firebase SDK Config* (Web) dari menu *Project Settings*.
5. Buka `frontend/src/firebase.js` dan tempelkan kunci API Anda.

### 3. Menjalankan Aplikasi di Lokal
1. Buka terminal lalu masuk ke folder frontend:
   ```bash
   cd frontend
   ```
2. Install semua library / dependensi:
   ```bash
   npm install
   ```
3. Jalankan server pengembangan lokal (Vite):
   ```bash
   npm run dev
   ```
4. Buka URL yang muncul (biasanya `http://localhost:5173`) di browser.

### 4. Membuat Akun Master (Demo)
Aplikasi ini dilengkapi skrip *Auto-Setup* rahasia untuk mempermudah.
1. Saat berada di layar Login aplikasi (di browser), cari tulisan kecil di paling bawah berbunyi **"Generate Akun Master Otomatis (Demo)"**.
2. Klik tombol tersebut.
3. Anda bisa login menggunakan akun bawaan:
   - **Admin**: `admin@kopitakalar.com` (Pass: `admin123`)
   - **Kasir**: `kasir@kopitakalar.com` (Pass: `kasir123`)

---

## 🗂️ Struktur Folder Utama
- `frontend/src/pages/`
  - `Login.jsx` (Layar Masuk / Autentikasi)
  - `ShiftInit.jsx` (Modal Input Stok Cup Awal untuk Kasir)
  - `CashierDashboard.jsx` (Layar Transaksi Kopi / POS)
  - `AdminDashboard.jsx` (Layar Laporan Real-time, Charts, & Manajemen Menu)
- `frontend/src/firebase.js` (Berkas konektivitas sentral ke Database Firebase)
- `frontend/src/App.jsx` (Sistem React Router & Proteksi Halaman berdasarkan *Role*)

---
*Developed specifically for Kopi Takalar.* ☕🚀
