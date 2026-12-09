const {
  registerSchema, loginSchema, categoryCreateSchema, categoryUpdateSchema,
  postCreateSchema, postUpdateSchema, paginationSearchSchema,
  commentCreateSchema, commentPaginationSchema,
} = require('../validators/request.validators');

test('validators reject unknown and forbidden fields', async () => {
  await expect(registerSchema.validate({ name: 'Isaac', email: 'i@example.com', password: '12345678', role: 'admin' })).rejects.toThrow();
  await expect(loginSchema.validate({ email: 'i@example.com', password: '12345678', seeded: true })).rejects.toThrow();
  await expect(categoryCreateSchema.validate({ name: 'Sport', slug: 'sport', group: 'sport', readTimeMinutes: 2 })).rejects.toThrow();
  for (const field of ['readTimeMinutes', 'likeCount', 'viewCount', 'seeded', 'role']) {
    await expect(postCreateSchema.validate({ title: 'Title', slug: 'title', excerpt: 'Excerpt', content: 'Text', author: '0123456789abcdef01234567', category: '0123456789abcdef01234567', [field]: 1 })).rejects.toThrow();
  }
});

test.each([
  ['a numeric name', { name: '1212', email: 'ada@example.com', password: 'Sun#rise42' }],
  ['a name containing markup', { name: '<b>x</b>', email: 'ada@example.com', password: 'Sun#rise42' }],
  ['a name longer than 50 characters', { name: `A${'a'.repeat(50)}`, email: 'ada@example.com', password: 'Sun#rise42' }],
  ['an email without a full domain', { name: 'Ada Okafor', email: '1212@gmail', password: 'Sun#rise42' }],
  ['an email longer than 254 characters', { name: 'Ada Okafor', email: `${'a'.repeat(243)}@example.com`, password: 'Sun#rise42' }],
  ['a common password', { name: 'Ada Okafor', email: 'ada@example.com', password: 'password' }],
  ['a password without uppercase', { name: 'Ada Okafor', email: 'ada@example.com', password: 'abcdefg1!' }],
  ['a password without lowercase', { name: 'Ada Okafor', email: 'ada@example.com', password: 'ABCDEFG1!' }],
  ['a password without a number', { name: 'Ada Okafor', email: 'ada@example.com', password: 'Abcdefgh!' }],
  ['a password without a special character', { name: 'Ada Okafor', email: 'ada@example.com', password: 'Abcdefg1' }],
  ['a 16-character password', { name: 'Ada Okafor', email: 'ada@example.com', password: 'Abcdefghijk1234!' }],
  ['a 7-character password', { name: 'Ada Okafor', email: 'ada@example.com', password: 'Abcde1!' }],
  ['a password containing whitespace', { name: 'Ada Okafor', email: 'ada@example.com', password: 'Abcd ef1!' }],
  ['a password containing the email username', { name: 'Ada Okafor', email: 'reader@example.com', password: 'Reader#1234' }],
  ['a password containing part of the name', { name: 'Ada Okafor', email: 'ada@example.com', password: 'Okafor#1234' }],
  ['a similar common password', { name: 'Ada Okafor', email: 'ada@example.com', password: 'Password1!' }],
])('registration rejects %s', async (_description, input) => {
  await expect(registerSchema.validate(input)).rejects.toThrow();
});

test('registration normalizes names and emails and accepts Unicode names', async () => {
  await expect(registerSchema.validate({
    name: '  Ada   Okafor ', email: ' ADA@EXAMPLE.COM ', password: 'Sun#rise42',
  })).resolves.toMatchObject({ name: 'Ada Okafor', email: 'ada@example.com' });
  await expect(registerSchema.validate({
    name: "Zoë O'Connor", email: 'zoe@example.com', password: 'Sun#rise42',
  })).resolves.toMatchObject({ name: "Zoë O'Connor" });
});

test('registration reports every invalid field and combines password failures', async () => {
  let validationError;
  try {
    await registerSchema.validate({ name: '1212', email: '1212@gmail', password: 'abcdefgh' }, { abortEarly: false });
  } catch (error) {
    validationError = error;
  }

  const fieldErrors = validationError.inner;
  expect(new Set(fieldErrors.map(({ path }) => path))).toEqual(new Set(['name', 'email', 'password']));
  const passwordError = fieldErrors.find(({ path }) => path === 'password').message;
  expect(passwordError).toContain('Add an uppercase letter.');
  expect(passwordError).toContain('Add a number.');
  expect(passwordError).toContain('Add a special character');
  expect(fieldErrors.filter(({ path }) => path === 'password')).toHaveLength(1);
});

test('registration accepts the documented valid name, email, and password', async () => {
  await expect(registerSchema.validate({
    name: 'Ada Okafor', email: 'ada@example.com', password: 'Sun#rise42',
  })).resolves.toMatchObject({ name: 'Ada Okafor', email: 'ada@example.com', password: 'Sun#rise42' });
});

test('category and post update schemas reject empty objects and bad values', async () => {
  await expect(categoryUpdateSchema.validate({})).rejects.toThrow();
  await expect(categoryUpdateSchema.validate({ group: 'invalid' })).rejects.toThrow();
  await expect(postUpdateSchema.validate({})).rejects.toThrow();
  await expect(postUpdateSchema.validate({ coverImage: 'http://example.com/a.png' })).rejects.toThrow();
});

test('pagination defaults, limits, and search bounds are enforced', async () => {
  await expect(paginationSearchSchema.validate({})).resolves.toMatchObject({ page: 1, limit: 10, sort: 'latest' });
  await expect(paginationSearchSchema.validate({ page: '2', limit: '50', search: 'football' })).resolves.toMatchObject({ page: 2, limit: 50 });
  await expect(paginationSearchSchema.validate({ limit: '51' })).rejects.toThrow();
  await expect(paginationSearchSchema.validate({ search: 's'.repeat(101) })).rejects.toThrow();
  await expect(paginationSearchSchema.validate({ limit: '10', surprise: 'x' })).rejects.toThrow();
});

test('comment request schemas reject extra fields and enforce pagination bounds', async () => {
  await expect(commentCreateSchema.validate({ body: 'A comment.' })).resolves.toEqual({ body: 'A comment.' });
  await expect(commentCreateSchema.validate({ body: 'A comment.', role: 'admin' })).rejects.toThrow();
  await expect(commentPaginationSchema.validate({})).resolves.toMatchObject({ page: 1, limit: 10 });
  await expect(commentPaginationSchema.validate({ limit: 51 })).rejects.toThrow();
  await expect(commentPaginationSchema.validate({ limit: 10, surprise: true })).rejects.toThrow();
});
