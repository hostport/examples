import { sizes, stock } from '../public/returns/order.js';

export async function databaseInventory(pool) {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS demo_stock (
      size text PRIMARY KEY CHECK (size IN ('XS','S','M','L','XL')),
      quantity smallint NOT NULL CHECK (quantity BETWEEN 0 AND 999)
    )
  `);
  const { rows } = await pool.query('SELECT size, quantity FROM demo_stock LIMIT 5');
  if (!rows.length) {
    await pool.query(
      'INSERT INTO demo_stock SELECT * FROM unnest($1::text[], $2::smallint[]) ON CONFLICT DO NOTHING',
      [sizes, sizes.map((size) => stock[size])]
    );
    return stock;
  }
  const inventory = Object.fromEntries(rows.map(({ size, quantity }) => [size, quantity]));
  if (!sizes.every((size) => Number.isInteger(inventory[size]))) throw new Error('Incomplete stock');
  return Object.freeze(inventory);
}
