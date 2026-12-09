const MAX_SLUG_LENGTH = 80;

function slugify(value, maxLength = MAX_SLUG_LENGTH) {
  const safeMaxLength = Math.max(1, Math.floor(maxLength));
  const ascii = String(value ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ł/g, 'l').replace(/Ł/g, 'L')
    .replace(/[^\x00-\x7F]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return ascii.slice(0, safeMaxLength).replace(/-+$/g, '');
}

async function generateUniqueSlug(value, exists, maxLength = MAX_SLUG_LENGTH) {
  if (!Number.isInteger(maxLength) || maxLength < 2) {
    throw new RangeError('maxLength must be an integer of at least 2.');
  }
  const base = slugify(value, maxLength) || 'story';
  let candidate = base;
  let suffix = 2;
  while (await exists(candidate)) {
    const ending = `-${suffix}`;
    if (ending.length >= maxLength) {
      throw new RangeError('No unique slug fits within maxLength.');
    }
    candidate = `${base.slice(0, Math.max(1, maxLength - ending.length)).replace(/-+$/g, '')}${ending}`;
    suffix += 1;
  }
  return candidate;
}

module.exports = { MAX_SLUG_LENGTH, slugify, generateUniqueSlug };
