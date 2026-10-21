import { Worker } from 'bullmq';
import { logger } from './logger.js';
import { createPool } from './db.js';
import { parseRedisUrl } from './queue.js';

async function start() {
  const databaseUrl = process.env.DATABASE_URL;
  const redisUrl = process.env.REDIS_URL;

  if (!databaseUrl) {
    logger.error('DATABASE_URL is required');
    process.exit(1);
  }
  if (!redisUrl) {
    logger.error('REDIS_URL is required');
    process.exit(1);
  }

  const pool = createPool(databaseUrl, process.env.DB_POOL_MAX);

  const worker = new Worker(
    'orders',
    async (job) => {
      const { orderId, customerId } = job.data;
      const client = await pool.connect();

      try {
        await client.query('SELECT pg_advisory_lock($1)', [customerId]);
        try {
          const { rows } = await client.query(
            'SELECT id, customer_id, status FROM orders WHERE id = $1',
            [orderId],
          );

          if (rows.length === 0) {
            logger.info({ order_id: orderId }, 'worker: order not found');
            return;
          }

          const order = rows[0];
          if (order.status === 'confirmed') {
            return;
          }

          await client.query(
            'UPDATE orders SET status = $1 WHERE id = $2',
            ['confirmed', order.id],
          );
          logger.info(
            {
              order_id: Number(order.id),
              customer_id: order.customer_id,
            },
            'worker: order confirmed',
          );
        } finally {
          await client.query('SELECT pg_advisory_unlock($1)', [customerId]);
        }
      } finally {
        client.release();
      }
    },
    { connection: parseRedisUrl(redisUrl) },
  );

  worker.on('failed', (job, err) => {
    logger.error(
      { job_id: job?.id, stack: err?.stack },
      err?.message || 'worker: job failed',
    );
  });

  logger.info('worker: started');

  async function shutdown() {
    await worker.close();
    await pool.end();
    process.exit(0);
  }

  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

start().catch((err) => {
  logger.error({ stack: err.stack }, err.message || 'worker startup failed');
  process.exit(1);
});
