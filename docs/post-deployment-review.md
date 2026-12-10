# StudyBuddy Post-Deployment Project Review

## 1. Audit arsitektur

- `@studybuddy/shared` digunakan untuk model, enum, DTO, dan daftar mata pelajaran lintas web/API.
- Aturan domain utama sudah dipusatkan di `services/`; `routes.ts` masih bertanggung jawab atas query/mapping HTTP dan menjadi target pemisahan bertahap ke controller/mapper.
- Rute mutasi sesi dilindungi JWT. Perubahan dan penghapusan sesi memverifikasi kepemilikan; peserta chat dan sesi diperiksa di service.
- Join/leave menggunakan transaksi Prisma `Serializable`. Kode konflik Prisma `P2034` dan konflik unik `P2002` dipetakan ke HTTP yang jelas.
- CORS mendukung origin eksplisit, localhost, dan same-origin. Respons global menyembunyikan detail exception production.
- Data sensitif tidak dikembalikan oleh mapper user/session.

## 2. Tabel temuan bug

| ID | Judul & kategori | Steps to Reproduce | Expected / Actual | Severity | Status |
| --- | --- | --- | --- | --- | --- |
| BUG-01 | Race condition kapasitas sesi | `1` Buka sesi dengan satu kursi. `2` Kirim dua POST join secara bersamaan. | Expected: satu bergabung. Actual lama: kemungkinan dua transaksi lolos. Sekarang: serialized/unique conflict. | Critical | Solved |
| BUG-02 | Validasi capacity kurang dari 2 | Buat atau ubah sesi dengan `capacity=1`. | Expected: 400. Actual lama: minimal create terlewati UI tertentu. Sekarang: Zod menolak create/update. | High | Solved |
| BUG-03 | Validasi startTime masa lalu | Buat/ubah sesi dengan waktu yang sudah lewat. | Expected: 400. Actual lama: sesi dapat dibuat tanpa validasi di beberapa jalur. Sekarang: ditolak service dan route. | High | Solved |
| BUG-04 | IDOR edit/hapus sesi | Pengguna B memanggil PUT/DELETE sesi milik pengguna A. | Expected: 403/404. Actual lama: route mengandalkan pengecekan setelah perubahan. Sekarang: `assertSessionCreator` sebelum delete/update. | Critical | Solved |
| BUG-05 | SPA routing fallback 404 | Refresh `/sesi/:id`, `/jelajahi`, atau `/buat-sesi`. | Expected: Vercel mengembalikan `index.html`. Config rewrite sudah tersedia dan ditinjau. | High | Solved |
| BUG-06 | CORS origin production | Frontend domain berbeda memanggil API tanpa `WEB_ORIGIN`. | Expected: origin konfigurasi/same-origin diizinkan. CORS sekarang memiliki whitelist eksplisit dan same-origin check. | High | Solved |
| BUG-07 | Memory/polling obrolan | Buka detail sebagai anggota, navigasi keluar, tunggu interval polling. | Expected: interval/abort dibersihkan. Implementasi polling memakai cleanup interval/abort dan guard visibility/pending. | Medium | Solved |
| BUG-08 | Token JWT expired/malformed | Gunakan token kedaluwarsa, malformed, atau salah tanda. | Expected: 401 pesan kedaluwarsa/tidak valid. Middleware memverifikasi expiry/signature dan membedakan payload. | High | Solved |
| BUG-09 | Sanitasi input chat | Kirim markup executable/event handler di pesan. | Expected: pesan ditolak. Service menolak HTML executable dan membatasi panjang/whitespace. | High | Solved |
| BUG-10 | Responsivitas dan loading/error mobile | Buka dashboard/detail pada viewport sempit dengan network lambat. | Expected: nav mobile, padding aman, loading/empty/error jelas. UI sudah memiliki bottom nav, loading, alert, empty state, dan layout responsif. | Medium | Solved |

## 3. Otomatisasi GitHub Issues

Catatan: jalankan setelah menginstall GitHub CLI dan autentikasi `gh auth login`.

