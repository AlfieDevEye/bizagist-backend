const { slugify, generateUniqueSlug } = require('../utils/slug');
const { calculateReadTime, WORDS_PER_MINUTE } = require('../utils/read-time');

test('slugify handles punctuation, Nigerian names, accents, unicode, empty input, and limits', () => {
  expect(slugify('Ọláyínká Àjàyí: Super Eagles!')).toBe('olayinka-ajayi-super-eagles');
  expect(slugify('東京')).toBe('');
  expect(slugify('!!!')).toBe('');
  expect(slugify('A very long headline', 8)).toBe('a-very-l');
});

test('collision-safe slugs append incrementing suffixes', async () => {
  const used = new Set(['story', 'story-2']);
  await expect(generateUniqueSlug('Story', (slug) => used.has(slug))).resolves.toBe('story-3');
  await expect(generateUniqueSlug('東京', () => false)).resolves.toBe('story');
});

test('read time uses a documented words-per-minute constant', () => {
  expect(WORDS_PER_MINUTE).toBe(200);
  expect(calculateReadTime('')).toBe(1);
  expect(calculateReadTime(Array(201).fill('word').join(' '))).toBe(2);
});
