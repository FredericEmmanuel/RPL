# Implementasi Pengurangan Delay Chat StudyBuddy dengan Socket.IO

## 1. Latar Belakang

Sebelum perubahan, halaman detail sesi mengambil riwayat chat melalui REST dan memperbaruinya dengan polling HTTP setiap 10 detik. Pendekatan ini dapat menimbulkan delay hingga 10 detik sebelum pesan baru terlihat oleh peserta lain dan menambah request berulang ke API.

Perubahan ini mengganti mekanisme pembaruan chat tersebut menjadi komunikasi dua arah menggunakan Socket.IO/WebSocket sambil tetap mempertahankan endpoint REST sebagai kompatibilitas dan fallback.

## 2. Tujuan Perubahan

- Mengurangi delay pengiriman dan penerimaan pesan chat.
- Mempertahankan endpoint REST chat yang sudah ada.
- Membatasi komunikasi realtime hanya kepada participant sesi.
- Tetap menggunakan aturan validasi dan participant dari `createChatService`.
- Menangani koneksi, reconnect, error, join room, acknowledgment, dan non-member di frontend.
- Menjaga build tetap aman pada environment Node.js biasa.

## 3. Perubahan API

### 3.1 Server HTTP dan Socket.IO

File [index.ts](apps/api/src/index.ts) sekarang membuat Node.js HTTP server dari Express application dengan `createServer(app)`, kemudian memasang Socket.IO pada server tersebut. API tidak lagi hanya memulai Express dengan `app.listen`.

Setup realtime ditempatkan pada [chat-realtime.ts](apps/api/src/chat-realtime.ts).

### 3.2 Autentikasi Handshake

Socket.IO mengautentikasi handshake menggunakan JWT token pada `socket.handshake.auth.token`. Token diverifikasi melalui fungsi `verifyToken` yang sudah ada. Koneksi ditolak jika:

- token tidak dikirim;
- token tidak valid;
- token kedaluwarsa.

Pesan kedaluwarsa atau invalid tidak ditulis ke source code sebagai credential; secret tetap berasal dari environment application.

### 3.3 Room dan Validasi Participant

Setiap sesi menggunakan room `session:<sessionId>`. Sebelum `join-session` diizinkan, server mengecek `sessionParticipant` untuk pasangan session dan user.

Penerima `chat-message` dibatasi pada room sesi. Pengguna yang bukan participant tidak dapat join room dan tidak boleh menerima pesan sesi tersebut.

### 3.4 Event Realtime

Event yang digunakan:

- `join-session`: user join room sesi setelah participant tervalidasi;
- `chat-send`: menerima pesan dari user terautentikasi dan memvalidasi/menyimpannya melalui chat service;
- `chat-message`: mengirim pesan tersimpan ke participant dalam room sesi.

Setiap event yang memerlukan status memiliki acknowledgment sukses/gagal sehingga frontend dapat menampilkan hasil atau error.

### 3.5 Integrasi REST dan Chat Service

Konfigurasi chat yang sebelumnya berada di routes dipindahkan ke [chat-runtime.ts](apps/api/src/chat-runtime.ts) agar modul realtime dan REST menggunakan instance `createChatService` yang sama.

REST `POST /sessions/:Id/messages` tetap aktif dan setelah pesan berhasil dibuat, pesan tersebut dibroadcast ke room Socket.IO. Dengan demikian pesan yang dikirim melalui REST tetap dapat diterima oleh klien realtime.

Validasi isi pesan dan participant tetap berasal dari [chat.service.ts](apps/api/src/services/chat.service.ts); perubahan realtime tidak membuat aturan validasi baru.

### 3.6 CORS

Socket.IO menggunakan konfigurasi CORS berdasarkan `WEB_ORIGIN`, dengan dukungan origin development lokal untuk localhost dan 127.0.0.1 pada port yang digunakan aplikasi.

## 4. Perubahan Frontend

### 4.1 Dependency dan Origin API

Workspace web menambahkan `socket.io-client`. Helper [api.ts](apps/web/src/api.ts) menyediakan origin API untuk koneksi Socket.IO dari base URL API.

Jika `VITE_API_URL` menunjuk ke endpoint API yang mengandung `/api`, helper mengubahnya menjadi origin server untuk koneksi Socket.IO.

### 4.2 History Sekali dan Koneksi Persistent

[App.tsx](apps/web/src/App.tsx) memuat history chat sekali melalui REST saat halaman detail menjadi active member. Polling interval 10 detik dihapus.

Koneksi Socket.IO dibuat sebagai satu koneksi persistent selama halaman/detail chat aktif dan disimpan melalui ref. Tombol kirim tidak lagi membuat koneksi baru.

Setelah terkoneksi, frontend mengirim `join-session`. Listener `chat-message` menambahkan pesan ke state hanya jika id pesan belum ada, sehingga duplicate berdasarkan id tidak ditambahkan.