```powershell
$repo = "FredericEmmanuel/RPL"

gh label create bug --repo $repo --force
gh label create post-deployment --repo $repo --color FF7A59 --description "Post-deployment audit finding" --force

gh issue create --repo $repo --title "[BUG-01] Race condition kapasitas sesi" --label "bug,post-deployment" --body "Kategori: Partisipasi/Kapasitas. Kirim dua POST join bersamaan untuk kursi terakhir. Expected satu peserta; perbaikan memakai transaksi Serializable dan P2002/P2034. Severity: Critical."
gh issue create --repo $repo --title "[BUG-02] Validasi capacity kurang dari 2" --label "bug,post-deployment" --body "Kategori: Manajemen Sesi. Buat/ubah sesi dengan capacity=1. Expected 400. Perbaikan Zod min(2), max(100). Severity: High."
gh issue create --repo $repo --title "[BUG-03] Validasi startTime masa lalu" --label "bug,post-deployment" --body "Kategori: Manajemen Sesi. Buat/ubah sesi dengan startTime masa lalu. Expected 400. Perbaikan assertFutureStartTime. Severity: High."
gh issue create --repo $repo --title "[BUG-04] IDOR edit/delete sesi" --label "bug,post-deployment" --body "Kategori: Keamanan Sesi. Pengguna non-pembuat memanggil PUT/DELETE sesi. Expected 403. Perbaikan assertSessionCreator. Severity: Critical."
gh issue create --repo $repo --title "[BUG-05] SPA routing fallback 404" --label "bug,post-deployment" --body "Kategori: Deployment/SPA. Refresh route React langsung. Expected index.html. Rewrite Vercel sudah dikonfigurasi. Severity: High."
gh issue create --repo $repo --title "[BUG-06] CORS origin production" --label "bug,post-deployment" --body "Kategori: Deployment/CORS. Panggil API lintas origin production tanpa whitelist. Expected origin terkonfigurasi diizinkan. Severity: High."
gh issue create --repo $repo --title "[BUG-07] Memory leak polling chat" --label "bug,post-deployment" --body "Kategori: Chat/Polling. Navigasi keluar saat interval aktif. Expected interval dan request dibersihkan. Perbaikan visibility guard, pending guard, abort, cleanup. Severity: Medium."
gh issue create --repo $repo --title "[BUG-08] Penanganan token JWT expired" --label "bug,post-deployment" --body "Kategori: Autentikasi. Kirim token kedaluwarsa/malformed/wrong-signature. Expected 401 yang jelas. Severity: High."
gh issue create --repo $repo --title "[BUG-09] Sanitasi input chat" --label "bug,post-deployment" --body "Kategori: Chat. Kirim HTML executable atau event handler. Expected 400. Perbaikan validasi konten dan batas 2000 karakter. Severity: High."
gh issue create --repo $repo --title "[BUG-10] Responsivitas UI mobile" --label "bug,post-deployment" --body "Kategori: UX Mobile. Uji viewport kecil saat loading/error/empty. Expected tidak ada overflow dan state jelas. Perbaikan layout responsif. Severity: Medium."
```

## 4. Fitur kecil

- **Leave Session:** `DELETE /api/sessions/:Id/leave`, UI tombol untuk peserta biasa, creator tetap dilarang keluar.
- **Share Session:** tombol Bagikan menyalin judul, mata pelajaran, jadwal, lokasi, dan tautan; toast Bahasa Indonesia.
- **Filter jadwal:** filter Semua/Mendatang/Sedang Berjalan/Selesai pada dashboard.
- **Hide Full Sessions:** checkbox menyembunyikan sesi penuh pada Eksplorasi.
- **Shared types:** `ScheduleStatus`, `ScheduleFilter`, `LeaveSessionResponse`, dan `SessionShareInfo`.

## 5. Git dan penutupan issue

Setelah perubahan diverifikasi:

```powershell
git add apps packages docs vercel.json
git commit -m "fix: complete post-deployment audit and UX improvements" -m "Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"
git push origin main

gh pr create --repo FredericEmmanuel/RPL --base main --head main `
  --title "fix: post-deployment audit and small UX features" `
  --body "Fixes #1`nFixes #2`nFixes #3`nFixes #4`nFixes #5`nFixes #6`nFixes #7`nFixes #8`nFixes #9`nFixes #10"
```
