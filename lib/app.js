import { readFileSync } from 'node:fs';
import { extname } from 'node:path';
import { replay } from '../public/race/model.js';
import { raceService } from './race.js';
import { stock } from '../public/returns/order.js';
import { pricesFor } from './prices.js';

const assets = {
  race: ['model.js'],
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

export function application({ example, inventory = stock, prices = pricesFor, events, send } = {}) {
  const backend = example === 'standings' || example === 'pace';
  const timing = backend || example === 'race' ? raceService(example, events, send) : null;
  if (example && !backend && !Object.hasOwn(assets, example)) throw new Error('Unrecognised EXAMPLE');
  const enabled = backend ? [] : example ? [example] : ['race', 'returns', 'charge'];
  const files = new Map();
  function add(name) {
    files.set('/' + name, {
      body: readFileSync(new URL('../public/' + name, import.meta.url)),
      type: types[extname(name)],
    });
  }
  if (!backend) for (const name of ['common.css', 'common.js', 'hostport-mark.png']) add(name);
  if (!example) add('index.html');
  for (const name of enabled) {
    for (const asset of ['index.html', 'app.js', 'style.css', ...assets[name]]) add(name + '/' + asset);
  }

  return async function handle(request) {
    const { pathname, search } = new URL(request.url);
    if (request.method === 'POST' && pathname === '/events' && timing) {
      return new Response(null, { status: await timing.receive(request) });
    }
    if (request.method !== 'GET' && request.method !== 'HEAD') return reply('Method not allowed', 405);
    if (pathname === '/healthz') return reply('ok');
    if (backend) return reply('Not found', 404);
    if (pathname === '/api/race' && enabled.includes('race')) return json(timing?.snapshot() ?? replay);
    if (pathname === '/api/stock' && enabled.includes('returns'))
      return inventory ? json(inventory) : json({ error: 'Stock unavailable' }, 503);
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
