process.env.CLOUDINARY_CLOUD_NAME = 'seed-test-cloud';

const {
  CACHE_TTL_MS,
  MAX_IMAGE_BYTES,
  appendCredit,
  findSeededPostsNeedingCovers,
  seedImages,
} = require('../scripts/seedImages');
const { imageGroups } = require('../scripts/seed-data/image-groups');
const User = require('../models/user.model');
const Category = require('../models/category.model');
const Post = require('../models/post.model');
require('./mongo.setup');

const group = imageGroups.find((item) => item.key === 'football');
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const imageUrl = (name) => `https://res.cloudinary.com/seed-test-cloud/image/upload/v123/bizagist/posts/${name}.png`;

function createPost(slug, overrides = {}) {
  return {
    _id: slug,
    slug,
    seeded: true,
    featured: false,
    publishedAt: new Date('2026-01-01T00:00:00.000Z'),
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    category: { slug: 'football' },
    content: 'Editorial copy.',
    coverImage: null,
    ...overrides,
  };
}

function createPostModel(posts) {
  const query = {
    sort: jest.fn().mockReturnThis(),
    populate: jest.fn().mockReturnThis(),
    lean: jest.fn().mockResolvedValue(posts),
  };
  const model = {
    find: jest.fn(() => query),
    updateOne: jest.fn(async (filter, update) => {
      const post = posts.find((item) => (
        String(item._id) === String(filter._id)
        && item.seeded
        && !item.coverImage
        && item.content === filter.content
      ));
      if (!post) return { matchedCount: 0 };
      Object.assign(post, update.$set);
      return { matchedCount: 1 };
    }),
    exists: jest.fn().mockResolvedValue(false),
  };
  return { model, query };
}

function makeHit(id, overrides = {}) {
  return {
    id,
    user: 'PhotoContributor',
    tags: 'sports, equipment',
    largeImageURL: `https://cdn.pixabay.com/photo/${id}.jpg`,
    ...overrides,
  };
}

function setup({ posts = [createPost('football-story')], hits = [makeHit(1)], onDownload } = {}) {
  const { model: postModel, query } = createPostModel(posts);
  const cache = { version: 1, searches: {}, usedImageIds: [] };
  const cacheStore = {
    load: jest.fn(async () => cache),
    save: jest.fn(async () => {}),
  };
  const fetchImpl = jest.fn(async (url) => {
    if (String(url).startsWith('https://pixabay.com/api/')) {
      return new Response(JSON.stringify({ hits }), { status: 200 });
    }
    return onDownload ? onDownload(url) : new Response(PNG, { status: 200 });
  });
  let uploadedCount = 0;
  const uploadBuffer = jest.fn(async () => {
    uploadedCount += 1;
    return {
      url: imageUrl(`image-${uploadedCount}`),
      publicId: `bizagist/posts/image-${uploadedCount}`,
      width: 1200,
      height: 675,
    };
  });
  const cloudinaryClient = { uploader: { destroy: jest.fn().mockResolvedValue({ result: 'ok' }) } };
  const wait = jest.fn(async () => {});

  return {
    cache,
    cacheStore,
    cloudinaryClient,
    fetchImpl,
    model: postModel,
    query,
    uploadBuffer,
    wait,
    run: (options = {}) => seedImages({
      databaseName: 'bizagist',
      apiKey: 'test-pixabay-key',
      cloudName: 'seed-test-cloud',
      cloudinaryClient,
      postModel,
      fetchImpl,
      uploadBuffer,
      cacheStore,
      now: () => 10_000,
      wait,
      ...options,
    }),
  };
}

test('a fresh cached Pixabay search is used without repeating the search request', async () => {
  const context = setup();
  context.cache.searches[group.key] = {
    query: group.query,
    cachedAt: 10_000 - 1000,
    response: { hits: [makeHit(1)] },
  };

  const stats = await context.run();

  expect(stats.postsCovered).toBe(1);
  expect(context.fetchImpl).toHaveBeenCalledTimes(1);
  expect(String(context.fetchImpl.mock.calls[0][0])).toContain('cdn.pixabay.com');
});

test('an image id is assigned at most once across posts', async () => {
  const context = setup({
    posts: [createPost('story-one'), createPost('story-two')],
    hits: [makeHit(21)],
  });

  const stats = await context.run();

  expect(stats.postsCovered).toBe(1);
  expect(stats.noImagePosts).toEqual(['story-two']);
  expect(context.uploadBuffer).toHaveBeenCalledTimes(1);
  expect(context.cache.usedImageIds).toEqual(['21']);
  expect(context.fetchImpl.mock.calls.filter(([url]) => String(url).startsWith('https://pixabay.com/api/'))).toHaveLength(1);
});

