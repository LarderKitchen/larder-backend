import { Queue } from 'bullmq';
import { logger } from './logger.js';

export function parseRedisUrl(redisUrl) {
  const url = new URL(redisUrl);
  const opts = {
    host: url.hostname,
    port: Number(url.port) || 6379,
    family: 0,
    maxRetriesPerRequest: null,
  };
  if (url.username) {
    opts.username = decodeURIComponent(url.username);
  }
  if (url.password) {
    opts.password = decodeURIComponent(url.password);
  }
  if (url.pathname && url.pathname.length > 1) {
    const db = Number(url.pathname.slice(1));
    if (!Number.isNaN(db)) {
      opts.db = db;
    }
  }
  if (url.protocol === 'rediss:') {
    opts.tls = {};
  }
  return opts;
}

export function createOrdersQueue(redisUrl = process.env.REDIS_URL) {
  if (!redisUrl) {
    return null;
  }
  const queue = new Queue('orders', { connection: parseRedisUrl(redisUrl) });
  queue.on('error', (err) => {
    logger.error({ stack: err?.stack }, err?.message || 'queue: connection error');
  });
  return queue;
}

export async function enqueueOrder(queue, payload, timeoutMs = 2000) {
  if (!queue) {
    return false;
  }

  let timer;
  let addPromise;
  try {
    addPromise = Promise.resolve(queue.add('process-order', payload));
    const timeoutPromise = new Promise((_, reject) => {
      timer = setTimeout(() => {
        reject(new Error('queue: enqueue timed out'));
      }, timeoutMs);
      timer.unref?.();
    });

    await Promise.race([addPromise, timeoutPromise]);
    return true;
  } catch (err) {
    addPromise?.catch(() => {});
    logger.error(
      { order_id: payload.orderId, stack: err?.stack },
      err?.message || 'queue: enqueue failed',
    );
    return false;
  } finally {
    clearTimeout(timer);
  }
}
