import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import handler from '../../api/v1.js';

test('Vercel API function rewrites auth sync to the Express authentication route', async () => {
  const server = createServer(handler);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');

  try {
    const address = server.address();
    assert.ok(address && typeof address !== 'string');

    const baseUrl = `http://127.0.0.1:${address.port}`;
    const healthResponse = await fetch(`${baseUrl}/api/v1?__api_path=health`);
    assert.equal(healthResponse.status, 200);
    assert.equal((await healthResponse.json()).status, 'ok');

    const originalPathResponse = await fetch(`${baseUrl}/api/v1/auth/sync`, {
      method: 'POST',
    });
    assert.equal(originalPathResponse.status, 401);
    assert.deepEqual(await originalPathResponse.json(), { error: 'Unauthorized: Missing token' });

    const rewrittenPathResponse = await fetch(
      `${baseUrl}/api/v1?__api_path=auth%2Fsync&source=vercel`,
      { method: 'POST' }
    );
    assert.equal(rewrittenPathResponse.status, 401);
    assert.deepEqual(await rewrittenPathResponse.json(), { error: 'Unauthorized: Missing token' });
  } finally {
    server.close();
    await once(server, 'close');
  }
});
