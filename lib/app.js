import { readFileSync } from 'node:fs';
import { extname } from 'node:path';
import { memoryOrders } from './exchanges.js';
import { pricesFor } from './prices.js';

const assets = {
  quote: ['estimate.js'],
  charge: ['planner.js'],
  returns: ['order.js', 'shell.svg'],
};
const types = {
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.html': 'text/html',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};
const policy = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');
function reply(body, status = 200, mime = 'text/plain', headers = {}) {
  return new Response(body, {
    status,
    headers: {
      'content-type': mime + '; charset=utf-8',
      'cache-control': 'no-store',
      'content-security-policy': policy,
      'referrer-policy': 'no-referrer',
      'x-content-type-options': 'nosniff',
      ...headers,
    },
  });
}
const json = (body, status) => reply(JSON.stringify(body), status, 'application/json');

export function application({ example, orders = memoryOrders(), prices = pricesFor } = {}) {
  if (example && !Object.hasOwn(assets, example)) throw new Error('Unrecognised EXAMPLE');
  const enabled = example ? [example] : Object.keys(assets);
  const files = new Map();
  function add(name) {
    files.set('/' + name, {
      body: readFileSync(new URL('../public/' + name, import.meta.url)),
      type: types[extname(name)],
    });
  }
  for (const name of ['common.css', 'common.js', 'hostport-mark.png']) add(name);
  if (!example) add('index.html');
  for (const name of enabled) {
    for (const asset of ['index.html', 'app.js', 'style.css', ...assets[name]]) add(name + '/' + asset);
  }

  return async function handle(request) {
    const { pathname, search } = new URL(request.url);
    if (request.method === 'POST' && pathname === '/api/order' && enabled.includes('returns')) {
      if (!orders) return json({ error: 'Database not attached' }, 503);
      const token = request.headers.get('x-demo-order') ?? '';
      if (
        !/^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/.test(token) ||
        request.headers.get('content-type') !== 'application/json'
      )
        return json({ error: 'Invalid request' }, 400);
      const action = await request.json().catch(() => null);
      if (!action || typeof action.kind !== 'string') return json({ error: 'Invalid action' }, 400);
      const result = await orders(token, action);
      return result ? json(result) : json(await orders(token, { kind: 'view' }), 409);
    }
    if (request.method !== 'GET' && request.method !== 'HEAD') return reply('Method not allowed', 405);
    if (pathname === '/healthz') return reply('ok');
    if (pathname === '/' && example)
      return reply('', 302, 'text/plain', { location: '/' + example + '/' + search });
    if (enabled.includes(pathname.slice(1)))
      return reply('', 302, 'text/plain', { location: pathname + '/' + search });
    if (enabled.includes('charge') && /^\/api\/prices\/SE[1-4]$/.test(pathname)) {
      try {
        return json(await prices(pathname.slice(-3)));
      } catch {
        return json({ error: 'No price data' }, 503);
      }
    }
    const asset = files.get(pathname.endsWith('/') ? pathname + 'index.html' : pathname);
    return asset ? reply(asset.body, 200, asset.type) : reply('Not found', 404);
  };
}
