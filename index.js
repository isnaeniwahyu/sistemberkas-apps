const crypto = require('crypto');
const express = require('express');
const bodyParser = require('body-parser');
const db = require('./conn');
const response = require('./src/utils/response');

const app = express();
const port = process.env.PORT || 4000;
const sessions = new Map();

app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));

function query(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.query(sql, params, (err, result) => err ? reject(err) : resolve(result));
  });
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('base64url');
  const derivedKey = crypto.scryptSync(password, salt, 32).toString('base64url');
  return `scrypt$${salt}$${derivedKey}`;
}

function verifyPassword(password, storedPassword) {
  if (!storedPassword || !storedPassword.startsWith('scrypt$')) {
    const supplied = Buffer.from(String(password));
    const stored = Buffer.from(String(storedPassword || ''));
    return supplied.length === stored.length &&
      crypto.timingSafeEqual(supplied, stored);
  }

  const [, salt, storedKey] = storedPassword.split('$');
  const isLegacyHexHash = storedKey.length === 128;
  const encoding = isLegacyHexHash ? 'hex' : 'base64url';
  const keyLength = isLegacyHexHash ? 64 : 32;
  const suppliedBuffer = crypto.scryptSync(password, salt, keyLength);
  const storedBuffer = Buffer.from(storedKey, encoding);
  return suppliedBuffer.length === storedBuffer.length &&
    crypto.timingSafeEqual(suppliedBuffer, storedBuffer);
}

function getCookie(req, name) {
  const cookies = req.headers.cookie ? req.headers.cookie.split(';') : [];
  for (const cookie of cookies) {
    const [key, value] = cookie.trim().split('=');
    if (key === name) return decodeURIComponent(value);
  }
  return null;
}

function getSession(req) {
  const auth = req.headers.authorization;
  const token = auth && auth.startsWith('Bearer ')
    ? auth.slice(7)
    : getCookie(req, 'session');
  return token ? sessions.get(token) : null;
}

function setSession(res, token) {
  res.setHeader('Set-Cookie', `session=${encodeURIComponent(token)}; HttpOnly; Path=/; SameSite=Lax`);
}

function requireRole(...roles) {
  return (req, res, next) => {
    const session = getSession(req);
    if (!session) return response(401, null, 'Login diperlukan', res);
    if (!roles.includes(session.role)) return response(403, null, 'Akses ditolak', res);
    req.user = session;
    next();
  };
}

async function handleDbError(err, res) {
  console.error(err);
  return response(500, null, 'Terjadi kesalahan pada server', res);
}

app.get('/', (req, res) => {
  res.redirect(getSession(req) ? '/data-page' : '/login');
});

app.get('/login', (req, res) => {
  res.sendFile(__dirname + '/src/pages/login.html');
});

app.post('/login', async (req, res) => {
  const nama = String(req.body.nama || req.body.username || '').trim();
  const password = String(req.body.password || '');
  if (!nama || !password) return response(400, null, 'Nama dan password wajib diisi', res);

  try {
    const users = await query('SELECT * FROM users WHERE nama = ? LIMIT 1', [nama]);
    if (users.length === 0 || !verifyPassword(password, users[0].passwords)) {
      return response(401, null, 'Nama atau password salah', res);
    }

    if (!String(users[0].passwords).startsWith('scrypt$')) {
      await query('UPDATE users SET passwords = ? WHERE id = ?', [hashPassword(password), users[0].id]);
    }

    const token = crypto.randomBytes(32).toString('hex');
    const user = { id: users[0].id, nama: users[0].nama, role: users[0].role };
    sessions.set(token, user);
    setSession(res, token);
    response(200, { token, user }, 'Login berhasil', res);
  } catch (err) {
    handleDbError(err, res);
  }
});

app.post('/logout', (req, res) => {
  const auth = req.headers.authorization;
  const token = auth && auth.startsWith('Bearer ') ? auth.slice(7) : getCookie(req, 'session');
  if (token) sessions.delete(token);
  res.setHeader('Set-Cookie', 'session=; HttpOnly; Path=/; Max-Age=0; SameSite=Lax');
  response(200, null, 'Logout berhasil', res);
});

app.get('/me', (req, res) => {
  const session = getSession(req);
  if (!session) return response(401, null, 'Login diperlukan', res);
  response(200, session, 'SESSION', res);
});

app.get('/data-page', (req, res) => {
  if (!getSession(req)) return res.redirect('/login');
  res.sendFile(__dirname + '/src/pages/data.html');
});

app.get('/users-page', requireRole('Admin'), (req, res) => {
  res.sendFile(__dirname + '/src/pages/users.html');
});

app.get('/user', requireRole('Admin'), async (req, res) => {
  try {
    const users = await query('SELECT id, nama, role FROM users');
    response(200, users, 'USERS', res);
  } catch (err) {
    handleDbError(err, res);
  }
});

app.post('/user', requireRole('Admin'), async (req, res) => {
  const nama = String(req.body.nama || '').trim();
  const password = String(req.body.password || req.body.passwords || '');
  const role = String(req.body.role || '');
  if (!nama || !password || !['Admin', 'Staff', 'User'].includes(role)) {
    return response(400, null, 'Nama, password, dan role yang valid wajib diisi', res);
  }

  try {
    await query('INSERT INTO users (nama, passwords, role) VALUES (?, ?, ?)', [nama, hashPassword(password), role]);
    response(201, null, 'User berhasil ditambahkan', res);
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') return response(409, null, 'Nama user sudah digunakan', res);
    handleDbError(err, res);
  }
});

