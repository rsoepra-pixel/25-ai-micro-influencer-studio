# Operasi: uang, akses, dan pemasangan

Dokumen ini menjelaskan bagian sistem yang mengatur **siapa boleh memakai apa,
siapa membayarnya, dan bagaimana kode sampai ke produksi**. Bukan panduan
memakai aplikasi — ini untuk operator platform dan siapa pun yang nanti
mengubah bagian ini. Panduan memakainya, menu per menu, ada di
[`PANDUAN-APLIKASI.md`](PANDUAN-APLIKASI.md).

Ditulis karena aturannya sekarang tersebar di belasan trigger dan fungsi SQL.
Masing-masing punya komentar panjang di tempatnya, tapi tidak ada satu pun
tempat yang menjawab "sebenarnya sistem ini bekerja bagaimana".

---

## 1. Apa yang dijual

Dua hal yang sengaja **tidak** digabung:

| | Akses platform | Saldo |
|---|---|---|
| Bentuk | paket langganan | kredit USD |
| Harga | rupiah murni, **tanpa margin** | kurs jual, **margin di sini** |
| Habis? | masa berlaku | terpakai |

**Paket** (tabel `subscription_plans`, migrasi `0039`):

| code | label | harga | masa | kursi | kredit bawaan |
|---|---|---|---|---|---|
| `lifetime` | Lifetime — 1 user | Rp 7.500.000 | 240 bulan | 1 | $0 |
| `team3` | Lifetime — 3 user | Rp 15.000.000 | 240 bulan | 3 | $0 |

"Lifetime" di sini berarti **20 tahun**, dan itu ditulis sebagai 240 bulan —
bukan tanggal tanpa akhir — supaya tetap ada angka yang bisa dihitung.

`credit_grant_usd = 0` pada keduanya, dan itu disengaja: paket menjual **akses**,
bukan saldo. Kalau paket ikut memberi kredit, margin 30% pada saldo akan
tercampur ke harga akses yang seharusnya tanpa margin, dan tidak ada lagi yang
bisa memberi tahu berapa sebenarnya untung tiap penjualan.

**Saldo** dijual dengan rumus di `app/index.ts` → `pricing()`:

```
harga per $1 = forex_idr_per_usd / (1 - margin_pct/100)
```

Ini **gross margin**, bukan markup. Margin 30% berarti 30 dari tiap 100 yang
masuk — bukan 30% di atas modal (yang cuma menghasilkan margin 23%). Dua-duanya
lazim disebut "30%", jadi rumusnya ditulis sekali di sana dan tidak disalin
ke tempat lain.

Nilai kurs dan margin yang sedang berlaku ada di **Settings → Lanjutan →
Harga jual kredit**, bukan di kode. Kalau kurs kosong, penawaran harga
**ditolak** — lebih baik tidak menjual daripada menjual dengan angka karangan.

---

## 2. Siapa membayar tagihan provider

Sejak migrasi `0042`, seluruh platform memakai **API terpusat**: kunci fal,
Hugging Face, DashScope, dan penulis AI semuanya milik operator. Pelanggan
membayar lewat saldo, bukan lewat kunci sendiri.

Konsekuensinya harus dijaga, karena satu kebocoran di sini ditanggung operator:

- `app_secrets` punya trigger `app_secrets_central_api` yang **menolak**
  pelanggan menyimpan `fal_key`, `hf_token`, `dashscope_key`, `text_api_key`.
- Mode `mock` juga ditolak untuk pelanggan — mode itu tidak menagih apa pun,
  jadi ia milik operator saja.
- Kunci platform diisi di **Settings → Konfigurasi Platform**, dan nilainya
  **tidak pernah** dikirim balik ke browser. Halaman itu bisa *mengganti* kunci,
  tidak bisa *membacanya*.

Model gratis (Hugging Face) tetap gratis dan tetap terbuka, termasuk untuk
pelanggan yang saldonya habis.

---

## 3. Gerbang: yang benar-benar menegakkan aturan

Semua aturan uang hidup di **database**, bukan di TypeScript. Alasannya bukan
selera: ada tiga jalur yang bisa mengirim job (browser, cron, MCP), dan
ketiganya bertemu di satu `insert` ke `production_jobs`. Aturan yang ditaruh di
satu jalur berarti dua jalur lain lolos.

