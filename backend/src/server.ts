import { app } from './app.js';
import { getConfig } from './config.js';
import { connectToDatabase, disconnectFromDatabase } from './database.js';

const config = getConfig();

await connectToDatabase(config.mongoUri);
const server = app.listen(config.port, () => {
  console.info(`EstateHub API listening on port ${config.port}.`);
});

async function shutdown(): Promise<void> {
  server.close(async () => {
    await disconnectFromDatabase();
    process.exit(0);
  });
}

process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
