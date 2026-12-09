const Category = require('../models/category.model');
const User = require('../models/user.model');
const Post = require('../models/post.model');
const { parseArgs, mergeCategories } = require('../scripts/mergeCategories');
require('./mongo.setup');

const args = (apply = false) => ({ from: 'football', to: 'football-2', slug: 'football', apply });

async function createPair() {
  const author = await User.create({ name: 'Merge Test Admin', email: 'category-merge@example.com', password: 'test-hash', role: 'admin' });
  const source = await Category.create({ name: 'Football', slug: 'football', group: 'sport', seeded: false });
  const target = await Category.create({ name: 'Football', slug: 'football-2', description: 'Seeded football desk', group: 'sport', seeded: true });
  const sourcePost = await Post.create({ title: 'Source category post', slug: 'source-category-post', excerpt: 'Source excerpt', content: 'Source content', author: author._id, category: source._id, status: 'published' });
  const targetPost = await Post.create({ title: 'Target category post', slug: 'target-category-post', excerpt: 'Target excerpt', content: 'Target content', author: author._id, category: target._id, status: 'published' });
  return { source, target, sourcePost, targetPost };
}

test('merge dry run reports counts and changes nothing', async () => {
  const { source, target, sourcePost } = await createPair();
  const plan = await mergeCategories(args(false));
  expect(plan).toMatchObject({ applied: false, postsToMove: 1, sourceCount: 1, targetCount: 1, slugChange: true });
  expect(await Category.exists({ _id: source._id })).not.toBeNull();
  expect((await Post.findById(sourcePost._id)).category.toString()).toBe(source._id.toString());
  expect(await Category.exists({ _id: target._id })).not.toBeNull();
});

test('apply moves posts, deletes source, renames target, and preserves its seeded flag', async () => {
  const { source, target, sourcePost, targetPost } = await createPair();
  const result = await mergeCategories(args(true));
  expect(result).toMatchObject({ applied: true, postsMoved: 1, sourceDeleted: 1, slugChange: true });
  expect(await Category.exists({ _id: source._id })).toBeNull();
  const survivor = await Category.findById(target._id);
  expect(survivor).toMatchObject({ slug: 'football', seeded: true, description: 'Seeded football desk' });
  expect((await Post.findById(sourcePost._id)).category.toString()).toBe(target._id.toString());
  expect((await Post.findById(targetPost._id)).category.toString()).toBe(target._id.toString());
});

test('a second apply run reports already merged and changes nothing', async () => {
  const { sourcePost, target } = await createPair();
  await mergeCategories(args(true));
  const result = await mergeCategories(args(true));
  expect(result).toMatchObject({ alreadyMerged: true, applied: false, postsToMove: 0, postsMoved: 0 });
  expect(await Category.countDocuments({ slug: 'football' })).toBe(1);
  expect((await Post.findById(sourcePost._id)).category.toString()).toBe(target._id.toString());
});

test('merge refuses same categories, missing categories, and a slug taken by a third category', async () => {
  const { source } = await createPair();
  await expect(mergeCategories({ from: 'football', to: 'football', slug: 'football', apply: true })).rejects.toThrow('different categories');
  await expect(mergeCategories({ from: 'missing', to: 'football-2', slug: 'missing', apply: true })).rejects.toThrow('Source category not found');

  await Category.create({ name: 'Football Archive', slug: 'football-archive', group: 'sport' });
  await expect(mergeCategories({ from: 'football', to: 'football-2', slug: 'football-archive', apply: true })).rejects.toThrow('already used by another category');
  expect(await Category.exists({ _id: source._id })).not.toBeNull();
});

test('argument parser requires distinct source and target slugs', () => {
  expect(parseArgs(['--from', 'football', '--to', 'football-2', '--slug', 'football'])).toEqual({ from: 'football', to: 'football-2', slug: 'football', apply: false });
  expect(() => parseArgs(['--from', 'football', '--to', 'football'])).toThrow('different categories');
});
