import { logger } from './logger.js';
import { createPool } from './db.js';
import { migrate } from './migrate.js';

function createRng(seed) {
  let state = seed >>> 0;
  return function next() {
    state += 0x6d2b79f5;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randInt(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}

const FIRST_NAMES = [
  'Avery', 'Blair', 'Callum', 'Dahlia', 'Ellis', 'Freya', 'Gideon', 'Hannah',
  'Idris', 'Juno', 'Kieran', 'Lina', 'Milo', 'Nadia', 'Owen', 'Priya',
  'Quinn', 'Rowan', 'Soren', 'Tessa', 'Umar', 'Vera', 'Wren', 'Yara', 'Zane',
];

const LAST_NAMES = [
  'Alvarez', 'Bauer', 'Chen', 'Dawson', 'Eaton', 'Farrell', 'Gomez', 'Hayes',
  'Ibrahim', 'Jensen', 'Keller', 'Lam', 'Mercer', 'Novak', 'Okafor', 'Park',
  'Quigley', 'Ramos', 'Sato', 'Thorne', 'Upton', 'Vargas', 'Walsh', 'Young', 'Zimmer',
];

const CATEGORIES = ['Mains', 'Sides', 'Soups', 'Desserts', 'Pantry'];

const MENU_BY_CATEGORY = {
  Mains: [
    ['Lemon Herb Roast Chicken Kit', 1650],
    ['Miso Glazed Salmon Bowl', 1850],
    ['Braised Beef Ragu Pappardelle', 1790],
    ['Charred Broccoli & Chickpea Curry', 1420],
    ['Spiced Lamb Flatbreads', 1740],
    ['Mushroom & Thyme Risotto', 1520],
    ['Crispy Tofu Sesame Noodles', 1460],
    ['Pork Tenderloin with Apple Jus', 1780],
    ['Harissa Roasted Cauliflower Tagine', 1480],
    ['Pan-Seared Cod with Fennel', 1890],
    ['Smoky Black Bean Enchiladas', 1440],
    ['Garlic Butter Gnocchi & Greens', 1510],
  ],
  Sides: [
    ['Charred Broccolini with Chili Oil', 620],
    ['Herbed Couscous Salad', 580],
    ['Maple Roasted Carrots', 610],
    ['Garlic Rosemary Focaccia', 540],
    ['Crispy Smashed Baby Potatoes', 640],
    ['Pickled Cucumber & Dill Slaw', 520],
    ['Toasted Farro & Walnut Pilaf', 650],
    ['Miso Butter Sweet Corn', 590],
    ['Lemon Parmesan Green Beans', 600],
    ['Spiced Sweet Potato Wedges', 610],
    ['Crunchy Fennel & Citrus Salad', 570],
    ['Sauteed Kale & White Beans', 630],
  ],
  Soups: [
    ['Roasted Tomato & Basil Soup', 790],
    ['Butternut Squash & Ginger Soup', 820],
    ['Red Lentil & Cumin Dahl', 780],
    ['Chicken & Wild Rice Broth', 860],
    ['Potato Leek Veloute', 810],
    ['Sweet Corn & Poblano Chowder', 840],
    ['Mushroom Barley Soup', 830],
    ['White Bean & Rosemary Ribollita', 850],
    ['Carrot Coriander Soup', 770],
    ['Miso Ramen Broth Kit', 890],
    ['Split Pea & Smoked Paprika Soup', 790],
    ['Minestrone Verde', 820],
  ],
  Desserts: [
    ['Dark Chocolate Sea Salt Pots', 680],
    ['Cardamom Rice Pudding', 620],
    ['Lemon Olive Oil Cake Slice', 650],
    ['Spiced Pear Crumble', 690],
    ['Espresso Panna Cotta', 670],
    ['Brown Butter Almond Tart', 720],
    ['Pistachio Shortbread Box', 640],
    ['Salted Caramel Bread Pudding', 710],
    ['Vanilla Bean Poached Plums', 660],
    ['Matcha White Chocolate Bark', 690],
    ['Rhubarb Ginger Compote & Cream', 680],
    ['Hazelnut Cocoa Brownies', 630],
  ],
  Pantry: [
    ['House Chili Crisp Jar', 850],
    ['Preserved Meyer Lemons', 790],
    ['Toasted Sesame Dressing', 680],
    ['Smoked Garlic Olive Oil', 940],
    ['Red Onion Marmalade', 720],
    ['Zaatar Spice Blend Tin', 650],
    ['Tamarind Date Chutney', 760],
    ['Herb Salsa Verde Jar', 740],
    ['Pickled Mustard Seeds', 690],
    ['Roasted Tomato Passata', 640],
    ['Honey Dijon Vinaigrette', 670],
    ['Crunchy Dukkah Topping', 710],
  ],
};

async function run() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    logger.error('DATABASE_URL is required');
    process.exit(1);
  }

  const pool = createPool(databaseUrl, process.env.DB_POOL_MAX);

  try {
    await migrate(pool, logger);

    const { rows: countRows } = await pool.query('SELECT COUNT(*)::int AS count FROM customers');
    if (countRows[0].count > 0) {
      logger.info('seed: database not empty, nothing to do');
      return;
    }

    const rng = createRng(20260401);
    const client = await pool.connect();

    try {
      await client.query('BEGIN');

      const customerCount = 2000;
      const customerEmails = new Array(customerCount);
      const customerNames = new Array(customerCount);
      const customerOffsetSeconds = new Array(customerCount);

      for (let i = 0; i < customerCount; i += 1) {
        const first = FIRST_NAMES[randInt(rng, 0, FIRST_NAMES.length - 1)];
        const last = LAST_NAMES[randInt(rng, 0, LAST_NAMES.length - 1)];
        customerNames[i] = `${first} ${last}`;
        customerEmails[i] = `${first.toLowerCase()}.${last.toLowerCase()}.${i + 1}@example.com`;
        customerOffsetSeconds[i] = randInt(rng, 0, 365 * 86400);
      }

      await client.query(
        `INSERT INTO customers (email, name, created_at)
         SELECT email, name, now() - (offset_s * interval '1 second')
         FROM UNNEST($1::text[], $2::text[], $3::int[]) AS t(email, name, offset_s)`,
        [customerEmails, customerNames, customerOffsetSeconds],
      );

      const menuNames = [];
      const menuCategories = [];
      const menuPrices = [];
      const menuSlots = [];
      const menuActives = [];

      for (let slot = 0; slot < 4; slot += 1) {
        for (const category of CATEGORIES) {
          const items = MENU_BY_CATEGORY[category];
          for (let j = 0; j < 3; j += 1) {
            const [name, priceCents] = items[slot * 3 + j];
            menuNames.push(name);
            menuCategories.push(category);
            menuPrices.push(priceCents);
            menuSlots.push(slot);
            menuActives.push(true);
          }
        }
      }

      const { rows: insertedMenu } = await client.query(
        `INSERT INTO menu_items (name, category, price_cents, week_slot, active)
         SELECT * FROM UNNEST($1::text[], $2::text[], $3::int[], $4::smallint[], $5::boolean[])
         RETURNING id, price_cents`,
        [menuNames, menuCategories, menuPrices, menuSlots, menuActives],
      );

      const menuCount = insertedMenu.length;
      const orderCount = 48000;
      const batchSize = 4000;
      const maxOrderOffset = 180 * 86400;
      let totalOrderItems = 0;

      for (let batchStart = 0; batchStart < orderCount; batchStart += batchSize) {
        const currentBatchSize = Math.min(batchSize, orderCount - batchStart);
        const orderCustomerIds = new Array(currentBatchSize);
        const orderTotals = new Array(currentBatchSize);
        const orderStatuses = new Array(currentBatchSize);
        const orderOffsets = new Array(currentBatchSize);
        const batchLines = new Array(currentBatchSize);

        for (let i = 0; i < currentBatchSize; i += 1) {
          orderCustomerIds[i] = randInt(rng, 1, customerCount);
          orderStatuses[i] = 'confirmed';
          orderOffsets[i] = randInt(rng, 0, maxOrderOffset);

          const numItems = randInt(rng, 1, 3);
          const chosen = new Set();
          const lines = [];
          let totalCents = 0;

          while (chosen.size < numItems) {
            const idx = randInt(rng, 0, menuCount - 1);
            if (chosen.has(idx)) continue;
            chosen.add(idx);
            const qty = randInt(rng, 1, 3);
            const item = insertedMenu[idx];
            totalCents += item.price_cents * qty;
            lines.push({ menu_item_id: item.id, qty, price_cents: item.price_cents });
          }

          orderTotals[i] = totalCents;
          batchLines[i] = lines;
        }

        const { rows: orderRows } = await client.query(
          `INSERT INTO orders (customer_id, total_cents, status, created_at)
           SELECT customer_id, total_cents, status, now() - (offset_s * interval '1 second')
           FROM UNNEST($1::int[], $2::int[], $3::text[], $4::int[]) AS t(customer_id, total_cents, status, offset_s)
           RETURNING id`,
          [orderCustomerIds, orderTotals, orderStatuses, orderOffsets],
        );

        const itemOrderIds = [];
        const itemMenuIds = [];
        const itemQtys = [];
        const itemPrices = [];

        for (let i = 0; i < currentBatchSize; i += 1) {
          const orderId = orderRows[i].id;
          for (const line of batchLines[i]) {
            itemOrderIds.push(orderId);
            itemMenuIds.push(line.menu_item_id);
            itemQtys.push(line.qty);
            itemPrices.push(line.price_cents);
          }
        }

        await client.query(
          `INSERT INTO order_items (order_id, menu_item_id, qty, price_cents)
           SELECT * FROM UNNEST($1::bigint[], $2::int[], $3::int[], $4::int[])`,
          [itemOrderIds, itemMenuIds, itemQtys, itemPrices],
        );

        totalOrderItems += itemOrderIds.length;
      }

      await client.query('COMMIT');

      logger.info(
        {
          customers: customerCount,
          menu_items: menuCount,
          orders: orderCount,
          order_items: totalOrderItems,
        },
        'seed: complete',
      );
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  } finally {
    await pool.end();
  }
}

run()
  .then(() => process.exit(0))
  .catch((err) => {
    logger.error({ stack: err.stack }, err.message || 'seed failed');
    process.exit(1);
  });
