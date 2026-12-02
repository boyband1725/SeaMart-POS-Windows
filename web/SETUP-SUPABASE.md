# Menyiapkan database online SeaMart

## 1. Buat project Supabase
1. Buka https://supabase.com dan daftar / masuk.
2. Pilih **New project**.
3. Nama project: **SeaMart POS**.
4. Simpan password database di tempat aman.
5. Tunggu sampai project selesai dibuat.

## 2. Buat tabel SeaMart
1. Di dashboard Supabase, buka **SQL Editor**.
2. Pilih **New query**.
3. Buka file `supabase-schema.sql` di folder ini, salin seluruh isinya.
4. Tempel di SQL Editor, lalu klik **Run**.
5. Pastikan tidak ada pesan error.

## 3. Buat akun pemilik
1. Buka **Authentication → Users**.
2. Klik **Add user**, masukkan email dan password pemilik SeaMart.
3. Salin User UID akun tersebut.

## 4. Buat toko dan kaitkan akun pemilik
Di SQL Editor, jalankan perintah berikut. Ganti UID di bawah dengan User UID milik akun pemilik:

```sql
with new_store as (
  insert into public.stores(name) values ('SeaMart') returning id
)
insert into public.store_members(store_id,user_id,role)
select id, 'GANTI-DENGAN-USER-UID'::uuid, 'owner'
from new_store;
```

## 5. Ambil konfigurasi publik
Buka **Project Settings → API**. Catat:
- Project URL
- Publishable key (atau anon key lama)

Kirim hanya dua nilai tersebut di chat ini agar saya bisa sambungkan antarmuka web. **Jangan kirim service_role key, secret key, atau password database.**

## Catatan
- Struktur ini menyiapkan toko, anggota (owner/kasir), kategori, barang, transaksi, detail transaksi, mutasi stok, dan kas masuk/keluar.
- Fungsi checkout menyimpan transaksi dan mengurangi stok dalam satu transaksi database.
- Login dan sinkronisasi belum aktif di tampilan web sampai konfigurasi project Supabase disambungkan.

## 6. Aktifkan Login dengan Google
1. Di Supabase, buka **Authentication → Sign In / Providers → Google**, lalu aktifkan Google.
2. Buat OAuth Client ID bertipe **Web application** di Google Cloud Console.
3. Pada Google Cloud, masukkan URL callback Supabase yang ditampilkan di pengaturan provider, biasanya `https://<PROJECT-REF>.supabase.co/auth/v1/callback`, ke **Authorized redirect URIs**.
4. Salin **Client ID** dan **Client Secret** dari Google Cloud ke pengaturan provider Google di Supabase, lalu simpan.
5. Di Supabase, buka **Authentication → URL Configuration**. Tambahkan URL aplikasi SeaMart ke **Redirect URLs**:
   - `https://seamartstore.id/*`
   - `https://boyband1725.github.io/SeaMart-POS-Windows/*`
6. Pastikan akun Google yang digunakan sudah memiliki keanggotaan toko pada tabel `public.store_members`. Login Google tidak otomatis memberi hak Admin/Kasir. Jika UID Google berbeda dari UID anggota lama, Admin harus mengaitkan UID yang benar ke toko dan role yang sesuai.

Jangan pernah memasukkan Google Client Secret atau Supabase secret/service-role key ke file HTML/JavaScript publik.


## 7. Aktifkan pembuatan akun kasir oleh Admin

Fitur ini memakai Supabase Edge Function agar Service Role Key tidak pernah masuk ke HTML atau JavaScript publik.

1. Pastikan Supabase CLI tersedia di komputer.
2. Dari folder hasil clone repository SeaMart-POS-Windows, jalankan:

```bash
npx supabase login
npx supabase link --project-ref kvavvulwrrxfqtihmfnu
npx supabase functions deploy admin-create-user --project-ref kvavvulwrrxfqtihmfnu
```

3. Fungsi memakai environment secrets bawaan Supabase: `SUPABASE_URL`, `SUPABASE_ANON_KEY`, dan `SUPABASE_SERVICE_ROLE_KEY`. Jangan menyalin Service Role Key ke file web.
4. Setelah deployment selesai, buka SeaMart POS, login sebagai Admin/Pemilik, lalu buka **Pengaturan → Tambah Pengguna SeaMart**.
5. Isi nama, email, password minimal 8 karakter, dan pilih hak akses **Kasir** atau **Admin**, kemudian tekan **Buat Akun Pengguna**.

Pemeriksaan keamanan:
- Fungsi memvalidasi JWT pengguna yang sedang login.
- Hanya anggota dengan role `owner` yang dapat membuat pengguna.
- Akun dibuat melalui Supabase Auth Admin API dan langsung dihubungkan ke toko yang sama.
- Jika penyimpanan ke `store_members` gagal, akun Auth yang baru dibuat akan dihapus sebagai rollback.
- Email yang sudah terdaftar ditolak; password tidak dikembalikan ke browser setelah pembuatan akun.

## 8. Deploy otomatis melalui GitHub Actions

Agar fungsi pembuatan akun bisa aktif tanpa menjalankan perintah dari HP:

1. Buka repository GitHub SeaMart POS → **Settings → Secrets and variables → Actions**.
2. Pilih **New repository secret**.
3. Isi nama secret: `SUPABASE_ACCESS_TOKEN`.
4. Isi nilainya dengan Personal Access Token dari akun Supabase pemilik project. Jangan kirim token ini ke chat atau masukkan ke file web.
5. Simpan secret, lalu buka tab **Actions** dan jalankan workflow **Deploy SeaMart Admin User Function** melalui **Run workflow**.
6. Pastikan hasil workflow berstatus **Success**. Workflow ini hanya menerbitkan Edge Function `admin-create-user`; ia tidak mengubah tabel atau data barang.

Setelah workflow sukses, login ulang sebagai akun yang memiliki role `owner`, buka **Pengaturan → Tambah Pengguna SeaMart**, lalu buat akun uji dengan email yang belum pernah terdaftar. Coba login menggunakan akun uji tersebut di perangkat/browser lain.
