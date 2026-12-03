# StudyBuddy Architecture

Dokumen ini mencatat kondisi monorepo saat ini dan struktur target yang memisahkan
tanggung jawab API, web, dan kontrak bersama. Struktur target menjadi panduan saat
memecah modul; ia tidak menyiratkan bahwa setiap file target sudah ada.

## 1. Audit kondisi saat ini

Repositori sudah merupakan npm workspaces dengan `apps/api`, `apps/web`, dan
`packages/shared`. Prisma schema, migrations, seed, service bisnis API, serta tes
service sudah berada di lokasi yang tepat.

Masih ada dua area yang perlu dirapikan agar implementasi sesuai target:

| Area | Kondisi sekarang | Batas tanggung jawab target |
| --- | --- | --- |
| API | `apps/api/src/routes.ts` sekaligus mendaftarkan rute, memvalidasi sebagian input, menjalankan query Prisma, memetakan respons, dan menangani error. | `routes/` hanya menghubungkan URL ke middleware/controller; `controllers/` menangani HTTP; `services/` memiliki aturan bisnis dan akses data. |
| API auth | `apps/api/src/auth.ts` memuat middleware JWT dan pemetaan user. | Pisahkan autentikasi ke `middlewares/` dan mapper/serializer ke `mappers/` atau fungsi controller yang teruji. |
| Web | `apps/web/src/App.tsx` berisi routing, layout, halaman, dan komponen UI; `api.ts` serta `auth.tsx` berada langsung di `src/`. | Pisahkan `pages/`, `components/`, `services/`, dan `context/`; `App.tsx` hanya mengatur routing. |
| Shared | `models/`, `enums/`, dan `dto/` sudah tersedia; `SUBJECTS` saat ini diekspor langsung dari `src/index.ts`. | Pindahkan konstanta ke `constants/` dan ekspor melalui barrel `index.ts`. |

Pemisahan ini dapat dilakukan bertahap dengan mempertahankan URL API, bentuk respons,
aturan bisnis, dan antarmuka pengguna yang ada. Jangan memindahkan Prisma model ke
paket shared.

## 2. Struktur direktori target

