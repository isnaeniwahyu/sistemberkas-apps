const response = (statusCode, data, message, res) => {
  res.status(statusCode).json({
    payLoad: {
      statusCode: statusCode,
      datas: data,
      message: message
    },
    pagination: {
      next: "",
      prev: "",
      current: ""
    }
  })
}

module.exports = response;