| Trigger | Tabel | Menolak |
|---|---|---|
| `production_jobs_subscription_gate` | `production_jobs` | job berbayar tanpa langganan aktif, tanpa pelaku (di workspace berbagi), atau melebihi jatah |
| `production_jobs_throttle_repeat_failure` | `production_jobs` | job berbayar ke model yang baru saja menolak permintaan kita berturut-turut (migrasi `0050`) |
| `production_jobs_spend_cap` | `production_jobs` | job berbayar yang membuat pemakaian bulan ini melewati batas belanja yang dipasang owner (migrasi `0053`) |
| `budget_settings_guard_spend_cap` | `budget_settings` | perubahan batas belanja oleh yang bukan owner |
| policy `pm_update` | `provider_models` | perubahan harga katalog oleh yang bukan operator (migrasi `0052`) |
| `app_secrets_central_api` | `app_secrets` | kunci provider milik pelanggan, dan mode mock |
| `workspace_members_alloc_budget` | `workspace_members` | jatah yang totalnya melebihi saldo |
| `workspace_members_guard_quota` | `workspace_members` | perubahan jatah yang tidak lewat `set_member_quota()` |

### Rem job gagal berulang (migrasi `0050`)

Kalau model yang sama menolak permintaan kita **3 kali berturut-turut dalam 60
menit** karena bentuk permintaannya (`job_failure_kind = 'input'`), job berbayar
berikutnya ke model itu ditolak sebelum uangnya keluar. Model gratis tidak
pernah direm, dan kegagalan jenis `policy` atau `config` tidak dihitung —
mengganti foto memang bisa menolong, jadi memblokirnya menghukum orang yang
sedang memperbaiki.

Angkanya diukur, bukan ditebak: disimulasikan ke seluruh 156 job pertama, 3/60
menyelamatkan $4,03 tanpa satu pun job yang sebenarnya berhasil ikut terblokir.
Pilihan yang lebih galak (1 kegagalan) menghemat lebih banyak tapi membunuh 3
job yang baik. Tabel lengkapnya ada di komentar migrasinya.

**Mematikannya**, kalau suatu hari ia lebih mengganggu daripada menolong:

```sql
update public.service_config set value = '0' where key = 'repeat_fail_streak';
```

Berlaku seketika, tanpa deploy. Menyetel ulang ambang atau jendelanya lewat dua
kunci yang sama (`repeat_fail_streak`, `repeat_fail_window_mins`). Ujinya ada di
`supabase/tests/0050_repeat_failure_gate.sql`, aman dijalankan di produksi.

### Harga katalog hanya milik operator (migrasi `0052`)

Sampai 24 Sep 2026, policy `pm_update` di `provider_models` adalah `using (true)`:
setiap pelanggan yang login bisa mengubah harga model untuk **seluruh
platform**, dan tab Katalog Model menampilkan kolom harganya di layar mereka.
Harga itu yang ditagih (biaya job = harga × durasi), dan model berharga 0
melewati gerbang langganan dan saldo. Sekarang hanya `is_platform_admin()` yang
boleh mengubahnya, dan tab Katalog Model hanya muncul untuk operator.

### Batas belanja bulanan milik pelanggan (migrasi `0053`)

`budget_settings.spend_cap_usd`, diisi owner di Settings → Akun. **Kosong =
tanpa batas**, dan itu nilai awal semua workspace — platform tidak memilihkan
angka untuk siapa pun.

Kenapa bukan Budget Guard lama (`monthly_cap_usd`): kolom itu hanya ditegakkan
di jalur `byo_key` dan hanya di TypeScript. Di mode kredit tidak ada yang
menegakkannya, dan setiap workspace sudah membawa nilai 200 sejak dibuat —
menegakkannya berarti membatasi semua pelanggan $200 tanpa ada yang memilih.

- "Bulan" mengikuti **WIB**. Job yang masih berjalan dihitung dengan
  estimasinya.
- Penulis AI **ikut dihitung** ke pemakaian bulan ini, tapi **tidak
  dihentikan** oleh batas ini — gerbangnya tetap `text_precheck()`.
- Dua job yang dikirim di detik yang sama bisa sama-sama lolos; selisihnya
  paling banyak satu job. Ini rem, bukan akuntansi.

Penulis AI tidak lewat `production_jobs`, jadi ia punya pasangannya sendiri di
`generate/index.ts` → `chat()`: `text_precheck()` sebelum provider dihubungi,
`charge_text()` sesudah berhasil.

