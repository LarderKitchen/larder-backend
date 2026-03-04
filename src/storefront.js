import express from 'express';
import { logger } from './logger.js';

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function formatPrice(cents) {
  return `$${(cents / 100).toFixed(2)}`;
}

const port = Number(process.env.PORT) || 8080;
const apiUrl = (process.env.API_URL || 'http://localhost:8080').replace(/\/$/, '');
const publicApiUrl = (process.env.PUBLIC_API_URL || apiUrl).replace(/\/$/, '');

const app = express();

app.get('/health', (_req, res) => {
  res.status(200).json({ status: 'ok' });
});

app.get('/', async (_req, res) => {
  let menuData;
  try {
    const response = await fetch(`${apiUrl}/menu/week`, {
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) {
      res.status(502).type('html').send('<!doctype html><html><body><h1>Larder</h1><p>Menu is currently unavailable.</p></body></html>');
      return;
    }
    menuData = await response.json();
  } catch (err) {
    logger.error({ stack: err.stack }, 'storefront: failed to load weekly menu');
    res.status(502).type('html').send('<!doctype html><html><body><h1>Larder</h1><p>Menu is currently unavailable.</p></body></html>');
    return;
  }

  const categories = menuData.categories || {};
  const sectionsHtml = Object.entries(categories)
    .map(([category, items]) => {
      const listHtml = items
        .map(
          (item) =>
            `<li><button type="button" class="menu-item" data-id="${escapeHtml(item.id)}">${escapeHtml(item.name)} — ${formatPrice(item.price_cents)}</button></li>`,
        )
        .join('\n');
      return `<section><h2>${escapeHtml(category)}</h2><ul>${listHtml}</ul></section>`;
    })
    .join('\n');

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Larder — This Week's Menu</title>
  <style>
    body { font-family: system-ui, sans-serif; max-width: 720px; margin: 2rem auto; padding: 0 1rem; color: #222; }
    ul { list-style: none; padding: 0; }
    li { margin: 0.4rem 0; }
    button.menu-item { background: none; border: 1px solid #ccc; padding: 0.4rem 0.7rem; cursor: pointer; font-size: 1rem; }
    #item-detail { margin-top: 2rem; padding: 1rem; border: 1px solid #ddd; display: none; }
  </style>
</head>
<body>
  <h1>Larder — This Week's Menu</h1>
  ${sectionsHtml}
  <div id="item-detail"></div>
  <script>
    const publicApiUrl = ${JSON.stringify(publicApiUrl)};
    const detailEl = document.getElementById('item-detail');
    document.addEventListener('click', async (event) => {
      const btn = event.target.closest('button.menu-item');
      if (!btn) return;
      const id = btn.dataset.id;
      const res = await fetch(publicApiUrl + '/menu/items/' + encodeURIComponent(id));
      if (!res.ok) {
        detailEl.textContent = 'Could not load item details.';
        detailEl.style.display = 'block';
        return;
      }
      const item = await res.json();
      detailEl.textContent = item.name + ' (' + item.category + ') — $' + (item.price_cents / 100).toFixed(2);
      detailEl.style.display = 'block';
    });
  </script>
</body>
</html>`;

  res.status(200).type('html').send(html);
});

app.listen(port, () => {
  logger.info({ port }, 'storefront: listening');
});
