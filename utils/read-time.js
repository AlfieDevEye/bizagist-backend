const WORDS_PER_MINUTE = 200;

function calculateReadTime(content) {
  const words = String(content ?? '').trim().split(/\s+/u).filter(Boolean).length;
  return Math.max(1, Math.ceil(words / WORDS_PER_MINUTE));
}

module.exports = { WORDS_PER_MINUTE, calculateReadTime };