**Kenapa `text_precheck` di depan, bukan di belakang:** begitu permintaan
terkirim ke provider, uangnya sudah keluar. Menolak sesudahnya menghukum
orangnya dua kali — dia tidak dapat naskahnya, dan saldonya tetap terpakai.

---

## 4. Workspace yang dipakai bertiga

Paket `team3` menjual 3 kursi dalam satu workspace. Tujuannya persepsi harga:
bertiga patungan terasa jauh lebih murah daripada bertiga membeli sendiri-sendiri.
Urusan uang antara owner dan anggotanya terjadi **di luar sistem** — sistem
hanya mengurus porsi saldonya.

**Kursi dan undangan** (migrasi `0040`):
- Owner menerbitkan link undangan; jumlahnya dibatasi sisa kursi.
- Link berlaku **24 jam**, **sekali pakai**, dan tokennya disimpan hanya sebagai
  sha256 — alasan yang sama dengan password. Link yang hilang tidak bisa
  ditampilkan ulang, hanya bisa diterbitkan yang baru.
- Anggota masuk dengan email & password sendiri, atau dengan Google. Token
  undangan dititipkan di alamat kembali dari Google, jadi syaratnya
  `https://25-ai-microinfluencer.netlify.app/**` ada di **Redirect URLs**
  Supabase. Kalau tidak, Supabase diam-diam kembali ke Site URL, query-nya
  terbuang, dan orangnya mendarat di workspace kosong miliknya sendiri, bukan
  di workspace yang mengundangnya.
- Owner boleh mencabut kursi dan menerbitkan ulang. Karya anggota yang dicabut
  **tidak** ikut terhapus dan `created_by`-nya tidak dikosongkan: siapa yang
  membuat sesuatu tetap benar meskipun orangnya sudah pergi.

**Jatah adalah porsi yang DIPESAN, bukan plafon** (migrasi `0044`) — ini
perbedaan yang penting:

```
jatah owner = saldo yang pernah masuk − yang sudah dibagikan ke anggota
```

Memberi A $30 dan B $30 dari $100 otomatis membuat jatah owner $40, bukan tetap
$100. Tanpa ini, owner bisa menghabiskan porsi yang sudah dijanjikan, dan anggota
melihat batang jatah yang masih menunjukkan "terpakai $0 dari $30" sambil
ditolak dengan pesan "saldo tidak cukup". Yang salah bukan pesannya — yang salah
janjinya.

Penyebutnya **kredit yang pernah masuk**, bukan saldo berjalan. Kalau
penyebutnya saldo, porsi tiap orang menyusut setiap kali rekannya bekerja, dan
"kamu dapat $30" berubah artinya tiap jam.

**Anggota yang jatahnya habis** tetap bisa memakai model gratis (HF), dengan
bendera di atas layar. Cocok untuk latihan.

**Anggota belum boleh:** menghapus karya orang lain (belum ditegakkan — lihat
§8), menambah atau mencabut kursi (sudah ditegakkan).

---

## 5. Jejak: siapa melakukan apa

Setiap hal yang bernilai uang meninggalkan nama pelakunya.

| Tabel / kolom | Mencatat |
|---|---|
| `quota_changes` | perubahan jatah: siapa, kepada siapa, dari berapa ke berapa, kapan, alasan |
| `credits_ledger.actor_user_id` | siapa memberi atau memakai saldo |
| `created_by` di `production_jobs`, `influencers`, `content_items`, `assets`, `publish_jobs` | siapa membuat karya itu |
| `text_usage` | tiap panggilan penulis AI: pelaku, keperluan, model, token, biaya |
| `payment_events` | tiap notifikasi Doku, termasuk yang tanda tangannya ditolak |

`quota_changes` menyimpan bentuk persen **dan** nilai efektifnya saat itu.
"30%" tanpa konteks tidak berarti apa-apa setahun kemudian — 30% dari saldo
yang mana? Nilai efektif di detik perubahan itulah yang membuat riwayatnya
bisa dibaca tanpa menebak.

Baris lama `created_by`-nya NULL, dan itu jujur: baris-baris itu memang dibuat
saat sistem belum mencatat pelakunya. Mengisinya mundur dengan owner akan
terlihat seperti fakta padahal tebakan.

---

## 6. Penulis AI

