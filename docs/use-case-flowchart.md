# Flowchart Use Case Sistem Berkas

Diagram ini menggambarkan alur login dan hak akses Admin, Staff, dan User.

```mermaid
flowchart TD
    Start([Mulai]) --> LoginPage[Pengguna membuka halaman login]
    LoginPage --> Credentials[Masukkan username dan password]
    Credentials --> Validate{Kredensial valid?}
    Validate -- Tidak --> LoginFailed[Tampilkan pesan login gagal]
    LoginFailed --> Credentials
    Validate -- Ya --> Role{Periksa role pengguna}

    Role -- Admin --> AdminData[Lihat, tambah, ubah, dan hapus data]
    Role -- Staff --> StaffData[Lihat, tambah, ubah, dan hapus data]
    Role -- User --> UserData[Lihat data]

    AdminData --> AdminUsers[Kelola user: lihat, tambah, ubah, dan hapus]
    AdminUsers --> Continue{Pilih aksi berikutnya}
    StaffData --> Continue
    UserData --> Continue
    Continue -- Lanjut --> Role
    Continue -- Logout --> Logout[Logout dan hapus session]
    Logout --> End([Selesai])
```

## Hak akses

| Role | Data | Pengelolaan user |
| --- | --- | --- |
| Admin | Lihat, tambah, ubah, hapus | Lihat, tambah, ubah, hapus |
| Staff | Lihat, tambah, ubah, hapus | Tidak diizinkan |
| User | Lihat saja | Tidak diizinkan |

Hak akses diperiksa di server untuk setiap operasi. Menyembunyikan menu pada halaman bukan satu-satunya perlindungan.
