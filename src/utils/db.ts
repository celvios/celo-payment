import { Pool, PoolClient } from 'pg';
import { config } from '../config';

const pool = new Pool(config.db);

pool.on('error', (err) => {
  console.error('Unexpected postgres error:', err);
});

export const query = (text: string, params?: unknown[]) => {
  return pool.query(text, params);
};

export const withTransaction = async <T>(
  fn: (client: PoolClient) => Promise<T>
): Promise<T> => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export default pool;
