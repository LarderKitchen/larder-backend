import { logger } from './logger.js';

const targetUrl = process.env.TARGET_URL?.replace(/\/$/, '');
if (!targetUrl) {
  logger.error('TARGET_URL is required');
  process.exit(1);
}

const rate = Number(process.env.RATE) || 5;
const createdOrderIds = [];
const MAX_SAVED_IDS = 5000;

let sent = 0;
let ok = 0;
let failed = 0;

function randInt(min, max) {
  return min + Math.floor(Math.random() * (max - min + 1));
}

const DELIVERY_NOTES = [
  'Leave by the front door',
  'Ring the bell twice',
  'Gate code 4812',
  'Leave with concierge',
  'Side porch behind the planter',
  'Call on arrival',
];

function buildOrderPayload() {
  const numItems = randInt(1, 3);
  const chosen = new Set();
  const items = [];
  while (chosen.size < numItems) {
    const menuItemId = randInt(1, 60);
    if (chosen.has(menuItemId)) continue;
    chosen.add(menuItemId);
    items.push({ menu_item_id: menuItemId, qty: randInt(1, 3) });
  }
  const payload = {
    customer_id: randInt(1, 2000),
    items,
  };
  if (Math.random() < 1 / 3) {
    payload.delivery_note = DELIVERY_NOTES[randInt(0, DELIVERY_NOTES.length - 1)];
  }
  return payload;
}

async function sendOne() {
  sent += 1;
  const r = Math.random();

  try {
    let res;
    if (r < 0.40) {
      res = await fetch(`${targetUrl}/menu/week`, {
        signal: AbortSignal.timeout(5000),
      });
    } else if (r < 0.65) {
      const id = randInt(1, 60);
      res = await fetch(`${targetUrl}/menu/items/${id}`, {
        signal: AbortSignal.timeout(5000),
      });
    } else if (r < 0.85) {
      res = await fetch(`${targetUrl}/orders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(buildOrderPayload()),
        signal: AbortSignal.timeout(5000),
      });
      if (res.status === 201) {
        const body = await res.json();
        if (body && body.id) {
          createdOrderIds.push(body.id);
          if (createdOrderIds.length > MAX_SAVED_IDS) {
            createdOrderIds.shift();
          }
        }
      }
    } else {
      const id =
        createdOrderIds.length > 0
          ? createdOrderIds[randInt(0, createdOrderIds.length - 1)]
          : randInt(1, 48000);
      res = await fetch(`${targetUrl}/orders/${id}`, {
        signal: AbortSignal.timeout(5000),
      });
    }

    if (res.ok) {
      ok += 1;
    } else {
      failed += 1;
    }
  } catch {
    failed += 1;
  }
}

const tickMs = 100;
let budget = 0;

setInterval(() => {
  budget += rate * (tickMs / 1000);
  const count = Math.floor(budget);
  budget -= count;
  for (let i = 0; i < count; i += 1) {
    sendOne();
  }
}, tickMs);

setInterval(() => {
  logger.info({ sent, ok, failed }, 'traffic: stats');
  sent = 0;
  ok = 0;
  failed = 0;
}, 30000);

logger.info({ target_url: targetUrl, rate }, 'traffic: started');
