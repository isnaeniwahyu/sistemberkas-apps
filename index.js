// import library
const express = require('express');
const app =  express();
const bodyParser = require('body-parser');
const port = 3000;

app.use(bodyParser.json());

// listening port
app.listen(port, () => {
  console.log("Server dijalankan di port ", port);
})
