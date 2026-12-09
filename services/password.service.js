const bcrypt = require('bcryptjs');
const crypto = require('node:crypto');

const BCRYPT_COST = 12;
const BCRYPT_MAX_BYTES = 72;
const DUMMY_PASSWORD_HASH = bcrypt.hashSync(crypto.randomBytes(32).toString('hex'), BCRYPT_COST);

function passwordLengthError(password, minimumCharacters = 8) {
  if (typeof password !== 'string') return 'Password is required.';
  if ([...password].length < minimumCharacters) {
    return `Password must be at least ${minimumCharacters} characters.`;
  }
  if (Buffer.byteLength(password, 'utf8') > BCRYPT_MAX_BYTES) {
    return 'Password must be no more than 72 UTF-8 bytes.';
  }
  return null;
}

async function hashPassword(password) {
  const error = passwordLengthError(password);
  if (error) {
    const validationError = new Error(error);
    validationError.code = 'INVALID_PASSWORD';
    throw validationError;
  }
  return bcrypt.hash(password, BCRYPT_COST);
}

async function comparePassword(password, passwordHash) {
  return bcrypt.compare(password, passwordHash);
}

async function compareDummyPassword(password) {
  return bcrypt.compare(password, DUMMY_PASSWORD_HASH);
}

module.exports = {
  BCRYPT_COST,
  BCRYPT_MAX_BYTES,
  DUMMY_PASSWORD_HASH,
  passwordLengthError,
  hashPassword,
  comparePassword,
  compareDummyPassword,
};