```text
studybuddy/
├── .github/
│   └── workflows/                    # Pipeline CI/CD
├── .env.example                      # Template environment; tanpa kredensial nyata
├── .gitignore                        # Mengabaikan hasil build, log, dan file lokal
├── docker-compose.yml                # PostgreSQL untuk pengembangan lokal
├── package.json                      # npm workspaces dan skrip root
├── package-lock.json                 # Lockfile tunggal untuk semua workspace
├── tsconfig.json                     # Opsi TypeScript bersama
├── README.md                         # Ringkasan proyek, setup, dan perintah umum
├── docs/
│   └── architecture.md               # Audit, struktur target, lifecycle, rationale
├── api/
│   └── index.js                      # Entrypoint serverless Vercel
├── apps/
│   ├── api/
│   │   ├── package.json              # Dependensi dan skrip workspace API
│   │   ├── tsconfig.json             # Konfigurasi build TypeScript API
│   │   ├── prisma/
│   │   │   ├── schema.prisma         # Model dan relasi database Prisma
│   │   │   ├── migrations/           # Migrasi database yang terversi
│   │   │   └── seed.ts               # Data awal untuk pengembangan/demo
│   │   ├── src/
│   │   │   ├── config/
│   │   │   │   ├── env.ts            # Validasi dan akses environment
│   │   │   │   └── database.ts       # Inisialisasi Prisma Client
│   │   │   ├── routes/
│   │   │   │   ├── index.ts          # Menggabungkan router API
│   │   │   │   ├── auth.routes.ts    # Rute registrasi dan login
│   │   │   │   ├── user.routes.ts    # Rute profil pengguna
│   │   │   │   ├── session.routes.ts # Rute sesi, peserta, dan detail
│   │   │   │   └── chat.routes.ts    # Rute obrolan sesi
│   │   │   ├── middlewares/
│   │   │   │   ├── auth.middleware.ts # Verifikasi JWT dan identitas request
│   │   │   │   ├── validate.ts       # Validasi input/rute yang reusable
│   │   │   │   ├── rate-limit.ts     # Pembatasan request autentikasi
│   │   │   │   └── error-handler.ts  # Pemetaan error ke respons HTTP
│   │   │   ├── controllers/
│   │   │   │   ├── auth.controller.ts # HTTP handler auth
│   │   │   │   ├── user.controller.ts # HTTP handler profil
│   │   │   │   ├── session.controller.ts # HTTP handler sesi/peserta
│   │   │   │   └── chat.controller.ts # HTTP handler pesan
│   │   │   ├── services/
│   │   │   │   ├── auth.service.ts   # Aturan registrasi, login, dan kredensial
│   │   │   │   ├── session.service.ts # Aturan pembuatan/perubahan sesi
│   │   │   │   ├── explore.service.ts # Pencarian dan filter sesi
│   │   │   │   ├── participant.service.ts # Aturan bergabung/keluar sesi
│   │   │   │   ├── chat.service.ts   # Aturan akses dan pengiriman pesan
│   │   │   │   └── errors.ts         # Error bisnis yang dikenali API
│   │   │   ├── mappers/
│   │   │   │   ├── user.mapper.ts    # Pemetaan record Prisma ke User DTO
│   │   │   │   └── session.mapper.ts # Pemetaan record Prisma ke DTO sesi
│   │   │   ├── app.ts                # Middleware global, health check, router
│   │   │   ├── index.ts              # Bootstrap server Node.js
│   │   │   └── logger.ts             # Logging diagnostik tanpa data sensitif
│   │   └── tests/
│   │       ├── auth.service.test.ts  # Unit test aturan autentikasi
│   │       ├── session.service.test.ts # Unit test aturan sesi
│   │       ├── explore.service.test.ts # Unit test pencarian sesi
│   │       ├── participant.service.test.ts # Unit test keanggotaan
│   │       ├── chat.service.test.ts  # Unit test aturan obrolan
│   │       └── ci-failure-demo.ts    # Fixture untuk demonstrasi failed-gate CI
│   └── web/
│       ├── package.json              # Dependensi dan skrip workspace web
│       ├── index.html                # Dokumen HTML entry Vite
│       ├── vite.config.ts            # Konfigurasi Vite
│       ├── postcss.config.js         # Integrasi PostCSS/Tailwind
│       ├── tsconfig.json             # Konfigurasi TypeScript web
│       └── src/
│           ├── assets/               # Gambar, ikon, dan font lokal
│           ├── components/
│           │   ├── layout/           # Navigasi, shell, dan layout aplikasi
│           │   ├── sessions/         # Kartu sesi, badge kapasitas
│           │   ├── chat/             # Bubble dan elemen obrolan
│           │   └── ui/               # Field, alert, loading, empty state
│           ├── pages/
│           │   ├── AuthPage.tsx      # Login dan registrasi
│           │   ├── DashboardPage.tsx # Jadwal/sesi milik pengguna
│           │   ├── ExplorePage.tsx   # Jelajah dan pencarian sesi
│           │   ├── CreateSessionPage.tsx # Form pembuatan sesi
│           │   └── SessionDetailPage.tsx # Detail, peserta, dan chat sesi
│           ├── services/
│           │   ├── api-client.ts     # Fetch, token, dan penanganan respons API
│           │   ├── auth.service.ts   # Pemanggilan endpoint autentikasi
│           │   └── session.service.ts # Pemanggilan endpoint sesi/chat
│           ├── context/
│           │   └── AuthContext.tsx   # State autentikasi lintas halaman
│           ├── App.tsx               # Deklarasi route dan route guard
│           ├── main.tsx              # Mount React, router, dan provider
│           └── index.css             # Tailwind dan style global
└── packages/
    └── shared/
        ├── package.json              # Workspace @studybuddy/shared
        ├── tsconfig.json             # Build deklarasi dan JavaScript shared
        └── src/
            ├── models/               # Tipe entitas/domain yang aman dibagikan
            ├── enums/                # Enum/status lintas aplikasi
            ├── dto/                  # Kontrak request dan response API
            ├── constants/            # Konstanta bersama seperti daftar subjek
            └── index.ts              # Public API/barrel package
```

File seperti `HowToRun.md`, `checklist_mvp.md`, `vercel.json`, dan workflow khusus
tetap berada di root/lokasi deployment yang sesuai. File `.env.local`, `node_modules/`,
`dist/`, dan file hasil build bukan bagian dari struktur source yang terversi.

## 3. Code architecture dan request-response lifecycle

### Backend

1. `app.ts` memasang parsing JSON, CORS, health check, penanganan error global, dan
   router API.