test('multiple groups for a category are selected in order across its posts', async () => {
  const context = setup({
    posts: [
      createPost('business-one', { category: { slug: 'business' } }),
      createPost('business-two', { category: { slug: 'business' } }),
    ],
    hits: [makeHit(31), makeHit(32)],
  });
  const groups = [
    { key: 'business-desk', categories: ['business'], query: 'calculator notebook desk', alt: 'A desk.' },
    { key: 'business-market', categories: ['business'], query: 'market stall produce', alt: 'A market.' },
  ];

  const stats = await context.run({ groups });
  const searches = context.fetchImpl.mock.calls
    .map(([url]) => String(url))
    .filter((url) => url.startsWith('https://pixabay.com/api/'))
    .map((url) => new URL(url).searchParams.get('q'));

  expect(stats.postsCovered).toBe(2);
  expect(searches).toEqual(['calculator notebook desk', 'market stall produce']);
});

test('oversize and unsupported image bytes are skipped before upload', async () => {
  const downloads = [
    Buffer.alloc(MAX_IMAGE_BYTES + 1),
    Buffer.from('not an image'),
    PNG,
  ];
  let downloadIndex = 0;
  const context = setup({
    hits: [makeHit(1), makeHit(2), makeHit(3)],
    onDownload: async () => new Response(downloads[downloadIndex++], { status: 200 }),
  });

  const stats = await context.run();

  expect(stats.postsCovered).toBe(1);
  expect(stats.skippedInvalidImages).toBe(2);
  expect(context.uploadBuffer).toHaveBeenCalledTimes(1);
});

test('HTTP 429 stops the run and returns a report without uploading', async () => {
  const context = setup({
    onDownload: async () => new Response(null, { status: 429 }),
  });

  const stats = await context.run();

  expect(stats.rateLimited).toBe(true);
  expect(stats.unprocessedPosts).toBe(1);
  expect(stats.postsCovered).toBe(0);
  expect(context.uploadBuffer).not.toHaveBeenCalled();
});

test('results with people-related tags are skipped', async () => {
  const context = setup({
    hits: [makeHit(1, { tags: 'sports, young man' }), makeHit(2)],
  });

  const stats = await context.run();

  expect(stats.skippedPeople).toBe(1);
  expect(stats.postsCovered).toBe(1);
  expect(context.fetchImpl.mock.calls.some(([url]) => String(url).includes('/photo/1.jpg'))).toBe(false);
});

test('existing covers and non-seeded posts are not modified', async () => {
  const context = setup({
    posts: [
      createPost('covered-story', { coverImage: 'https://existing.example/cover.jpg' }),
      createPost('regular-story', { seeded: false }),
    ],
  });

  const stats = await context.run();

  expect(context.model.find).toHaveBeenCalledWith({ seeded: true, coverImage: { $in: [null, ''] } });
  expect(stats.skippedExisting).toBe(1);
  expect(stats.skippedNonSeeded).toBe(1);
  expect(context.model.updateOne).not.toHaveBeenCalled();
  expect(context.uploadBuffer).not.toHaveBeenCalled();
});

test('credits are appended once and a rerun uploads nothing new', async () => {
  const post = createPost('credited-story');
  const context = setup({ posts: [post], hits: [makeHit(41, { user: 'Photo Contributor' })] });

  const firstRun = await context.run();
  const secondRun = await context.run();
  const credit = 'Image: Photo Contributor, via Pixabay';

  expect(firstRun.postsCovered).toBe(1);
  expect(secondRun.skippedExisting).toBe(1);
  expect(context.uploadBuffer).toHaveBeenCalledTimes(1);
  expect(post.content.split(credit)).toHaveLength(2);
  expect(post.content).toContain(`Editorial copy.\n\n${credit}`);
  expect(appendCredit(post.content, credit).split(credit)).toHaveLength(2);
});

test('a search cache expires after twenty-four hours', async () => {
  const context = setup();
  context.cache.searches[group.key] = {
    query: group.query,
    cachedAt: 10_000 - CACHE_TTL_MS,
    response: { hits: [makeHit(1)] },
  };

  await context.run();

  expect(context.fetchImpl.mock.calls.some(([url]) => String(url).startsWith('https://pixabay.com/api/'))).toBe(true);
});