### 4.3 Pengiriman Pesan

Jika Socket.IO terhubung, pesan dikirim melalui socket yang sama dengan event `chat-send` dan acknowledgment:

- acknowledgment sukses mengakhiri proses kirim dan menambahkan pesan bila belum ada;
- acknowledgment gagal menampilkan error;
- timeout pengiriman ditangani sebagai error.

Jika socket tidak terhubung, frontend tetap mencoba REST sebagai fallback kompatibilitas.

### 4.4 Lifecycle dan Status

Socket didisconnect saat effect tidak berlaku atau user keluar dari halaman/chat. UI menampilkan status realtime connecting/connected/disconnected dan menangani error koneksi/reconnect serta non-member/chat error.

## 5. File yang Berkaitan

- `apps/api/src/index.ts`
- `apps/api/src/chat-realtime.ts`
- `apps/api/src/chat-runtime.ts`
- `apps/api/src/routes.ts`
- `apps/api/src/services/chat.service.ts`
- `apps/api/tests/chat-realtime.test.ts`
- `apps/api/package.json`
- `apps/web/src/App.tsx`
- `apps/web/src/api.ts`
- `apps/web/package.json`
- `package-lock.json`

## 6. Dampak pada Delay Chat

Sebelum perubahan:

1. Pengirim menyimpan pesan lewat REST.
2. Penerima menunggu siklus polling.
3. Penerima dapat baru melihat pesan setelah request polling berikutnya, dengan potensi delay mendekati 10 detik.

Sesudah perubahan:

1. Pesan dikirim melalui Socket.IO atau REST.
2. Server menyimpan pesan melalui chat service.
3. Pesan dikirim ke room sesi melalui event `chat-message`.
4. Penerima menambahkan pesan ke state segera setelah event diterima.

Dengan demikian pembaruan tidak lagi dijadwalkan setiap 10 detik dan delay didominasi latensi jaringan serta pemrosesan server.

## 7. Verifikasi yang Sudah Dilakukan

Verifikasi sebelumnya:

- `npm run build`: berhasil untuk shared package, API, dan web.
- `npm test`: 203 test berhasil dan 0 gagal.
- `git diff --check`: tidak ada masalah whitespace.
- Tidak ada TypeScript error pada hasil build.

Test realtime mencakup:

- handshake Socket.IO tanpa token ditolak;
- token invalid ditolak;
- non-member tidak dapat join room;
- chat-send valid mengembalikan acknowledgment sukses;
- pesan hanya diterima oleh member room session yang benar.

Test API realtime berada pada [chat-realtime.test.ts](apps/api/tests/chat-realtime.test.ts).

## 8. Batas Verifikasi dan Risiko

- Environment `.env` belum tersedia pada saat diagnosis sehingga migrate/seed database tidak dapat dijalankan. User perlu menyiapkan `.env` secara lokal dari template tanpa membagikan atau menulis secret ke dokumentasi/source.
- Docker database terdeteksi sehat pada pemeriksaan sebelumnya, tetapi runtime database end-to-end belum dapat dinyatakan berhasil karena `.env` belum ada.
- Test dua browser atau dua pengguna nyata belum dijalankan.
- Dukungan WebSocket pada deployment production belum diuji. Implementasi Node.js HTTP aman dari sisi build, tetapi serverless atau reverse proxy tertentu mungkin memerlukan konfigurasi khusus dan belum otomatis menjamin dukungan WebSocket.
- Deployment production tidak boleh dinyatakan mendukung WebSocket sebelum diuji pada platform target.

## 9. Cara Menjalankan dan Indikator Keberhasilan

Setelah environment `.env`, database, migrasi, dan seed disiapkan:

```bash
npm run dev
```

Kemudian:

1. Login menggunakan dua akun yang sama-sama participant sesi.
2. Buka detail sesi yang sama pada dua browser/tab pengguna.
3. Pastikan indikator realtime berstatus terhubung.
4. Kirim pesan dari satu pengguna.

Indikator sukses:

- pesan terlihat pada pengguna lain tanpa menunggu polling 10 detik;
- indikator realtime berwarna hijau;
- acknowledgment pengiriman sukses;
- pesan tidak diterima oleh pengguna session lain atau non-member.

Indikator gagal:

- indikator realtime kuning/merah;
- pesan error koneksi/chat muncul;
- pesan tidak sampai antar pengguna;
- pesan tampil lintas sesi yang tidak seharusnya.

REST tetap dapat diuji sebagai fallback lewat endpoint chat yang sudah ada. Jika database atau environment runtime belum siap, masalah tersebut harus dilaporkan sebagai blok runtime dan tidak disamakan dengan kegagalan implementasi Socket.IO.