2. `routes/` mendefinisikan method/path dan urutan middleware. Endpoint registrasi
   dan login melewati rate limiter, tetapi tidak memerlukan JWT.
3. Rute yang memerlukan sesi pengguna menjalankan `auth.middleware.ts`. Middleware
   memverifikasi bearer token, mengambil `userId`, lalu meneruskan request; token yang
   tidak valid menghasilkan respons 401.
4. Middleware validasi memeriksa bentuk input menggunakan schema (Zod), lalu
   controller menerima request yang sudah lolos validasi.
5. Controller menerjemahkan input HTTP menjadi parameter service dan menerjemahkan
   hasil service menjadi status/kode respons. Controller tidak memuat aturan domain.
6. Service menjalankan aturan bisnis (izin, kapasitas, waktu sesi, duplikasi peserta,
   keanggotaan chat) dan menggunakan Prisma Client untuk query/transaksi database.
7. Mapper mengubah record Prisma—termasuk `Date` dan relasi—menjadi tipe DTO dari
   `@studybuddy/shared`. Field internal seperti `passwordHash` tidak pernah menjadi
   bagian respons publik.
8. Controller mengirim DTO sebagai JSON. Error bisnis dipetakan ke status HTTP yang
   sesuai; error tak terduga diteruskan ke error middleware dan dicatat tanpa token,
   password, atau isi pesan.

Implementasi sekarang sudah memiliki service bisnis dan pemetaan entitas, tetapi
sebagian handler/query/mapping masih berada di `src/routes.ts`; pemisahan controller,
middleware validasi bersama, dan mapper khusus adalah target refaktor, bukan klaim
kondisi yang telah selesai.

### Frontend

1. `main.tsx` memasang React, router, dan provider autentikasi.
2. `App.tsx` memilih `pages/` sesuai URL dan status autentikasi.
3. Halaman menyusun `components/` yang reusable. Komponen UI tidak mengelola detail
   transport HTTP.
4. Halaman atau context memanggil fungsi di `services/` untuk autentikasi, sesi,
   profil, atau chat.
5. Service menggunakan kontrak request/response `@studybuddy/shared`, menyertakan
   token bila diperlukan, dan mengembalikan data terbungkus yang sudah diperiksa.
6. Context menyimpan state global (misalnya pengguna aktif); data hasil request
   mengalir kembali ke halaman dan komponen untuk dirender.

Saat ini alur tersebut berjalan, tetapi `App.tsx` masih menampung route, halaman,
serta komponen UI; `api.ts` dan `auth.tsx` juga belum dipindahkan ke folder target.

## 4. Architectural rationale

### Monorepo `apps/` + `packages/shared`

npm workspaces mengelola aplikasi web/API dan shared package dalam satu lockfile dan
siklus build. DTO, model publik, enum, dan konstanta yang benar-benar lintas aplikasi
memiliki satu sumber kebenaran. Perubahan kontrak dapat di-compile pada kedua aplikasi
sekaligus, sehingga mengurangi duplikasi dan mendeteksi type-mismatch lebih dini.
Shared package hanya memuat kontrak transport/domain publik, bukan Prisma Client,
credential, atau implementasi database.

### Controller terpisah dari service

Controller bergantung pada Express untuk membaca `req`, memilih status HTTP, dan
mengirim `res`. Service menerima input domain serta dependensi data yang eksplisit,
sehingga aturan bisnis dapat diuji dengan unit test/mocks tanpa membuat objek Express.
Pemisahan ini juga memudahkan mengganti transport tanpa menulis ulang aturan bisnis.

### `pages/`, `components/`, dan `services/` terpisah

Page merepresentasikan layar dan orkestrasi alur UI; komponen menangani bagian
presentasi reusable; service mengisolasi endpoint, token, serialisasi, serta error
transport. Dengan batas ini perubahan endpoint tidak menyebar ke markup dan komponen
presentasi dapat digunakan ulang tanpa bergantung pada API.

### Prisma hanya di backend

`schema.prisma`, migration, dan Prisma Client berada dalam workspace API. Browser
tidak boleh mengakses database atau menerima model Prisma mentah. API memilih field
yang boleh diekspos dan mengonversinya menjadi DTO bersama; ini menjaga kredensial
database dan field internal tetap di server serta memungkinkan skema database berubah
tanpa memaksa UI bergantung pada implementasi penyimpanan.
