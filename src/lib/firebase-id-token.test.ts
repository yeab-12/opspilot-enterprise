import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { generateKeyPair, SignJWT } from 'jose';
import {
  createFirebaseIdTokenVerifier,
  FIREBASE_CERTIFICATES_URL,
  FIREBASE_PROJECT_ID,
} from './firebase-id-token.ts';
import { createRequireAuth, type AuthRequest } from '../middleware/auth.ts';
import { isAuthorizedWebSocketSubscription } from '../middleware/websocket-auth.ts';

const { publicKey, privateKey } = await generateKeyPair('RS256');
const { privateKey: otherPrivateKey } = await generateKeyPair('RS256');
const certificateMap = { 'firebase-test-key': 'test-x509-certificate' };
const issuer = `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`;

type TokenOptions = {
  kid?: string;
  algorithm?: 'RS256' | 'HS256';
  signingKey?: CryptoKey | Uint8Array;
  issuer?: string;
  audience?: string;
  expiration?: number;
  issuedAt?: number;
  authTime?: number;
  subject?: string;
};

async function signToken(options: TokenOptions = {}): Promise<string> {
  const now = Math.floor(Date.now() / 1_000);
  const algorithm = options.algorithm ?? 'RS256';
  const signingKey =
    options.signingKey ??
    (algorithm === 'HS256' ? new TextEncoder().encode('test-secret') : privateKey);

  return new SignJWT({ auth_time: options.authTime ?? now - 120, email: 'user@example.com' })
    .setProtectedHeader({ alg: algorithm, kid: options.kid ?? 'firebase-test-key' })
    .setIssuer(options.issuer ?? issuer)
    .setAudience(options.audience ?? FIREBASE_PROJECT_ID)
    .setIssuedAt(options.issuedAt ?? now - 60)
    .setExpirationTime(options.expiration ?? now + 3_600)
    .setSubject(options.subject ?? 'firebase-user-123')
    .sign(signingKey);
}

function createVerifier(options: {
  certificates?: Record<string, string>;
  maxAge?: number;
  onFetch?: () => void;
  certificateImporter?: (certificate: string, algorithm: 'RS256') => Promise<CryptoKey>;
} = {}) {
  const fetcher: typeof fetch = async (input) => {
    assert.equal(input, FIREBASE_CERTIFICATES_URL);
    options.onFetch?.();
    return new Response(JSON.stringify(options.certificates ?? certificateMap), {
      headers: { 'Cache-Control': `public, max-age=${options.maxAge ?? 60}` },
    });
  };

  return createFirebaseIdTokenVerifier({
    fetcher,
    certificateImporter:
      options.certificateImporter ??
      (async (certificate, algorithm) => {
        assert.equal(certificate, 'test-x509-certificate');
        assert.equal(algorithm, 'RS256');
        return publicKey;
      }),
  });
}

test('verifies a correctly signed Firebase ID token and returns its verified UID', async () => {
  const verify = createVerifier();
  const claims = await verify(await signToken());

  assert.equal(claims.uid, 'firebase-user-123');
  assert.equal(claims.sub, 'firebase-user-123');
  assert.equal(claims.email, 'user@example.com');
});

test('rejects a token with an invalid signature', async () => {
  const verify = createVerifier();
  const token = await signToken({ signingKey: otherPrivateKey });
  await assert.rejects(verify(token));
});

test('rejects an algorithm other than RS256 before fetching certificates', async () => {
  let fetchCount = 0;
  const verify = createVerifier({ onFetch: () => fetchCount++ });
  await assert.rejects(verify(await signToken({ algorithm: 'HS256' })));
  assert.equal(fetchCount, 0);
});

test('refreshes certificates once when the token kid is unknown', async () => {
  let fetchCount = 0;
  const verify = createVerifier({ onFetch: () => fetchCount++ });
  await assert.rejects(verify(await signToken({ kid: 'unknown-key' })), /signing key is unknown/);
  assert.equal(fetchCount, 2);
});

