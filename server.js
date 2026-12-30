import { createServer } from 'node:http';
import { application } from './lib/app.js';
import { databaseInventory } from './lib/exchanges.js';

const { EXAMPLE: example, DATABASE_URL, PORT = '3000' } = process.env;
let inventory;
if (!example || example === 'returns') {
  if (DATABASE_URL) {
    const { Pool } = await import('pg');
    const pool = new Pool({
      connectionString: DATABASE_URL,
      max: 1,
      connectionTimeoutMillis: 5000,
      statement_timeout: 5000,
    });
    pool.on('error', () => console.error('Database connection lost'));
    try {
      inventory = await databaseInventory(pool);
    } finally {
      await pool.end();
    }
  } else if (process.env.REQUIRE_DATABASE === 'true') {
    console.warn('Waiting for PostgreSQL attachment');
    inventory = null;
  }
}
const handle = application({ example, inventory, events: process.env });

const server = createServer({ requestTimeout: 12000 }, async (req, res) => {
  try {
    if (!req.url.startsWith('/') || req.url.startsWith('//')) return res.writeHead(400).end();
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > 1024) return res.writeHead(413, { connection: 'close' }).end();
      chunks.push(chunk);
    }
    const result = await handle(
      new Request('http://localhost' + req.url, {
        method: req.method,
        headers: req.headers,
        body: req.method === 'POST' ? Buffer.concat(chunks) : undefined,
      })
    );
    res.writeHead(result.status, Object.fromEntries(result.headers));
    res.end(req.method === 'HEAD' ? undefined : Buffer.from(await result.arrayBuffer()));
  } catch {
    res.writeHead(503, { 'cache-control': 'no-store' }).end('Service unavailable');
  }
});
server.listen(Number(PORT), '0.0.0.0', () => console.log('Listening on port ' + PORT));
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => server.close());
}
