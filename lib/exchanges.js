import { newOrder, change } from '../public/returns/order.js';

const maxOrders = 5000;
export function memoryOrders() {
  const orders = new Map();
  return async (token, action) => {
    const current = orders.get(token) ?? newOrder();
    if (action.kind === 'view') return current;
    const updated = change(current, action);
    if (updated) {
      orders.set(token, updated);
      if (orders.size > maxOrders) orders.delete(orders.keys().next().value);
    }
    return updated;
  };
}

export async function databaseOrders(pool) {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS demo_orders (
      token uuid PRIMARY KEY,
      state jsonb NOT NULL,
      updated_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE INDEX IF NOT EXISTS demo_order_age ON demo_orders (updated_at)
  `);
  async function prune() {
    await pool.query(
      `DELETE FROM demo_orders WHERE updated_at < now() - interval '24 hours'
      OR token IN (SELECT token FROM demo_orders ORDER BY updated_at DESC OFFSET $1)`,
      [maxOrders]
    );
  }
  await prune();
  setInterval(() => prune().catch(() => console.warn('Could not expire orders')), 60000).unref();

  return async (token, action) => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const { rows } = await client.query('SELECT state FROM demo_orders WHERE token=$1 FOR UPDATE', [token]);
      const current = rows[0]?.state ?? newOrder();
      const next = action.kind === 'view' ? current : change(current, action);
      if (next && action.kind !== 'view') {
        if (rows.length) {
          await client.query('UPDATE demo_orders SET state=$2, updated_at=now() WHERE token=$1', [
            token,
            next,
          ]);
        } else {
          const result = await client.query(
            'INSERT INTO demo_orders(token,state) VALUES($1,$2) ON CONFLICT DO NOTHING',
            [token, next]
          );
          if (result.rowCount === 0) {
            await client.query('ROLLBACK');
            return null;
          }
        }
      }
      await client.query('COMMIT');
      return next;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  };
}
