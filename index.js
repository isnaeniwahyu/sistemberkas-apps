// import library
const express = require('express');
const app =  express();
const bodyParser = require('body-parser');
const port = 4000;
// custom library
const db = require("./conn")
const response = require("./src/utils/response");

app.use(bodyParser.json());

app.get("/", (req, res) => {
  res.send("Sistem Berkas APPS.");
})

// configuration
// get
app.get("/user", (req, res) => {
  const sql = "SELECT * FROM users";  

  db.query(sql, (err, result) => {
    // jika error
    if (err) {
      throw new Error;      
    }

    // sukses
    response(200, result, 'USERS', res);
  })
})

app.get("/data", (req, res) => {
  const sql = "SELECT * FROM data";

  db.query(sql, (err, result) => {
    // error
    if (err) {
      throw new Error;
    }

    // sukses
    response(200, result, 'DATA', res);
  })
}) 

// users
app.post("/user", () => {})
app.put("/user", () => {})
app.delete("/user", () => {})

// datas
app.post("/data", () => {})
app.put("/data", () => {})
app.delete("/data", () => {})

// listening port
app.listen(port, () => {
  console.log("Server dijalankan di port ", port);
})
