const mysql = require('mysql8');

const db = mysql.createConnection({
  hostname: "localhost",
  user: "root",
  password: "",
  database: "db_sistem_berkas"
})

module.exports = db;