const mongoose = require('mongoose');
const os = require('node:os');
const { MongoMemoryReplSet } = require('mongodb-memory-server');

let replicaSet;

beforeAll(async () => {
  replicaSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
}, 60000);

beforeAll(async () => {
  // Node driver's lazy OS adapter fails to initialize through Jest's CommonJS sandbox.
  await mongoose.connect(replicaSet.getUri(), {
    dbName: 'bizagist',
    autoIndex: true,
    serverSelectionTimeoutMS: 5000,
    runtimeAdapters: { os },
  });
  await Promise.all(Object.values(mongoose.models).map((model) => model.init()));
}, 10000);

afterEach(async () => {
  for (const collection of Object.values(mongoose.connection.collections)) {
    await collection.deleteMany({});
  }
}, 30000);

afterAll(async () => {
  await mongoose.disconnect();
  await replicaSet?.stop();
}, 30000);
