const mongoose = require('mongoose');
const { loadEnvironment } = require('../config/env');
const Like = require('../models/like.model');
const Post = require('../models/post.model');

async function inspectCounters({ postModel = Post, likeModel = Like, databaseName, fix = false }) {
  if (databaseName !== 'bizagist') throw new Error('The configured database name must be bizagist.');

  const mismatches = [];
  let checked = 0;
  const repair = async (session = null) => {
    const aggregate = likeModel.aggregate([
      { $group: { _id: '$post', actual: { $sum: 1 } } },
    ]);
    if (session) aggregate.session(session);
    const counts = new Map((await aggregate).map((row) => [String(row._id), row.actual]));
    let postsQuery = postModel.find({}).select('_id slug likeCount');
    if (session) postsQuery = postsQuery.session(session);
    const posts = await postsQuery.lean();
    checked = posts.length;
    for (const post of posts) {
      const actual = counts.get(String(post._id)) || 0;
      if (actual === post.likeCount) continue;
      const mismatch = { slug: post.slug, difference: actual - post.likeCount, stored: post.likeCount, actual };
      mismatches.push(mismatch);
      if (fix) {
        await postModel.updateOne(
          { _id: post._id, likeCount: post.likeCount },
          { $set: { likeCount: actual } },
          session ? { session } : {},
        );
      }
    }
  };

  if (fix) {
    const session = await mongoose.startSession();
    try { await session.withTransaction(async () => { mismatches.length = 0; await repair(session); }); }
    finally { await session.endSession(); }
  } else {
    await repair();
  }

  return { checked, mismatches, fixed: fix ? mismatches.length : 0 };
}

async function runReconcile({ fix = process.argv.includes('--fix') } = {}) {
  try {
    const env = loadEnvironment();
    mongoose.set('autoIndex', false);
    await mongoose.connect(env.MONGODB_URI);
    const databaseName = mongoose.connection.name;
    console.log(`Database: ${databaseName}`);
    if (databaseName !== 'bizagist') throw new Error('The configured database name must be bizagist.');
    const result = await inspectCounters({ databaseName, fix });
    for (const mismatch of result.mismatches) {
      const sign = mismatch.difference > 0 ? '+' : '';
      console.log(`${mismatch.slug}: difference ${sign}${mismatch.difference}`);
    }
    console.log(`Posts checked: ${result.checked}`);
    console.log(`Mismatches: ${result.mismatches.length}`);
    if (fix) console.log(`Counters fixed: ${result.fixed}`);
  } catch (error) {
    console.error(error.code === 'MISSING_ENV' ? error.message : 'Like reconciliation failed.');
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

if (require.main === module) runReconcile();

module.exports = { inspectCounters, runReconcile };
