const mongoose = require('mongoose');
const { loadEnvironment } = require('../config/env');
const User = require('../models/user.model');
const Category = require('../models/category.model');
const Post = require('../models/post.model');
const Like = require('../models/like.model');
const Comment = require('../models/comment.model');

async function buildIndexes() {
  try {
    const env = loadEnvironment();
    mongoose.set('autoIndex', false);
    await mongoose.connect(env.MONGODB_URI);
    console.log(`Database: ${mongoose.connection.name}`);
    if (mongoose.connection.name !== 'bizagist') {
      throw new Error('The configured database name must be bizagist.');
    }

    for (const model of [User, Category, Post, Like, Comment]) {
      try {
        await model.syncIndexes();
        console.log(`${model.modelName}: success`);
      } catch (error) {
        console.error(`${model.modelName}: failure`);
        process.exitCode = 1;
      }
    }
  } catch (error) {
    if (error.code === 'MISSING_ENV') {
      console.error(error.message);
    } else {
      console.error('Database index build failed.');
    }
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

if (require.main === module) buildIndexes();

module.exports = { buildIndexes };
