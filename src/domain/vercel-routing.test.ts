import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import handler from '../../api/[...path].ts';

test('Vercel API function routes auth sync through Express authentication', async () => {
  const server = createServer(handler);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');

  try {
    const address = server.address();
    assert.ok(address && typeof address !== 'string');

    const response = await fetch(`http://127.0.0.1:${address.port}/api/v1/auth/sync`, {
      method: 'POST',
    });

    assert.equal(response.status, 401);
    assert.deepEqual(await response.json(), { error: 'Unauthorized: Missing token' });
  } finally {
    server.close();
    await once(server, 'close');
  }
});
