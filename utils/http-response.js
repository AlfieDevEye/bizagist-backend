function sendError(res, status, code, message, fields = null) {
  return res.status(status).json({ error: { code, message, fields } });
}

function validationFields(error) {
  return error.inner?.length
    ? error.inner.map(({ path, message }) => ({ field: path || 'request', message }))
    : [{ field: error.path || 'request', message: error.message }];
}

module.exports = { sendError, validationFields };