app.put('/user/:id', requireRole('Admin'), async (req, res) => {
  const nama = String(req.body.nama || '').trim();
  const role = String(req.body.role || '');
  const password = req.body.password || req.body.passwords;

  if (!nama || !['Admin', 'Staff', 'User'].includes(role)) {
    return response(400, null, 'Nama dan role yang valid wajib diisi', res);
  }

  try {
    if (password) {
      await query('UPDATE users SET nama = ?, passwords = ?, role = ? WHERE id = ?', [nama, hashPassword(String(password)), role, req.params.id]);
    } else {
      await query('UPDATE users SET nama = ?, role = ? WHERE id = ?', [nama, role, req.params.id]);
    }
    response(200, null, 'User berhasil diperbarui', res);
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') return response(409, null, 'Nama user sudah digunakan', res);
    handleDbError(err, res);
  }
});

app.delete('/user/:id', requireRole('Admin'), async (req, res) => {
  try {
    await query('DELETE FROM users WHERE id = ?', [req.params.id]);
    response(200, null, 'User berhasil dihapus', res);
  } catch (err) {
    handleDbError(err, res);
  }
});

app.put('/user', requireRole('Admin'), async (req, res) => {
  req.params.id = req.body.id;
  if (!req.params.id) return response(400, null, 'ID user wajib diisi', res);
  const nama = String(req.body.nama || '').trim();
  const role = String(req.body.role || '');
  const password = req.body.password || req.body.passwords;
  if (!nama || !['Admin', 'Staff', 'User'].includes(role)) {
    return response(400, null, 'Nama dan role yang valid wajib diisi', res);
  }
  try {
    if (password) {
      await query('UPDATE users SET nama = ?, passwords = ?, role = ? WHERE id = ?', [nama, hashPassword(String(password)), role, req.params.id]);
    } else {
      await query('UPDATE users SET nama = ?, role = ? WHERE id = ?', [nama, role, req.params.id]);
    }
    response(200, null, 'User berhasil diperbarui', res);
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') return response(409, null, 'Nama user sudah digunakan', res);
    handleDbError(err, res);
  }
});

app.delete('/user', requireRole('Admin'), async (req, res) => {
  const id = req.body.id;
  if (!id) return response(400, null, 'ID user wajib diisi', res);
  try {
    await query('DELETE FROM users WHERE id = ?', [id]);
    response(200, null, 'User berhasil dihapus', res);
  } catch (err) {
    handleDbError(err, res);
  }
});

app.get('/data', requireRole('Admin', 'Staff', 'User'), async (req, res) => {
  try {
    const data = await query('SELECT * FROM data');
    response(200, data, 'DATA', res);
  } catch (err) {
    handleDbError(err, res);
  }
});

app.post('/data', requireRole('Admin', 'Staff'), async (req, res) => {
  const id = String(req.body.id || '').trim();
  const nama = String(req.body.nama || '').trim();
  if (!id || !nama) return response(400, null, 'ID dan nama data wajib diisi', res);

  try {
    await query('INSERT INTO data (id, nama) VALUES (?, ?)', [id, nama]);
    response(201, null, 'Data berhasil ditambahkan', res);
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') return response(409, null, 'ID data sudah digunakan', res);
    handleDbError(err, res);
  }
});

app.put('/data/:id', requireRole('Admin', 'Staff'), async (req, res) => {
  const nama = String(req.body.nama || '').trim();
  if (!nama) return response(400, null, 'Nama data wajib diisi', res);

  try {
    await query('UPDATE data SET nama = ? WHERE id = ?', [nama, req.params.id]);
    response(200, null, 'Data berhasil diperbarui', res);
  } catch (err) {
    handleDbError(err, res);
  }
});

app.delete('/data/:id', requireRole('Admin', 'Staff'), async (req, res) => {
  try {
    await query('DELETE FROM data WHERE id = ?', [req.params.id]);
    response(200, null, 'Data berhasil dihapus', res);
  } catch (err) {
    handleDbError(err, res);
  }
});

app.put('/data', requireRole('Admin', 'Staff'), async (req, res) => {
  const id = req.body.id;
  const nama = String(req.body.nama || '').trim();
  if (!id || !nama) return response(400, null, 'ID dan nama data wajib diisi', res);
  try {
    await query('UPDATE data SET nama = ? WHERE id = ?', [nama, id]);
    response(200, null, 'Data berhasil diperbarui', res);
  } catch (err) {
    handleDbError(err, res);
  }
});

app.delete('/data', requireRole('Admin', 'Staff'), async (req, res) => {
  const id = req.body.id;
  if (!id) return response(400, null, 'ID data wajib diisi', res);
  try {
    await query('DELETE FROM data WHERE id = ?', [id]);
    response(200, null, 'Data berhasil dihapus', res);
  } catch (err) {
    handleDbError(err, res);
  }
});

app.use((req, res) => response(404, null, 'Route tidak ditemukan', res));

db.connect((err) => {
  if (err) {
    console.error('Database tidak dapat terhubung:', err.message);
  } else {
    console.log('Database terhubung');
  }

  app.listen(port, () => {
    console.log('Server dijalankan di port', port);
  });
});
