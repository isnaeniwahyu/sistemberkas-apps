# Cara Kerja Hash Password

Aplikasi menggunakan modul bawaan Node.js `crypto`, sehingga tidak memerlukan library tambahan.

## Fungsi `hashPassword(password)`

1. `crypto.randomBytes(16)` membuat salt acak 16 byte untuk setiap password. Salt dikodekan dengan Base64 URL-safe.
2. Fungsi `crypto.scryptSync` mengolah password bersama salt menjadi derived key 32 byte.
3. Salt dan derived key disimpan dalam format Base64 URL-safe `scrypt$salt$derived-key`. Format ringkas ini tetap muat di kolom `VARCHAR(100)` lama.

Salt disimpan bersama hash agar password dapat diperiksa saat login. Setiap password mendapat salt yang berbeda, sehingga password yang sama dapat menghasilkan hash yang berbeda. Verifier juga masih menerima hash hexadecimal lama jika ada di database.

## Saat Login

Saat login, `verifyPassword` membaca salt dari format tersimpan lalu menjalankan `scryptSync` pada password yang dimasukkan. Nilai hasil dibandingkan dengan `crypto.timingSafeEqual` untuk mengurangi risiko perbandingan password yang bergantung pada waktu eksekusi.

Untuk kompatibilitas database lama, aplikasi tetap dapat memverifikasi password plaintext yang sudah ada. Setelah login berhasil, password lama langsung diganti menjadi hash scrypt.

Jangan menyimpan password asli. Juga jangan menggunakan MD5 atau SHA-1 untuk password karena fungsi-fungsi tersebut terlalu cepat dan tidak dirancang untuk password.