Aksi `write` (hook, naskah, caption, storyboard, rencana konten, persona) tidak
pernah menyentuh `production_jobs`, jadi selama ini ia lolos dari semua gerbang.
Saat tiap pelanggan memakai kunci sendiri itu tidak masalah. Sejak API
dipusatkan, ia dibayar operator — tanpa plafon, tanpa jejak, tanpa laporan.

Migrasi `0046` memasang pengukurannya **dengan harga 0**:

- Hari ini tidak ada yang berubah bagi siapa pun. Penulis AI tetap gratis.
- Tapi setiap panggilan tercatat: siapa, keperluan apa, model apa, berapa token.

**Sejak 13 Sep 2026 harganya sudah dinyalakan**, sebesar biaya provider apa
adanya:

| | per 1.000 token |
|---|---|
| masuk | $0,0004 |
| keluar | $0,0012 |

Itu tarif `qwen-plus` di endpoint internasional ($0,40 / $1,20 per 1 juta
token). Praktisnya: satu naskah rata-rata (919 token masuk, 987 keluar)
memotong **$0,00155** — sekitar **Rp 40** dari saldo pelanggan, dengan modal
**Rp 28**.

### Kenapa TIDAK ditambah margin lagi di sini

Ini jebakan hitungan yang mudah sekali terlewat. Margin 30% **sudah** diambil
saat saldo dijual: pelanggan membayar Rp 25.714 untuk $1 yang modalnya
Rp 18.000. Jadi menagih biaya provider apa adanya sudah menghasilkan margin
30% penuh.

Kalau harga token di tabel ini dinaikkan 30% "supaya untung 30%", yang terjadi
adalah margin ~46% — untung dua kali dari satu margin yang sama. Aturannya:
**tabel ini diisi biaya, bukan harga jual. Margin tinggal di kurs.**

### Yang terukur bukan aksi `write`, tapi `chat()`

Pengukurannya duduk di dalam `chat()` — satu-satunya tempat provider teks
benar-benar dihubungi — bukan di tiap cabang aksi. Konsekuensinya: **setiap
cabang baru yang memakai `chat()` ikut tercatat tanpa penulisnya perlu ingat
menambahkan apa pun.**

Ini bukan teori. Aksi `suggest_prompts` (migrasi `0047`, pencari prompt video
per industri) dibangun setelahnya oleh orang lain, memanggil `chat()` seperti
biasa, dan baris pertama yang pernah masuk ke `text_usage` justru miliknya —
lengkap dengan pelaku dan jumlah token, tanpa satu baris kode pengukuran pun di
fitur itu.

Yang perlu dijaga cuma satu: **jangan memanggil provider teks langsung.** Lewat
`chat()` saja. Cabang yang menghubungi provider sendiri akan bekerja dengan
baik, tidak menimbulkan error apa pun, dan diam-diam tidak terhitung — jenis
kebocoran yang tidak akan ada yang menemukan.

**Melihat volumenya:** Settings → Tim & Kursi, kolom **Penulis AI** (per orang,
jumlah panggilan + biaya).

**Mengubah harganya:** Settings → Lanjutan → **Harga penulis AI**, dua kolom
USD per 1.000 token. Masuk dan keluar dipisah karena semua provider teks
menagih begitu — token keluar biasanya 3× lebih mahal. Isi ulang kalau tarif
provider berubah, atau kalau kamu berpindah model (mis. dari `qwen-plus` ke
`qwen3.5-plus`, yang token keluarnya dua kali lipat).

Selama angkanya di atas 0:

- biayanya masuk ke ledger dan mengurangi jatah anggota yang menulis;
- `text_precheck` menolak kalau jatahnya habis atau langganan tidak aktif;
- workspace operator dikecualikan — harganya adalah biayanya sendiri.

Mengosongkan kedua kolom mengembalikannya jadi gratis, tanpa efek samping lain:
pencatatan ke `text_usage` tetap jalan.

---

## 7. Memasang kode ke produksi

### Frontend
Netlify membangun `src/` otomatis setiap merge ke `main`.
Commit yang hanya menyentuh `supabase/` atau berkas `.md` sengaja dilewati
(lihat `ignore` di `netlify.toml`). Kalau sebuah merge frontend tercatat
"Canceled build due to no content change" di daftar deploy Netlify, itu bug —
bukan tanda aman — dan perbaiki pemeriksaannya; untuk sementara, deploy dari
dashboard Netlify → Deploys → Trigger deploy.

