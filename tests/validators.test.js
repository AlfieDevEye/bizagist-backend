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
