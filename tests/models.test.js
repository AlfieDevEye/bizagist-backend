const User = require('../models/user.model');
const Category = require('../models/category.model');
const Post = require('../models/post.model');
const Like = require('../models/like.model');
const Comment = require('../models/comment.model');
require('./mongo.setup');

let fixtureNumber = 0;

async function basePost(overrides = {}) {
  const fixtureId = fixtureNumber++;
  const user = await User.create({ name: 'Isaac', email: `isaac${fixtureId}@example.com`, password: '$2b$hash' });
  const category = await Category.create({ name: 'Football', slug: `football-${fixtureId}`, group: 'sport' });
  return Post.create({
    title: 'A story', slug: `a-story-${fixtureId}`, excerpt: 'A short summary', content: 'hello world',
    author: user._id, category: category._id, ...overrides,
  });
}

test('unique email, category slug, and post slug indexes reject duplicates', async () => {
  await User.create({ name: 'One', email: 'same@example.com', password: 'hash' });
  await expect(User.create({ name: 'Two', email: 'SAME@example.com', password: 'hash' })).rejects.toMatchObject({ code: 11000 });

  await Category.create({ name: 'Football', slug: 'football', group: 'sport' });
  await expect(Category.create({ name: 'Football Two', slug: 'football', group: 'sport' })).rejects.toMatchObject({ code: 11000 });

  await basePost({ slug: 'a-story' });
  await expect(basePost({ title: 'Other', slug: 'a-story' })).rejects.toMatchObject({ code: 11000 });
});

test('Like unique pair rejects duplicate while different user or post pairs work', async () => {
  const first = await User.create({ name: 'One', email: 'one@example.com', password: 'hash' });
  const second = await User.create({ name: 'Two', email: 'two@example.com', password: 'hash' });
  const category = await Category.create({ name: 'Football', slug: 'football', group: 'sport' });
  const postA = await Post.create({ title: 'A', slug: 'a', excerpt: 'A', content: 'text', author: first._id, category: category._id });
  const postB = await Post.create({ title: 'B', slug: 'b', excerpt: 'B', content: 'text', author: first._id, category: category._id });

  await Like.create({ user: first._id, post: postA._id });
  await expect(Like.create({ user: first._id, post: postA._id })).rejects.toMatchObject({ code: 11000 });
  await expect(Like.create({ user: second._id, post: postA._id })).resolves.toBeTruthy();
  await expect(Like.create({ user: first._id, post: postB._id })).resolves.toBeTruthy();
});

test('Comment trims and bounds plain-text bodies and indexes posts newest first', async () => {
  const post = await basePost();
  const user = await User.findById(post.author);
  const comment = await Comment.create({ post: post._id, user: user._id, body: '  A comment.  ' });
  expect(comment.body).toBe('A comment.');
  await expect(Comment.create({ post: post._id, user: user._id, body: '   ' })).rejects.toMatchObject({ name: 'ValidationError' });
  await expect(Comment.create({ post: post._id, user: user._id, body: 'x'.repeat(1001) })).rejects.toMatchObject({ name: 'ValidationError' });
  expect((await Comment.collection.indexes()).map((index) => index.name)).toContain('comment_post_createdAt');
});

test('cover images require HTTPS and alt text', async () => {
  await expect(basePost({ coverImage: 'http://example.com/a.jpg', coverImageAlt: 'Photo' })).rejects.toMatchObject({ name: 'ValidationError' });
  await expect(basePost({ slug: 'without-alt', coverImage: 'https://example.com/a.jpg' })).rejects.toMatchObject({ name: 'ValidationError' });
});

test('tags are limited, lowercase, trimmed, and deduplicated', async () => {
  const post = await basePost({ tags: [' Arsenal ', 'arsenal', 'NPFL'] });
  expect(post.tags).toEqual(['arsenal', 'npfl']);
  await expect(basePost({ slug: 'too-many', tags: ['a', 'b', 'c', 'd', 'e', 'f'] })).rejects.toMatchObject({ name: 'ValidationError' });
  await expect(basePost({ slug: 'long-tag', tags: ['x'.repeat(31)] })).rejects.toMatchObject({ name: 'ValidationError' });
});

test('read time is computed on save and password is omitted from JSON', async () => {
  const content = Array.from({ length: 401 }, (_, index) => `word${index}`).join(' ');
  const post = await basePost({ content, readTimeMinutes: 99 });
  expect(post.readTimeMinutes).toBe(3);
  const user = await User.findById(post.author).select('+password');
  expect(user.toJSON()).not.toHaveProperty('password');
});

test('negative counts and invalid enums fail validation', async () => {
  await expect(basePost({ likeCount: -1 })).rejects.toMatchObject({ name: 'ValidationError' });
  await expect(basePost({ commentCount: -1 })).rejects.toMatchObject({ name: 'ValidationError' });
  await expect(User.create({ name: 'Bad', email: 'bad@example.com', password: 'hash', role: 'editor' })).rejects.toMatchObject({ name: 'ValidationError' });
  await expect(Category.create({ name: 'Bad', slug: 'bad', group: 'other' })).rejects.toMatchObject({ name: 'ValidationError' });
  await expect(basePost({ slug: 'bad-status', status: 'queued' })).rejects.toMatchObject({ name: 'ValidationError' });
});

test('publication date is set on publish, retained on unpublish, and refreshed on republish', async () => {
  const post = await basePost({ status: 'published' });
  const firstPublishedAt = post.publishedAt;
  expect(firstPublishedAt).toBeInstanceOf(Date);
  post.status = 'draft';
  await post.save();
  expect(post.publishedAt).toEqual(firstPublishedAt);
  post.status = 'published';
  await post.save();
  expect(post.publishedAt.getTime()).toBeGreaterThanOrEqual(firstPublishedAt.getTime());
});

test('all model indexes are present in the in-memory replica set', async () => {
  const [users, categories, posts, likes, comments] = await Promise.all([
    User.collection.indexes(), Category.collection.indexes(), Post.collection.indexes(), Like.collection.indexes(), Comment.collection.indexes(),
  ]);
  expect(users.map((index) => index.name)).toContain('user_email_unique');
  expect(categories.map((index) => index.name)).toContain('category_slug_unique');
  expect(posts.map((index) => index.name)).toEqual(expect.arrayContaining([
    'post_slug_unique', 'post_status_publishedAt', 'post_category_status_publishedAt',
    'post_featured_status_publishedAt', 'post_text_search', 'post_popularity',
  ]));
  expect(likes.map((index) => index.name)).toEqual(expect.arrayContaining(['like_user_post_unique', 'like_post']));
  expect(comments.map((index) => index.name)).toContain('comment_post_createdAt');
});
