import { MongoClient } from 'mongodb';
import { existsSync } from 'node:fs';
import { localMongo } from '../server/src/database.js';
let client, mongo;
try {
  if (existsSync('.env')) process.loadEnvFile();
  const uri = process.env.MONGODB_URI === 'automatic' ? '' : process.env.MONGODB_URI;
  if (!uri) mongo = await localMongo(true);
  client = await MongoClient.connect(uri || mongo.uri, { serverSelectionTimeoutMS: 8000 });
  const { setName, msg } = await client.db().admin().command({ hello: 1 });
  if (!setName && msg !== 'isdbgrid') throw Error('standalone');
  await client.db().command({ ping: 1 });
  console.log(
    'MongoDB reachable. Replica-set or router detected. Confirm read/write roles before startup.'
  );
  if (!uri) console.log('Automatic mode tested using a temporary replica set.');
} catch (e) {
  console.error(
    e.message === 'standalone'
      ? 'Standalone server detected. Configure a replica set for transactions.'
      : 'Connection unavailable. Check URI encoding, IP access, authentication and TLS.'
  );
  process.exitCode = 1;
} finally {
  await client?.close();
  await mongo?.stop();
}
