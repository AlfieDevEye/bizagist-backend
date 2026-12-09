const mongoose = require('mongoose');
const { loadEnvironment } = require('../config/env');
const Category = require('../models/category.model');
const Post = require('../models/post.model');

const EXPECTED_DATABASE = 'bizagist';
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function parseArgs(argv) {
  const parsed = { apply: false };
  for (let index = 0; index < argv.length; index += 1) {
    const key = argv[index];
    if (key === '--apply') {
      parsed.apply = true;
      continue;
    }
    if (!['--from', '--to', '--slug'].includes(key)) throw new Error(`Unknown argument: ${key}`);
    const value = argv[index + 1];
    if (!value || value.startsWith('--')) throw new Error(`Missing value for ${key}.`);
    parsed[key.slice(2)] = value.trim().toLowerCase();
    index += 1;
  }

  if (!parsed.from || !parsed.to) throw new Error('Provide --from and --to category slugs.');
  parsed.slug = parsed.slug || parsed.to;
  for (const field of ['from', 'to', 'slug']) {
    if (!SLUG_PATTERN.test(parsed[field])) throw new Error(`Invalid ${field} slug.`);
  }
  if (parsed.from === parsed.to) throw new Error('Source and target must be different categories.');
  return parsed;
}

function withSession(query, session) {
  return session ? query.session(session) : query;
}

async function categoryBySlug(categoryModel, slug, session) {
  const query = categoryModel.findOne({ slug }).select('_id name slug seeded');
  return withSession(query, session).lean();
}

async function postCount(postModel, categoryId, session) {
  return postModel.countDocuments({ category: categoryId }, session ? { session } : {});
}

async function buildMergePlan({ from, to, slug }, {
  categoryModel = Category,
  postModel = Post,
  session = null,
} = {}) {
  const source = await categoryBySlug(categoryModel, from, session);
  const target = await categoryBySlug(categoryModel, to, session);

  // After a successful merge, the old source slug is the survivor's requested
  // slug and the old target slug no longer exists. Treat that exact state as a
  // completed operation so rerunning the same command is harmless.
  if (source && !target && source.slug === slug) {
    const count = await postCount(postModel, source._id, session);
    return { alreadyMerged: true, source: null, target: source, sourceCount: 0, targetCount: count, postsToMove: 0, slugChange: false };
  }

  if (!source) throw new Error(`Source category not found: ${from}.`);
  if (!target) throw new Error(`Target category not found: ${to}.`);
  if (String(source._id) === String(target._id)) throw new Error('Source and target resolve to the same category.');

  const takenQuery = categoryModel.exists({ slug, _id: { $nin: [source._id, target._id] } });
  const taken = await withSession(takenQuery, session);
  if (taken) throw new Error(`Requested slug is already used by another category: ${slug}.`);

  const [sourceCount, targetCount] = await Promise.all([
    postCount(postModel, source._id, session),
    postCount(postModel, target._id, session),
  ]);
  return {
    alreadyMerged: false,
    source,
    target,
    sourceCount,
    targetCount,
    postsToMove: sourceCount,
    slugChange: target.slug !== slug,
  };
}

async function mergeCategories(args, {
  categoryModel = Category,
  postModel = Post,
  startSession = () => mongoose.startSession(),
} = {}) {
  if (args.from === args.to) throw new Error('Source and target must be different categories.');
  const plan = await buildMergePlan(args, { categoryModel, postModel });
  if (plan.alreadyMerged || !args.apply) return { ...plan, applied: false, postsMoved: 0, sourceDeleted: 0 };

  const session = await startSession();
  let result;
  try {
    await session.withTransaction(async () => {
      const current = await buildMergePlan(args, { categoryModel, postModel, session });
      if (current.alreadyMerged) {
        result = { ...current, applied: false, postsMoved: 0, sourceDeleted: 0 };
        return;
      }

      const moved = await postModel.updateMany(
        { category: current.source._id },
        { $set: { category: current.target._id } },
        { session },
      );
      const deleted = await categoryModel.deleteOne({ _id: current.source._id }, { session });
      if (deleted.deletedCount !== 1) throw new Error('Source category changed during merge; transaction cancelled.');

      if (current.slugChange) {
        await categoryModel.updateOne(
          { _id: current.target._id },
          { $set: { slug: args.slug } },
          { session, runValidators: true },
        );
      }
      result = { ...current, applied: true, postsMoved: moved.modifiedCount, sourceDeleted: deleted.deletedCount };
    });
  } finally {
    await session.endSession();
  }
  return result;
}

function printPlan(plan, args) {
  if (plan.alreadyMerged) {
    console.log(`Already merged: name=${JSON.stringify(plan.target.name)} slug=${plan.target.slug} id=${plan.target._id} seeded=${plan.target.seeded} posts=${plan.targetCount}`);
    console.log('Posts to move: 0');
    console.log('Target slug change: no');
    return;
  }
  console.log(`From: name=${JSON.stringify(plan.source.name)} slug=${plan.source.slug} id=${plan.source._id} seeded=${plan.source.seeded} posts=${plan.sourceCount}`);
  console.log(`To: name=${JSON.stringify(plan.target.name)} slug=${plan.target.slug} id=${plan.target._id} seeded=${plan.target.seeded} posts=${plan.targetCount}`);
  console.log(`Posts to move: ${plan.postsToMove}`);
  console.log(`Target slug change: ${plan.slugChange ? `${plan.target.slug} -> ${args.slug}` : 'no'}`);
}

async function runMergeCategories(argv = process.argv.slice(2)) {
  let connected = false;
  try {
    const args = parseArgs(argv);
    const env = loadEnvironment();
    mongoose.set('autoIndex', false);
    await mongoose.connect(env.MONGODB_URI);
    connected = true;
    console.log(`Database: ${mongoose.connection.name}`);
    if (mongoose.connection.name !== EXPECTED_DATABASE) throw new Error('The connected database must be bizagist; no changes were made.');

    const result = await mergeCategories(args);
    printPlan(result, args);
    if (args.apply) {
      if (result.applied) {
        console.log(`Posts moved: ${result.postsMoved}`);
        console.log(`Source categories deleted: ${result.sourceDeleted}`);
      } else {
        console.log('No changes made.');
      }
    } else if (result.alreadyMerged) {
      console.log('Dry run: no changes made.');
    } else {
      console.log('Dry run: no changes made.');
    }
  } catch (error) {
    if (error.code === 'MISSING_ENV') console.error(error.message);
    else console.error(`Category merge stopped: ${error.message || 'operation failed'} No changes were made.`);
    process.exitCode = 1;
  } finally {
    if (connected) await mongoose.disconnect();
  }
}

if (require.main === module) runMergeCategories();

module.exports = { EXPECTED_DATABASE, parseArgs, buildMergePlan, mergeCategories, runMergeCategories };
