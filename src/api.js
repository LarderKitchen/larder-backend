import express from 'express';
import { logger } from './logger.js';
import { createPool, parseDbUrl } from './db.js';
import { migrate } from './migrate.js';
import { getWeekSlot } from './menu.js';
import { calculateOrderTotal } from './pricing.js';
import { createPaymentsClient } from './payments.js';
import { createOrdersQueue, enqueueOrder } from './queue.js';

function parsePositiveInt(value) {
  const n = Number(value);
  if (!Number.isInteger(n) || n <= 0) {
    return null;
  }
  return n;
}

async function start() {
  const port = Number(process.env.PORT) || 8080;
  const databaseUrl = process.env.DATABASE_URL;
  const paymentsKey = process.env.PAYMENTS_KEY;

  if (!databaseUrl) {
    logger.error('DATABASE_URL is required');
    process.exit(1);
  }
  if (!paymentsKey) {
    logger.error('PAYMENTS_KEY is required');
    process.exit(1);
  }

  const pool = createPool(databaseUrl, process.env.DB_POOL_MAX);
  await migrate(pool, logger);

  await pool.query('SELECT 1');
  const { db_host, db_name } = parseDbUrl(databaseUrl);
  logger.info({ db_host, db_name }, 'database: connected');

  const payments = createPaymentsClient(paymentsKey);
  logger.info({ key_id: payments.keyId }, 'payments: key loaded');

  const ordersQueue = createOrdersQueue(process.env.REDIS_URL);

  const app = express();
  app.use(express.json());
  app.use((req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.get('/health', (_req, res) => {
    res.status(200).json({ status: 'ok' });
  });

  app.get('/ready', async (_req, res) => {
    try {
      await pool.query('SELECT 1');
      res.status(200).json({ status: 'ready' });
    } catch {
      res.status(503).json({ status: 'not ready' });
    }
  });

  app.get('/menu/week', async (_req, res, next) => {
    try {
      const slot = getWeekSlot();
      const { rows } = await pool.query(
        `SELECT
           m.id,
           m.name,
           m.category,
           m.price_cents,
           m.week_slot,
           array_agg(t.tag ORDER BY t.tag) AS tags
         FROM menu_items m
         LEFT JOIN menu_tags t ON t.menu_item_id = m.id
         WHERE m.active = true AND m.week_slot = $1
         GROUP BY m.id, m.name, m.category, m.price_cents, m.week_slot
         ORDER BY m.category, m.id`,
        [slot],
      );

      const categories = {};
      for (const row of rows) {
        if (!categories[row.category]) {
          categories[row.category] = [];
        }
        categories[row.category].push({
          id: row.id,
          name: row.name,
          category: row.category,
          price_cents: row.price_cents,
          week_slot: row.week_slot,
          tags: row.tags.map((t) => t.trim().toLowerCase()),
        });
      }

      res.status(200).json({ week_slot: slot, categories });
    } catch (err) {
      next(err);
    }
  });

  app.get('/menu/items/:id', async (req, res, next) => {
    try {
      const id = parsePositiveInt(req.params.id);
      if (!id) {
        res.status(404).json({ error: 'menu item not found' });
        return;
      }

      const { rows } = await pool.query(
        `SELECT id, name, category, price_cents, week_slot, active
         FROM menu_items
         WHERE id = $1`,
        [id],
      );

      if (rows.length === 0) {
        res.status(404).json({ error: 'menu item not found' });
        return;
      }

      res.status(200).json(rows[0]);
    } catch (err) {
      next(err);
    }
  });

  app.post('/orders', async (req, res, next) => {
    try {
      const { customer_id, items, delivery_note, channel } = req.body || {};
      const customerId = parsePositiveInt(customer_id);
      if (!customerId || !Array.isArray(items) || items.length === 0) {
        res.status(400).json({ error: 'customer_id and non-empty items are required' });
        return;
      }

      if (delivery_note !== undefined && delivery_note !== null && typeof delivery_note !== 'string') {
        res.status(400).json({ error: 'delivery_note must be a string' });
        return;
      }

      const orderChannel = channel === undefined ? 'web' : channel;
      if (orderChannel !== 'web' && orderChannel !== 'app') {
        res.status(400).json({ error: 'channel must be web or app' });
        return;
      }
      const orderNote = delivery_note ?? null;

      const requestedItems = [];
      for (const item of items) {
        const menuItemId = parsePositiveInt(item?.menu_item_id);
        const qty = parsePositiveInt(item?.qty);
        if (!menuItemId || !qty) {
          res.status(400).json({ error: 'each item requires positive integer menu_item_id and qty' });
          return;
        }
        requestedItems.push({ menu_item_id: menuItemId, qty });
      }

      const uniqueIds = [...new Set(requestedItems.map((i) => i.menu_item_id))];
      const client = await pool.connect();
      let createdOrder;

      try {
        await client.query('BEGIN');

        const { rows: menuRows } = await client.query(
          'SELECT id, price_cents FROM menu_items WHERE id = ANY($1::int[])',
          [uniqueIds],
        );

        const priceById = new Map(menuRows.map((row) => [row.id, row.price_cents]));
        const lineItems = [];
        for (const item of requestedItems) {
          const priceCents = priceById.get(item.menu_item_id);
          if (priceCents === undefined) {
            await client.query('ROLLBACK');
            res.status(400).json({ error: `unknown menu item ${item.menu_item_id}` });
            return;
          }
          lineItems.push({
            menu_item_id: item.menu_item_id,
            qty: item.qty,
            price_cents: priceCents,
          });
        }

        const totalCents = calculateOrderTotal(lineItems);

        const { rows: orderRows } = await client.query(
          `INSERT INTO orders (customer_id, total_cents, status, delivery_note, channel)
           VALUES ($1, $2, $3, $4, $5)
           RETURNING id, total_cents, status`,
          [customerId, totalCents, 'placed', orderNote, orderChannel],
        );
        createdOrder = orderRows[0];

        for (const line of lineItems) {
          await client.query(
            `INSERT INTO order_items (order_id, menu_item_id, qty, price_cents)
             VALUES ($1, $2, $3, $4)`,
            [createdOrder.id, line.menu_item_id, line.qty, line.price_cents],
          );
        }

        await client.query('COMMIT');
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }

      if (ordersQueue) {
        await enqueueOrder(ordersQueue, {
          orderId: Number(createdOrder.id),
          customerId,
        });
      }

      res.status(201).json({
        id: Number(createdOrder.id),
        total_cents: createdOrder.total_cents,
        status: createdOrder.status,
      });
    } catch (err) {
      next(err);
    }
  });

  app.get('/orders/:id', async (req, res, next) => {
    try {
      const id = parsePositiveInt(req.params.id);
      if (!id) {
        res.status(404).json({ error: 'order not found' });
        return;
      }

      const { rows: orderRows } = await pool.query(
        `SELECT id, customer_id, total_cents, status, delivery_note, channel, created_at
         FROM orders
         WHERE id = $1`,
        [id],
      );

      if (orderRows.length === 0) {
        res.status(404).json({ error: 'order not found' });
        return;
      }

      const { rows: itemRows } = await pool.query(
        `SELECT menu_item_id, qty, price_cents
         FROM order_items
         WHERE order_id = $1
         ORDER BY menu_item_id`,
        [id],
      );

      const order = orderRows[0];
      res.status(200).json({
        id: Number(order.id),
        customer_id: order.customer_id,
        total_cents: order.total_cents,
        status: order.status,
        delivery_note: order.delivery_note,
        channel: order.channel,
        created_at: order.created_at,
        items: itemRows,
      });
    } catch (err) {
      next(err);
    }
  });

  app.use((err, req, res, _next) => {
    logger.error(
      {
        path: req.path,
        method: req.method,
        stack: err.stack,
      },
      err.message || 'request failed',
    );
    if (!res.headersSent) {
      res.status(500).json({ error: 'internal server error' });
    }
  });

  const server = app.listen(port, () => {
    logger.info({ port }, 'api: listening');
  });

  async function shutdown() {
    server.close(async () => {
      if (ordersQueue) {
        await ordersQueue.close();
      }
      await pool.end();
      process.exit(0);
    });
  }

  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

start().catch((err) => {
  logger.error({ stack: err.stack }, err.message || 'api startup failed');
  process.exit(1);
});