### Edge function
GitHub Actions (`.github/workflows/deploy-functions.yml`) memasang fungsi yang
berubah, otomatis, setiap merge ke `main`. Tidak ada lagi perintah manual.

- Butuh secret repo **`SUPABASE_ACCESS_TOKEN`**.
  Token dibuat di https://supabase.com/dashboard/account/tokens dengan
  **Resource access: Project** (project ini saja) dan **Permissions: semua None
  kecuali Application services → Edge Functions: Write**.
- Bisa juga dijalankan manual: tab **Actions → Deploy edge functions → Run
  workflow**, pilih `all` atau satu nama fungsi.
- Perubahan `supabase/config.toml` memasang ulang **semua** fungsi, karena file
  itu memegang setelan semuanya.

### ⚠️ `supabase/config.toml` adalah pagar, bukan kerapian

Kesebelas fungsi di sini dipasang dengan **`verify_jwt = false`**, dan itu
disengaja: gerbang JWT bawaan Supabase menolak permintaan **sebelum** kode
fungsi dijalankan, padahal separuh pemanggil di sistem ini memang tidak punya
JWT dan tidak boleh punya —

| fungsi | pemanggil tanpa JWT |
|---|---|
| `generate` | cron poller & server MCP (`x-internal-key`) |
| `pay` | webhook Doku (tanda tangan HMAC) |
| `mcp`, `oauth` | justru merekalah yang menerbitkan token |
| `app` | signup terjadi sebelum ada akun |
| `r`, `links` | dibuka orang lewat browser tanpa login |

Autentikasinya tetap ada, hanya dikerjakan **di dalam** fungsinya. Mematikan
gerbang bawaan adalah syarat supaya pemeriksaan itu sempat berjalan.

Tanpa `config.toml`, `supabase functions deploy` memakai default CLI
(`verify_jwt = true`) dan diam-diam menyalakan gerbang itu di fungsi yang sedang
hidup. Untuk `generate` akibatnya: job berbayar tetap terkirim ke fal, tapi
tidak ada lagi yang memanggil `poll` — hasilnya tidak pernah masuk dan uangnya
tetap keluar. Tidak berbunyi di mana pun sampai ada yang bertanya kenapa
videonya tidak jadi-jadi.

Alur CI sengaja **tidak** memakai `--no-verify-jwt`: nilainya dibaca dari
`config.toml` saja, supaya tidak ada tempat kedua yang cepat atau lambat
berbeda dari yang pertama.

### Migrasi database
**Tidak** ikut otomatis, dan itu disengaja. Migrasi mengubah data yang tidak
bisa dikembalikan dengan memasang ulang versi sebelumnya; ia pantas dijalankan
sadar-sadar, bukan sebagai efek samping sebuah merge. File di
`supabase/migrations/` adalah salinan resmi dari yang sudah diterapkan.
Sejak 16 Nov 2026 migrasi dijalankan lewat **Actions → Apply migration (manual) → Run workflow** dengan nama berkasnya (secret `SUPABASE_DB_TOKEN`, token berizin Database + Migrations, kedaluwarsa 90 hari — buat ulang kalau run gagal 401). Tetap satu berkas per jalan, tetap disengaja.

### Kunci internal
`generate` menerima `x-internal-key` hanya untuk aksi tertentu:

```
internal_cron_key : poll
internal_mcp_key  : poll, submit
```

`submit_sheet`, `submit_multishot`, dan `clone_voice` sengaja **tidak** ada di
daftar itu — ketiganya hanya lewat JWT user. `internal_billing_key` dipisah
sendiri karena ia bisa menambah saldo; kunci yang bisa mencetak uang tidak ikut
menumpang di jalur yang ramai.

### Login Google

Setelannya ada di dua tempat di luar repo, dan keduanya harus cocok:

| Tempat | Setelan |
|---|---|
| Google Cloud → Google Auth Platform → Clients | Client **"AI Micro Influencer Studio"** (Web application), di project Google Cloud yang juga dipakai aplikasi lain milik pemilik. Authorized JavaScript origin `https://25-ai-microinfluencer.netlify.app`; redirect URI `https://kheibvzbvnmhdeokokrw.supabase.co/auth/v1/callback`. Audience: *In production*. |
| Supabase → Authentication → Sign In / Providers → Google | Client ID dan Client Secret **dari client yang sama** di atas. |
| Supabase → Authentication → URL Configuration | Site URL `https://25-ai-microinfluencer.netlify.app`; Redirect URLs memuat `https://25-ai-microinfluencer.netlify.app/**` (syarat undangan lewat Google, lihat §4). |

