const crypto = require('node:crypto');
const mongoose = require('mongoose');
const Post = require('../models/post.model');
const { loadEnvironment } = require('../config/env');
const { slugify } = require('../utils/slug');
const { calculateReadTime } = require('../utils/read-time');
const { articles } = require('./seedContent');
const { previousContentHashes } = require('./seed-data/previous-content-hashes');

const EXPECTED_DATABASE = 'bizagist';
const CREDIT_SUFFIX = /(\r?\n\r?\nImage: [^\r\n]*, via Pixabay)$/u;

function hashContent(content) {
  return crypto.createHash('sha256').update(content, 'utf8').digest('hex');
}

function countMarkdownWords(content) {
  return String(content || '')
    .replace(/^#{1,6}[ \t]+/gmu, '')
    .trim()
    .split(/\s+/u)
    .filter(Boolean)
    .length;
}

function separateCredit(content) {
  const match = content.match(CREDIT_SUFFIX);
  if (!match) return { body: content, creditSuffix: '' };
  return {
    body: content.slice(0, -match[1].length),
    creditSuffix: match[1],
  };
}

async function refreshSeedContent({
  databaseName = mongoose.connection.name,
  postModel = Post,
  seedArticles = articles,
  previousHashes = previousContentHashes,
  apply = false,
} = {}) {
  if (databaseName !== EXPECTED_DATABASE) {
    const error = new Error('The connected database must be bizagist.');
    error.code = 'WRONG_DATABASE';
    throw error;
  }

  const result = {
    checked: 0,
    wouldUpdate: 0,
    updated: 0,
    unchanged: 0,
    skippedEdited: 0,
    skippedRace: 0,
    missing: 0,
    records: [],
  };

  for (const article of seedArticles) {
    const slug = slugify(article.title, 200);
    result.checked += 1;
    const post = await postModel.findOne({ slug, seeded: true }).select('_id content').lean();
    if (!post) {
      result.missing += 1;
      result.records.push({ slug, wordCount: 0, status: 'missing' });
      continue;
    }

    const { body: currentBody, creditSuffix } = separateCredit(String(post.content || ''));
    const wordCount = countMarkdownWords(article.content);
    if (currentBody === article.content) {
      result.unchanged += 1;
      result.records.push({ slug, wordCount, status: 'unchanged' });
      continue;
    }

    if (!previousHashes[slug] || hashContent(currentBody) !== previousHashes[slug]) {
      result.skippedEdited += 1;
      result.records.push({
        slug,
        wordCount: countMarkdownWords(currentBody),
        status: 'skipped-edited',
      });
      continue;
    }

    result.wouldUpdate += 1;
    if (!apply) {
      result.records.push({ slug, wordCount, status: 'would-update' });
      continue;
    }

    const content = `${article.content}${creditSuffix}`;
    const update = await postModel.updateOne(
      { _id: post._id, slug, seeded: true, content: post.content },
      { $set: { content, readTimeMinutes: calculateReadTime(content) } },
    );
    if (update.matchedCount > 0) {
      result.updated += 1;
      result.records.push({ slug, wordCount, status: 'updated' });
    } else {
      result.skippedRace += 1;
      result.records.push({ slug, wordCount, status: 'skipped-race' });
    }
  }

  return result;
}

function printCounts(result) {
  console.log(
    `Seed content refresh: checked=${result.checked}, would update=${result.wouldUpdate}, updated=${result.updated}, unchanged=${result.unchanged}, edited skipped=${result.skippedEdited}, concurrent changes skipped=${result.skippedRace}, missing=${result.missing}.`,
  );
}

async function runSeedContentRefresh(apply = process.argv.includes('--apply')) {
  try {
    const env = loadEnvironment();
    await mongoose.connect(env.MONGODB_URI);
    if (mongoose.connection.name !== EXPECTED_DATABASE) {
      console.error('Seed content refresh stopped: the connected database must be bizagist; no changes made.');
      process.exitCode = 1;
      return;
    }

    const result = await refreshSeedContent({ databaseName: mongoose.connection.name, apply });
    if (!apply) {
      for (const record of result.records) {
        const status = record.status === 'skipped-edited' ? ' skipped-edited' : '';
        console.log(`${record.slug} ${record.wordCount}${status}`);
      }
    }
    printCounts(result);
  } catch (error) {
    if (error.code === 'MISSING_ENV') console.error(error.message);
    else if (error.code === 'WRONG_DATABASE') console.error('Seed content refresh stopped: the connected database must be bizagist; no changes made.');
    else console.error('Seed content refresh failed; no connection details or post data were printed.');
    process.exitCode = 1;
  } finally {
    if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
  }
}

if (require.main === module) runSeedContentRefresh();

module.exports = {
  EXPECTED_DATABASE,
  hashContent,
  countMarkdownWords,
  separateCredit,
  refreshSeedContent,
  runSeedContentRefresh,
};
