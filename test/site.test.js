import test from 'node:test';
import assert from 'node:assert/strict';
import { application } from '../lib/app.js';

const apps = ['quote', 'charge', 'returns'];
const req = (path) => new Request('https://example.test' + path);
for (const example of apps) {
  test(example + ' exposes only its own routes', async () => {
    const handle = application({ example, prices: async () => ({ prices: [] }) });
    assert.equal((await handle(req('/?lang=sv'))).headers.get('location'), '/' + example + '/?lang=sv');
    const image = await handle(req('/hostport-mark.png'));
    assert.equal(image.status, 200);
    assert.match(image.headers.get('content-type'), /^image\/png/);
    const header = await handle(req('/common.js'));
    assert.match(await header.text(), /https:\/\/hostport\.net\//);
    for (const name of apps) {
      for (const file of ['', 'app.js', 'style.css']) {
        assert.equal((await handle(req('/' + name + '/' + file))).status, name === example ? 200 : 404);
      }
    }
    assert.equal((await handle(req('/api/prices/SE3'))).status, example === 'charge' ? 200 : 404);
    assert.equal((await handle(req('/healthz'))).status, 200);
    for (const path of ['/lib/app.js', '/package.json', '/api/prices/SE9', '/server.js', '/.env']) {
      assert.equal((await handle(req(path))).status, 404);
    }
  });
}
