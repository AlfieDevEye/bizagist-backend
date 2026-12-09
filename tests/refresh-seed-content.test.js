process.env.CLOUDINARY_CLOUD_NAME = 'bizagist-test-cloud';

const User = require('../models/user.model');
const Category = require('../models/category.model');
const Post = require('../models/post.model');
const { articles } = require('../scripts/seedContent');
const { slugify } = require('../utils/slug');
const { calculateReadTime } = require('../utils/read-time');
const { hashContent, refreshSeedContent } = require('../scripts/refreshSeedContent');
require('./mongo.setup');

const COVER_URL = 'https://res.cloudinary.com/bizagist-test-cloud/image/upload/v123/bizagist/posts/refresh-cover.png';

async function createSeedContext() {
  const author = await User.create({
    name: 'Refresh Test Admin',
    email: 'refresh-test-admin@example.com',
    password: 'test-hash',
    role: 'admin',
  });
  const category = await Category.create({
    name: 'Refresh Test',
    slug: 'refresh-test',
    group: 'general',
    seeded: true,
  });
  return { author, category };
}

async function createPost(article, { author, category }, { content, seeded = true, cover = true } = {}) {
  return Post.create({
    title: article.title,
    slug: slugify(article.title, 200),
    excerpt: article.excerpt,
    content,
    author: author._id,
    category: category._id,
    tags: article.tags,
    status: 'published',
    publishedAt: new Date('2026-03-01T12:00:00.000Z'),
    featured: false,
    likeCount: 7,
    viewCount: 11,
    seeded,
    ...(cover ? { coverImage: COVER_URL, coverImageAlt: 'Test cover' } : {}),
  });
}

test('dry run reports eligible slugs without changing seeded posts', async () => {
  const context = await createSeedContext();
  const article = articles[0];
  const previousBody = 'The earlier approved article body remains stored before refresh.';
  const credit = 'Image: Test Contributor, via Pixabay';
  const original = await createPost(article, context, { content: `${previousBody}\n\n${credit}` });
  const before = await Post.findById(original._id).select('+coverImagePublicId').lean();
  const slug = slugify(article.title, 200);

  const result = await refreshSeedContent({
    databaseName: 'bizagist',
    seedArticles: [article],
    previousHashes: { [slug]: hashContent(previousBody) },
  });

  const after = await Post.findById(original._id).select('+coverImagePublicId').lean();
  expect(result).toMatchObject({ checked: 1, wouldUpdate: 1, updated: 0, skippedEdited: 0 });
  expect(result.records).toEqual([{ slug, wordCount: expect.any(Number), status: 'would-update' }]);
  expect(after.content).toBe(before.content);
  expect(after.readTimeMinutes).toBe(before.readTimeMinutes);
  expect(after.coverImage).toBe(before.coverImage);
  expect(after.coverImageAlt).toBe(before.coverImageAlt);
  expect(after.coverImagePublicId).toBe(before.coverImagePublicId);
});

test('apply refreshes only unchanged seeded content and preserves credit, metadata and covers', async () => {
  const context = await createSeedContext();
  const [targetArticle, editedArticle, regularArticle] = articles;
  const targetOldBody = 'The target article body matches the archived approved seed version.';
  const editedExpectedBody = 'The approved previous body for the editor-controlled article.';
  const editedCurrentBody = 'An editor has rewritten this article and this copy must remain untouched.';
  const credit = 'Image: Test Contributor, via Pixabay';
  const target = await createPost(targetArticle, context, { content: `${targetOldBody}\n\n${credit}` });
  const edited = await createPost(editedArticle, context, { content: editedCurrentBody });
  const regular = await createPost(regularArticle, context, { content: 'A non-seeded article is never refreshed.', seeded: false });
  const before = await Post.findById(target._id).select('+coverImagePublicId').lean();
  const regularBefore = await Post.findById(regular._id).lean();
  const slugs = [targetArticle, editedArticle, regularArticle].map((article) => slugify(article.title, 200));
  const previousHashes = {
    [slugs[0]]: hashContent(targetOldBody),
    [slugs[1]]: hashContent(editedExpectedBody),
    [slugs[2]]: hashContent('A non-seeded article is never refreshed.'),
  };

  const result = await refreshSeedContent({
    databaseName: 'bizagist',
    seedArticles: [targetArticle, editedArticle, regularArticle],
    previousHashes,
    apply: true,
  });

  const after = await Post.findById(target._id).select('+coverImagePublicId').lean();
  const editedAfter = await Post.findById(edited._id).lean();
  const regularAfter = await Post.findById(regular._id).lean();
  const expectedContent = `${targetArticle.content}\n\n${credit}`;
  expect(result).toMatchObject({
    checked: 3,
    wouldUpdate: 1,
    updated: 1,
    skippedEdited: 1,
    missing: 1,
  });
  expect(after.content).toBe(expectedContent);
  expect(after.content.match(/Image: Test Contributor, via Pixabay/g)).toHaveLength(1);
  expect(after.readTimeMinutes).toBe(calculateReadTime(expectedContent));
  expect(after.coverImage).toBe(before.coverImage);
  expect(after.coverImageAlt).toBe(before.coverImageAlt);
  expect(after.coverImagePublicId).toBe(before.coverImagePublicId);
  expect(after.title).toBe(before.title);
  expect(after.slug).toBe(before.slug);
  expect(after.status).toBe(before.status);
  expect(after.featured).toBe(before.featured);
  expect(after.publishedAt.getTime()).toBe(before.publishedAt.getTime());
  expect(after.likeCount).toBe(before.likeCount);
  expect(after.viewCount).toBe(before.viewCount);
  expect(editedAfter.content).toBe(editedCurrentBody);
  expect(editedAfter.readTimeMinutes).toBe(edited.readTimeMinutes);
  expect(regularAfter.content).toBe(regularBefore.content);
  expect(regularAfter.coverImage).toBe(regularBefore.coverImage);

  const repeated = await refreshSeedContent({
    databaseName: 'bizagist',
    seedArticles: [targetArticle],
    previousHashes,
    apply: true,
  });
  expect(repeated).toMatchObject({ unchanged: 1, updated: 0, skippedEdited: 0 });
  expect((await Post.findById(target._id)).content).toBe(expectedContent);
});

test('refuses any database other than bizagist before querying', async () => {
  await expect(refreshSeedContent({ databaseName: 'other_database' })).rejects.toMatchObject({ code: 'WRONG_DATABASE' });
});