Jangan mengubah client lain di project Google Cloud itu — client-nya milik
aplikasi lain, dan login di sana ikut rusak.

**Gejala yang sudah pernah terjadi:** login Google kembali dengan
`Unable to exchange external code` (Okt 2026). Artinya Google sudah setuju,
tapi Supabase gagal menukar kodenya — Client Secret di Supabase tidak
berpasangan dengan Client ID-nya (secret dari client lain, terpotong, atau
ikut spasi). Perbaikannya: tambah secret baru di client yang benar, tempel
ulang Client ID dan secret di Supabase. Pengguna sekarang hanya melihat
"Masuk dengan Google gagal…"; teks aslinya ada di console browser.

Cek cepat provider aktif tanpa login:
`GET https://kheibvzbvnmhdeokokrw.supabase.co/auth/v1/settings` (header
`apikey` = anon key) → `external.google` harus `true`.

Halaman Google menulis "continue to kheibvzbvnmhdeokokrw.supabase.co", bukan
nama Studio. Itu bawaan project Supabase tanpa custom domain; tidak
memengaruhi fungsi.

---

## 8. Yang belum selesai

| | |
|---|---|
| **Tarif suara Kling 3 Pro** | Sejak 0057 ada `provider_models.voice_price_usd`, sengaja kosong. fal menagih $0,196/detik bila `voice_id` ikut (bukan $0,168), jadi selama kosong video bersuara klon ditagih di bawah biaya provider. Mengisinya (lewat SQL: `update provider_models set voice_price_usd = … where model_key = …`; belum ada kolomnya di tab Katalog Model) menaikkan harga ke pelanggan — keputusan pemilik. Layar Storyboard dan Buat Video ikut membaca kolom ini, jadi harga yang tampil tetap sama dengan yang ditagih. |
| **Peringatan saldo provider ke operator** | Rem 0057 menahan job pelanggan dengan pesan ramah saat saldo fal/DashScope habis, tapi belum ada notifikasi ke operator — yang tahu pertama tetap pelanggan. |
| **Doku** | URL notifikasi `https://kheibvzbvnmhdeokokrw.supabase.co/functions/v1/pay` belum didaftarkan di Back Office, dan `doku_secret_key` / `doku_client_id` / `doku_notification_path` masih kosong. Sampai itu diisi, pembayaran masuk **tidak** mengaktifkan langganan otomatis — harus diaktifkan manual dari halaman Pelanggan. |
| **Alias `qwen-plus` bisa bergeser** | Harga penulis AI ($0,40/$1,20 per 1jt token) adalah tarif alias `qwen-plus`, yang per Sep 2026 masih menunjuk ke snapshot generasi Qwen3. Alibaba disebut akan memindahkannya ke Qwen3.5-Plus, yang token keluarnya **dua kali lipat** ($2,40). Kalau itu terjadi, biaya naik diam-diam sementara kolom harga tidak ikut berubah — operator menanggung selisihnya tanpa ada yang berbunyi. Cocokkan sekali dengan tagihan DashScope, dan pertimbangkan mengunci `text_model` ke snapshot bertanggal supaya harganya tidak bisa bergeser sendiri. |
| **"Anggota tidak boleh menghapus karya orang lain"** | diputuskan, belum ditegakkan. Yang sudah ada baru pembatasan kursi. |
| **Admin panel** | paket saldo + pencocokan Doku; upgrade kursi 1→3; kelola anggota pelanggan; suspend akses; rincian pemakaian per pelanggan; ringkasan bisnis (omzet, **saldo beredar sebagai kewajiban**, margin terealisasi). |
| **Email reset password dari dashboard Supabase** | Template bawaan (Authentication → Emails → Reset Password) menunjuk langsung ke `/auth/v1/verify`, jadi token sekali-pakainya bisa habis oleh pemindai link di email sebelum pelanggan mengklik — pelanggan cuma melihat form login. Link akses dari halaman Pelanggan sudah aman (`?pulih=`, sejak #78). Untuk menyamakan, ganti link di template menjadi `{{ .SiteURL }}/?pulih={{ .TokenHash }}`; sampai itu dilakukan, pakai Link akses, bukan tombol "Send password recovery". |
| **Nomor migrasi ganda** | ada dua `0044` (`archive_error`, `quota_reserved`) dan dua `0048` (`job_audit`, `usage_charge_once`). Urutannya saat ini aman (dijalankan berdasarkan nama), tapi jangan tambah nomor kembar lagi. |

---

## Lampiran: peta migrasi

| | |
|---|---|
| `0037` | tabel langganan, paket, `payment_events` |
| `0038` | gerbang langganan di `production_jobs` |
| `0039` | harga paket: lifetime 240 bulan, `team3`, `max_seats` |
| `0040` | workspace berbagi: kursi, undangan, jatah, `created_by` |
| `0041` | `created_by` default `auth.uid()` |
| `0042` | API terpusat; `app_secrets` menolak kunci pelanggan |
| `0043` | `credit_topup()` — satu pintu menambah saldo, idempoten |
| `0044` | jatah jadi porsi yang dipesan; job tanpa pelaku ditolak |
| `0045` | `quota_changes` + `set_member_quota()` sebagai satu-satunya pintu |
| `0046` | pengukuran penulis AI; `credits_ledger.actor_user_id` |
| `0047` | pencari prompt video per industri (`prompt_templates`) |
| `0048` | jejak produksi per job (`origin`, `audit`); satu job ditagih sekali |
| `0049` | rapor model: `job_failure_kind()`, `model_scorecard`, `provider_models_ranked` |
| `0050` | rem job gagal berulang: `repeat_failure_lock()` + trigger di `production_jobs` |
| `0051` | workspace baru langsung mode live |
| `0052` | harga katalog (`provider_models`) hanya bisa diubah operator |
| `0053` | batas belanja bulanan milik owner: `spend_cap_usd` + trigger di `production_jobs` |
| `0054` | `media_refs()` — siapa saja yang masih memakai satu URL media; dipakai `media` sebelum membuang file. **Jalankan sebelum merge** perubahan `media` yang memakainya, kalau tidak setiap hapus media ditolak. |
| `0056` | `storyboards.ref_photo_urls` — foto milik user untuk storyboard-dari-foto: bahan adegan dan referensi tambahan gambar pembuka. **Jalankan sebelum merge** perubahan Storyboard yang menyimpannya, kalau tidak insert storyboard ditolak karena kolomnya tidak ada. Belum dihitung `media_refs()`. |
| `0055` | `provider_models.ref_video_field` / `ref_video_multi` untuk video sumber Seedance reference-to-video (multi-angle), dan dua kolom itu ditambahkan di akhir `provider_models_ranked`. Field `video_urls` **belum diuji** ke fal. Awalnya bernomor `0051` dan diganti karena bertabrakan dengan `0051_new_workspace_live`. |
| `0057` | `provider_models.voice_price_usd` (tarif bila suara klon diikat — **kosong**, pemilik yang mengisi); `model_scorecard` + `provider_models_ranked` ditambah `billed_usd`, `usd_per_result_billed`, `failed_estimate_usd`, `voice_price_usd` di ujung; `job_failure_kind` mengenali saldo provider habis dan "Model not exist" sebagai `config`; rem `production_jobs_throttle_provider_lock` menahan job baru selama job selesai terakhir provider itu gagal karena saldo habis (jendela `service_config.provider_lock_mins`, bawaan 15). Kode yang menyertainya aman dijalankan sebelum maupun sesudah migrasi ini. |
| `0058` | `provider_models.extra_input` MiniMax Speech-02 HD ditambah `language_boost: Indonesian` (PR #90; semula bernomor 0057, diganti karena 0057 sudah dipakai). Katalog produksi sudah memuatnya dan job MiniMax berhasil sampai 11 Des 2026. |
| `0059` | asisten bantuan. `help_articles` (basis pengetahuan; dibaca siapa pun yang login, ditulis hanya lewat aksi `app` operator), `help_questions` (service role saja), `cari_bantuan()`, `help_usage_stats()`. Penagihan: `text_usage.billed` + `operator_cost_usd`; keperluan di `service_config.text_operator_purposes` (bawaan `bantuan`) **ditanggung operator** — `charge_text` mencatat `cost_usd = 0` tanpa baris ledger, `text_precheck` (kini 4 argumen, `purpose` opsional; versi 3-argumen dihapus) melewati gerbang langganan/jatah dan menggantinya dengan batas `help_rate_per_min` per orang per menit (bawaan 10). Pemanggil lama tetap jalan. **Jalankan sebelum** `bantuan_tanya` (PR 2) dipasang — ia memanggil precheck 4-argumen — dan sebelum tombol "Isi dari dokumen bawaan" dipakai. |
| `0060` | Arah Konten: `brand_blueprints` (jawaban 12 pertanyaan + blueprint brand, satu per influencer; RLS anggota workspace seperti `content_pillars`) dan `content_items.funnel_stage` (`tofu`/`mofu`/`bofu`, NULL tanpa default). Tidak ada angka bawaan — rasio Kenalan/Percaya/Beli diusulkan AI dan diedit pengguna. **Jalankan sebelum merge** perubahan `generate` yang menambah `write` kind `blueprint` dan halaman `#/arah`: tanpa tabelnya penyimpanan jawaban ditolak dan halamannya kosong. |
| `0061` | `short_link_stats(ws)` dan `post_metrics_latest(ws)` kini memeriksa keanggotaan: pemanggil harus anggota `ws` atau service role (atau koneksi database langsung tanpa JWT); selain itu ditolak `42501`. Sebelumnya siapa pun yang login bisa membaca statistik klik dan performa post workspace lain lewat `/rest/v1/rpc/...` (ditemukan 18 Nov 2026 saat meninjau Laporan). Keduanya diubah dari `sql` ke `plpgsql` dengan kueri, tipe kembalian, dan grant yang sama. Satu-satunya pemanggil adalah `links`/`metrics` (aksi `list`, klien service role) dan `mcp` lewat keduanya, jadi **aman dijalankan kapan saja** — tidak ada kode yang menunggu migrasi ini. |
| `0062` | Perbaikan data: `influencers.avatar_url` yang menunjuk berkas bucket `media` yang sudah terhapus diarahkan ke foto acuan terbaru yang berkasnya masih ada (Kirana Ayu, Lanny Bunny — terhapus sebelum perlindungan `media_refs` #73). Hanya baris yang rusak yang disentuh; aman dijalankan ulang. |
| `0063` | Eleven v4 (`elevenlabs/tts/eleven-v4`, lewat fal, $0,08 per 1.000 karakter) masuk katalog TTS. Diutamakan lewat `TTS_UTAMA` di `src/routing.js`, hanya untuk influencer yang voice id v4-nya diisi. Bahasa `id`; influencer `en` ditimpa di `generate`. Aman dijalankan sebelum maupun sesudah merge. **Belum diuji ke fal** — jalankan satu job pendek dulu; membatalkannya cukup `active = false` (perintahnya di akhir berkas). |

### Nama migrasi: repo vs ledger produksi

Tiga ketidakcocokan yang sudah terlanjur ada. Ketiganya **tidak berbahaya**, tapi
akan membingungkan orang pertama yang mencocokkan `supabase/migrations/` dengan
ledger di database:

- Ada dua berkas bernomor `0044`: `archive_error` dan `quota_reserved`.
- Ada dua berkas bernomor `0048`: `job_audit` dan `usage_charge_once`.
- Berkas `0047_prompt_suggestions.sql` terlanjur diterapkan di produksi dengan
  nama **`0045_prompt_suggestions`**, dan urutan penerapannya mendahului
  `0045_quota_audit` — berbeda dari urutan nama berkasnya.

Tidak ada yang perlu diperbaiki: `0047` hanya menyentuh `prompt_templates` dan
tidak bergantung sama sekali pada `0044`–`0046`, jadi memutar ulang berkasnya
berurutan di project baru tetap menghasilkan skema yang sama. Dua berkas `0048`
juga saling lepas: tidak ada yang merujuk kolom atau fungsi milik yang lain.
Yang penting: **jangan menambah nomor kembar lagi, dan pakai nomor berikutnya
yang benar-benar bebas.** Okt 2026 hampir terjadi yang keempat — dua PR yang
dikerjakan bersamaan sama-sama memakai `0051`; yang belakangan diganti jadi
`0055` sebelum diterapkan. Cek `supabase/migrations/` di `main` terbaru, bukan
di branch-mu, sesaat sebelum merge.
