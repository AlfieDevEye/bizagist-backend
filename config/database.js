const mongoose = require('mongoose');

function getSafeConnectionFailureMessage(error) {
  if (error.codeName === 'AuthenticationFailed' || error.code === 18) {
    return 'MongoDB Atlas authentication failed. Check the database username, password, and percent-encoding of reserved characters.';
  }

  if (
    error.name === 'MongooseServerSelectionError'
    || error.name === 'MongoServerSelectionError'
    || ['ETIMEDOUT', 'ECONNRESET', 'ENOTFOUND'].includes(error.code)
  ) {
    return 'MongoDB Atlas network connection failed. Check the Atlas IP allowlist and outbound network access.';
  }

  return 'MongoDB Atlas connection failed. Check the connection string structure and selected database name.';
}

async function connectDatabase(uri) {
  try {
    mongoose.set('autoIndex', process.env.NODE_ENV !== 'production');
    await mongoose.connect(uri);
    console.log('MongoDB connected');
  } catch (error) {
    console.error(getSafeConnectionFailureMessage(error));
    const connectionError = new Error('Database connection failed.');
    connectionError.code = 'DB_CONNECTION_FAILED';
    throw connectionError;
  }
}

module.exports = { connectDatabase, getSafeConnectionFailureMessage };
