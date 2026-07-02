import { config } from './config';
import { startGRPCServer } from './grpc';
import { startWebhookServer } from './webhook-server';
import { startRetryWorker } from './workers/retry';
import logger from './utils/logger';
import pool from './utils/db';
import redis from './utils/redis';

const start = async () => {
  // verify database connection
  try {
    await pool.query('SELECT 1');
    logger.info('Database connection established');
  } catch (err) {
    logger.error('Failed to connect to database:', err);
    process.exit(1);
  }

  // verify Redis connection
  try {
    await redis.ping();
    logger.info('Redis connection established');
  } catch (err) {
    logger.error('Failed to connect to Redis:', err);
    process.exit(1);
  }

  // start all three components
  startGRPCServer(config.grpcPort);
  startWebhookServer(config.httpPort);
  startRetryWorker();

  logger.info(`Celo Payment Service started in ${config.nodeEnv} mode`);
};

process.on('unhandledRejection', (err) => {
  logger.error('Unhandled rejection:', err);
  process.exit(1);
});

start();
