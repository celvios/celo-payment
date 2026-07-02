import Redis from 'ioredis';
import { config } from '../config';
import logger from './logger';

const redis = new Redis({
  host:     config.redis.host,
  port:     config.redis.port,
  password: config.redis.password || undefined,
  retryStrategy: (times) => {
    // reconnect with backoff — max 30s between retries
    return Math.min(times * 1000, 30000);
  },
});

redis.on('error', (err) => logger.error('Redis error:', err));
redis.on('connect', () => logger.info('Redis connected'));

// check if a webhook was already processed — prevents double processing
export const isAlreadyProcessed = async (idempotencyKey: string): Promise<boolean> => {
  const exists = await redis.exists(idempotencyKey);
  return exists === 1;
};

// mark a webhook as processed — expires after 24 hours
export const markAsProcessed = async (idempotencyKey: string): Promise<void> => {
  await redis.setex(idempotencyKey, config.idempotencyTTLSeconds, '1');
};

// acquire a processing lock — prevents concurrent processing of the same event
export const acquireLock = async (key: string, ttlSeconds: number = 30): Promise<boolean> => {
  const result = await redis.set(`lock:${key}`, '1', 'EX', ttlSeconds, 'NX');
  return result === 'OK';
};

// release the lock after processing
export const releaseLock = async (key: string): Promise<void> => {
  await redis.del(`lock:${key}`);
};

export default redis;