test('verifies a token signed by a key returned during certificate refresh', async () => {
  let fetchCount = 0;
  const verify = createFirebaseIdTokenVerifier({
    fetcher: async () => {
      fetchCount++;
      const certificates =
        fetchCount === 1
          ? { 'previous-key': 'previous-certificate' }
          : { 'rotated-key': 'rotated-certificate' };
      return new Response(JSON.stringify(certificates), {
        headers: { 'Cache-Control': 'public, max-age=60' },
      });
    },
    certificateImporter: async (certificate, algorithm) => {
      assert.equal(certificate, 'rotated-certificate');
      assert.equal(algorithm, 'RS256');
      return publicKey;
    },
  });

  const claims = await verify(await signToken({ kid: 'rotated-key' }));
  assert.equal(claims.uid, 'firebase-user-123');
  assert.equal(fetchCount, 2);
});

test('rejects expired tokens', async () => {
  const verify = createVerifier();
  const now = Math.floor(Date.now() / 1_000);
  await assert.rejects(verify(await signToken({ expiration: now - 1 })));
});

test('rejects tokens with the wrong issuer', async () => {
  const verify = createVerifier();
  await assert.rejects(verify(await signToken({ issuer: 'https://wrong.example' })));
});

test('rejects tokens with the wrong audience', async () => {
  const verify = createVerifier();
  await assert.rejects(verify(await signToken({ audience: 'another-firebase-project' })));
});

test('rejects tokens with a future issued-at time', async () => {
  const verify = createVerifier();
  const now = Math.floor(Date.now() / 1_000);
  await assert.rejects(verify(await signToken({ issuedAt: now + 60 })), /claims are invalid/);
});

test('rejects tokens with a future authentication time', async () => {
  const verify = createVerifier();
  const now = Math.floor(Date.now() / 1_000);
  await assert.rejects(verify(await signToken({ authTime: now + 60 })), /claims are invalid/);
});

test('rejects an empty subject', async () => {
  const verify = createVerifier();
  await assert.rejects(verify(await signToken({ subject: '' })), /claims are invalid/);
});

test('caches signing certificates for the advertised max-age', async () => {
  let fetchCount = 0;
  const verify = createVerifier({ onFetch: () => fetchCount++ });
  await verify(await signToken());
  await verify(await signToken());
  assert.equal(fetchCount, 1);
});

test('HTTP auth middleware attaches only verified claims and rejects invalid tokens', async () => {
  const verify = createVerifier();
  const app = express();
  app.get('/protected', createRequireAuth(verify), (req, res) => {
    res.json({ uid: (req as AuthRequest).user?.uid });
  });
  const server = createServer(app);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');

  try {
    const address = server.address();
    assert.ok(address && typeof address !== 'string');
    const url = `http://127.0.0.1:${address.port}/protected`;
    const validResponse = await fetch(url, {
      headers: { Authorization: `Bearer ${await signToken()}` },
    });
    assert.equal(validResponse.status, 200);
    assert.deepEqual(await validResponse.json(), { uid: 'firebase-user-123' });

    const invalidResponse = await fetch(url, {
      headers: { Authorization: `Bearer ${await signToken({ signingKey: otherPrivateKey })}` },
    });
    assert.equal(invalidResponse.status, 401);
    assert.deepEqual(await invalidResponse.json(), { error: 'Unauthorized: Invalid token' });
  } finally {
    server.closeAllConnections();
    server.close();
    await once(server, 'close');
  }
});

test('WebSocket authorization verifies the token before checking organization membership', async () => {
  const verify = createVerifier();
  const token = await signToken();
  const lookupCalls: Array<[string, string]> = [];
  const getMember = async (uid: string, orgId: string) => {
    lookupCalls.push([uid, orgId]);
    return uid === 'firebase-user-123' && orgId === 'org-1' ? { role: 'ORG_ADMIN' } : null;
  };

  assert.equal(await isAuthorizedWebSocketSubscription(token, 'org-1', verify, getMember), true);
  assert.deepEqual(lookupCalls, [['firebase-user-123', 'org-1']]);
  assert.equal(await isAuthorizedWebSocketSubscription(token, 'org-2', verify, getMember), false);

  const callsBeforeInvalidToken = lookupCalls.length;
  const [header, payload, signature] = token.split('.');
  assert.ok(header && payload && signature);
  const tamperedSignature = `${signature[0] === 'a' ? 'b' : 'a'}${signature.slice(1)}`;
  const tamperedToken = `${header}.${payload}.${tamperedSignature}`;
  await assert.rejects(
    isAuthorizedWebSocketSubscription(tamperedToken, 'org-1', verify, getMember)
  );
  assert.equal(lookupCalls.length, callsBeforeInvalidToken);
});