test('wrong database is rejected before cache or posts are accessed', async () => {
  const context = setup();

  await expect(context.run({ databaseName: 'other' })).rejects.toMatchObject({ code: 'WRONG_DATABASE' });
  expect(context.cacheStore.load).not.toHaveBeenCalled();
  expect(context.model.find).not.toHaveBeenCalled();
  expect(context.fetchImpl).not.toHaveBeenCalled();
});

test('Pixabay HTTP failures identify the search stage without provider details', async () => {
  const context = setup();
  context.fetchImpl.mockResolvedValue(new Response('provider message with private details', { status: 503 }));

  await expect(context.run()).rejects.toMatchObject({
    stage: 'PIXABAY_SEARCH',
    reason: 'HTTP 503',
  });
});

test('cache read failures identify CACHE_IO without exposing the underlying error', async () => {
  const context = setup();
  context.cacheStore.load.mockRejectedValue(new Error('https://private.example/?key=secret'));

  await expect(context.run()).rejects.toMatchObject({
    stage: 'CACHE_IO',
    reason: 'read failed',
    code: 'IMAGE_CACHE_READ_FAILED',
  });
});

test('no uncovered posts and unmatched categories are reported without failing', async () => {
  const log = jest.spyOn(console, 'log').mockImplementation(() => {});
  const emptyContext = setup({ posts: [] });
  const unmatchedContext = setup({
    posts: [createPost('other-category-story', { category: { slug: 'unmapped' } })],
  });

  try {
    const emptyStats = await emptyContext.run();
    const unmatchedStats = await unmatchedContext.run();

    expect(emptyStats.postsNeedingCovers).toBe(0);
    expect(unmatchedStats.postsCovered).toBe(0);
    expect(unmatchedContext.fetchImpl).not.toHaveBeenCalled();
    expect(log).toHaveBeenCalledWith('No seeded posts need covers.');
    expect(log).toHaveBeenCalledWith('No image groups match the categories of the uncovered seeded posts.');
  } finally {
    log.mockRestore();
  }
});

test('real FIND_POSTS query sorts uncovered seeded posts and populates their category', async () => {
  const author = await User.create({
    name: 'Image Seed Test',
    email: 'image-seed-query@example.com',
    password: 'test-hash',
  });
  const category = await Category.create({ name: 'Football', slug: 'football', group: 'sport' });
  const cloudinaryCover = 'https://res.cloudinary.com/seed-test-cloud/image/upload/v123/bizagist/posts/covered.png';
  const fixtures = [
    { slug: 'covered-newest', featured: false, coverImage: cloudinaryCover, publishedAt: new Date('2026-03-03T00:00:00.000Z') },
    { slug: 'featured-oldest', featured: true, publishedAt: new Date('2026-01-01T00:00:00.000Z') },
    { slug: 'newest-uncovered', featured: false, publishedAt: new Date('2026-03-02T00:00:00.000Z') },
    { slug: 'older-uncovered', featured: false, publishedAt: new Date('2026-02-01T00:00:00.000Z') },
  ];

  for (const fixture of fixtures) {
    const post = await Post.create({
      title: fixture.slug,
      slug: fixture.slug,
      excerpt: 'A short summary',
      content: 'Editorial copy.',
      author: author._id,
      category: category._id,
      seeded: true,
      featured: fixture.featured,
      status: 'draft',
      coverImage: fixture.coverImage,
      coverImageAlt: fixture.coverImage ? 'A football stadium' : undefined,
    });
    await Post.collection.updateOne(
      { _id: post._id },
      { $set: { publishedAt: fixture.publishedAt } },
    );
  }

  const posts = await findSeededPostsNeedingCovers();

  expect(posts.map((post) => post.slug)).toEqual([
    'featured-oldest',
    'newest-uncovered',
    'older-uncovered',
  ]);
  expect(posts.every((post) => post.category.slug === 'football')).toBe(true);
});

test('real seed save stores a versioned Cloudinary cover, derived public id, alt, and one credit', async () => {
  const author = await User.create({
    name: 'Image Seed Save Test',
    email: 'image-seed-save@example.com',
    password: 'test-hash',
  });
  const category = await Category.create({ name: 'Football', slug: 'football', group: 'sport' });
  const post = await Post.create({
    title: 'Seed save story',
    slug: 'seed-save-story',
    excerpt: 'A short summary',
    content: 'Editorial copy.',
    author: author._id,
    category: category._id,
    seeded: true,
    status: 'published',
  });
  const uploadUrl = 'https://res.cloudinary.com/seed-test-cloud/image/upload/v1740000000/bizagist/posts/real-test-image.png';
  const credit = 'Image: PhotoContributor, via Pixabay';
  const cache = { version: 1, searches: {}, usedImageIds: [] };
  const cacheStore = {
    load: jest.fn(async () => cache),
    save: jest.fn(async () => {}),
  };
  const fetchImpl = jest.fn(async (url) => {
    if (String(url).startsWith('https://pixabay.com/api/')) {
      return new Response(JSON.stringify({ hits: [makeHit(821)] }), { status: 200 });
    }
    return new Response(PNG, { status: 200 });
  });
  const uploadBuffer = jest.fn().mockResolvedValue({
    url: uploadUrl,
    publicId: 'bizagist/posts/real-test-image',
  });
  const cloudinaryClient = { uploader: { destroy: jest.fn().mockResolvedValue({ result: 'ok' }) } };

  const stats = await seedImages({
    databaseName: 'bizagist',
    postModel: Post,
    groups: [group],
    apiKey: 'test-pixabay-key',
    cloudName: 'seed-test-cloud',
    cloudinaryClient,
    fetchImpl,
    uploadBuffer,
    cacheStore,
    now: () => 10_000,
    wait: jest.fn(async () => {}),
  });
  const savedPost = await Post.findById(post._id).select('+coverImagePublicId');

  expect(stats.postsCovered).toBe(1);
  expect(savedPost.coverImage).toBe(uploadUrl);
  expect(savedPost.coverImagePublicId).toBe('bizagist/posts/real-test-image');
  expect(savedPost.coverImageAlt).toBe(group.alt);
  expect(savedPost.content.split(credit)).toHaveLength(2);
  expect(savedPost.content).toContain(`Editorial copy.\n\n${credit}`);
});

test('a failed Mongoose save deletes the uploaded asset and reports only its validation field', async () => {
  const author = await User.create({
    name: 'Image Seed Failure Test',
    email: 'image-seed-failure@example.com',
    password: 'test-hash',
  });
  const category = await Category.create({ name: 'Football', slug: 'football', group: 'sport' });
  const post = await Post.create({
    title: 'Seed failure story',
    slug: 'seed-failure-story',
    excerpt: 'A short summary',
    content: 'Editorial copy.',
    author: author._id,
    category: category._id,
    seeded: true,
    status: 'published',
  });
  const publicId = 'bizagist/posts/failure-test-image';
  const uploadUrl = `https://res.cloudinary.com/seed-test-cloud/image/upload/v1740000000/${publicId}.png`;
  const cache = { version: 1, searches: {}, usedImageIds: [] };
  const cacheStore = { load: jest.fn(async () => cache), save: jest.fn(async () => {}) };
  const fetchImpl = jest.fn(async (url) => (
    String(url).startsWith('https://pixabay.com/api/')
      ? new Response(JSON.stringify({ hits: [makeHit(822)] }), { status: 200 })
      : new Response(PNG, { status: 200 })
  ));
  const cloudinaryClient = { uploader: { destroy: jest.fn().mockResolvedValue({ result: 'ok' }) } };
  const originalUpdateOne = Post.updateOne.bind(Post);
  const updateOne = jest.spyOn(Post, 'updateOne').mockImplementation((filter, update, options) => (
    originalUpdateOne(filter, {
      ...update,
      $set: { ...update.$set, coverImage: 'https://example.com/not-cloudinary.png' },
    }, options)
  ));

  try {
    await expect(seedImages({
      databaseName: 'bizagist',
      postModel: Post,
      groups: [group],
      apiKey: 'test-pixabay-key',
      cloudName: 'seed-test-cloud',
      cloudinaryClient,
      fetchImpl,
      uploadBuffer: jest.fn().mockResolvedValue({ url: uploadUrl, publicId }),
      cacheStore,
      now: () => 10_000,
      wait: jest.fn(async () => {}),
    })).rejects.toMatchObject({
      stage: 'POST_SAVE',
      reason: 'ValidationError fields=coverImage',
    });

    expect(cloudinaryClient.uploader.destroy).toHaveBeenCalledWith(
      publicId,
      { resource_type: 'image', invalidate: true },
    );
    expect((await Post.findById(post._id)).coverImage).toBeFalsy();
  } finally {
    updateOne.mockRestore();
  }
});
