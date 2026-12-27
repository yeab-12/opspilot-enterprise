import test from 'node:test';
import assert from 'node:assert/strict';
import type { Request, Response } from 'express';
import {
  buildAllowedOrigins,
  createRateLimiter,
  isAllowedAttachmentMime,
  isSafeHttpUrl,
  MAX_ATTACHMENT_SIZE_BYTES,
  sanitizeFileName,
} from './security';
import {
  createAttachmentSchema,
  createDepartmentSchema,
  createOrgSchema,
  updatePreferencesSchema,
  updateProfileSchema,
} from './schemas';

test('isSafeHttpUrl permits http/https/relative paths and rejects dangerous schemes', () => {
  assert.equal(isSafeHttpUrl('https://docs.opspilot.io/runbook.pdf'), true);
  assert.equal(isSafeHttpUrl('http://localhost:3000/files/spec.png'), true);
  assert.equal(isSafeHttpUrl('/uploads/report.csv'), true);

  assert.equal(isSafeHttpUrl(''), false);
  assert.equal(isSafeHttpUrl('   '), false);
  assert.equal(isSafeHttpUrl('//evil.example/payload.js'), false);
  assert.equal(isSafeHttpUrl('javascript:alert(1)'), false);
  assert.equal(isSafeHttpUrl('JAVASCRIPT:alert(1)'), false);
  assert.equal(isSafeHttpUrl('data:text/html,<script>alert(1)</script>'), false);
  assert.equal(isSafeHttpUrl('vbscript:msgbox(1)'), false);
  assert.equal(isSafeHttpUrl('ftp://files.example/a'), false);
  assert.equal(isSafeHttpUrl('not a url'), false);
});

test('sanitizeFileName removes path traversal, separators, and control chars', () => {
  assert.equal(sanitizeFileName('../../etc/passwd'), '._._etc_passwd');
  assert.equal(sanitizeFileName('Q4:Report*2026?.pdf\r\n'), 'Q4_Report_2026_.pdf__');
  assert.equal(sanitizeFileName('a'.repeat(200)).length, 140);
});

test('isAllowedAttachmentMime enforces strict allowlist', () => {
  assert.equal(isAllowedAttachmentMime('image/png'), true);
  assert.equal(isAllowedAttachmentMime('application/pdf'), true);
  assert.equal(isAllowedAttachmentMime('text/plain; charset=utf-8'), true);
  assert.equal(
    isAllowedAttachmentMime(
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    ),
    true
  );
  assert.equal(isAllowedAttachmentMime('application/x-msdownload'), false);
  assert.equal(isAllowedAttachmentMime('application/javascript'), false);
  assert.equal(isAllowedAttachmentMime(''), false);
});

test('createRateLimiter enforces sliding window and responds 429', () => {
  const limiter = createRateLimiter({ windowMs: 60_000, maxRequests: 2 });

  const invoke = (ip: string) => {
    const headers: Record<string, string> = {};
    let statusCode = 200;
    let body: unknown = null;
    let nextCalled = false;

    const req = {
      headers: { 'x-forwarded-for': ip },
      socket: { remoteAddress: ip },
    } as unknown as Request;

    const res = {
      setHeader(key: string, val: string) {
        headers[key] = val;
      },
      status(code: number) {
        statusCode = code;
        return res;
      },
      json(payload: unknown) {
        body = payload;
        return res;
      },
    } as unknown as Response;

    limiter(req, res, () => {
      nextCalled = true;
    });

    return { headers, statusCode, body, nextCalled };
  };

  const r1 = invoke('10.0.0.1');
  assert.equal(r1.nextCalled, true);
  assert.equal(r1.headers['X-RateLimit-Remaining'], '1');

  const r2 = invoke('10.0.0.1');
  assert.equal(r2.nextCalled, true);
  assert.equal(r2.headers['X-RateLimit-Remaining'], '0');

  const r3 = invoke('10.0.0.1');
  assert.equal(r3.nextCalled, false);
  assert.equal(r3.statusCode, 429);
  assert.ok(r3.headers['Retry-After']);
  assert.deepEqual(r3.body, {
    error: 'Too many requests. Please slow down and try again shortly.',
  });

  // Independent client key is unaffected
  const other = invoke('10.0.0.2');
  assert.equal(other.nextCalled, true);
});

test('buildAllowedOrigins includes localhost and valid APP_URL origin only', () => {
  const origins = buildAllowedOrigins('https://opspilot.example.com/some/path');
  assert.equal(origins.has('http://localhost:3000'), true);
  assert.equal(origins.has('http://127.0.0.1:3000'), true);
  assert.equal(origins.has('https://opspilot.example.com'), true);
  assert.equal(origins.has('https://evil.example.com'), false);

  const fallback = buildAllowedOrigins('not-a-valid-url');
  assert.equal(fallback.has('http://localhost:3000'), true);
  assert.equal(fallback.size, 2);
});

test('new Zod schemas validate attachments, departments, orgs, profile, and preferences', () => {
  assert.equal(
    createAttachmentSchema.safeParse({
      fileName: 'architecture.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 1024,
      url: 'https://example.com/architecture.pdf',
    }).success,
    true
  );
  assert.equal(
    createAttachmentSchema.safeParse({
      fileName: 'xss.html',
      mimeType: 'text/html',
      sizeBytes: 100,
      url: 'javascript:alert(1)',
    }).success,
    false
  );
  assert.equal(
    createAttachmentSchema.safeParse({
      fileName: 'huge.zip',
      mimeType: 'application/zip',
      sizeBytes: MAX_ATTACHMENT_SIZE_BYTES + 1,
      url: 'https://example.com/huge.zip',
    }).success,
    false
  );

  assert.equal(
    createDepartmentSchema.safeParse({ name: 'Site Reliability', description: 'On-call SRE team' })
      .success,
    true
  );
  assert.equal(createDepartmentSchema.safeParse({ name: 'A' }).success, false);

  assert.equal(
    createOrgSchema.safeParse({ name: 'Nile Logistics', industry: 'Supply Chain' }).success,
    true
  );
  assert.equal(createOrgSchema.safeParse({ name: 'X', industry: 'Y' }).success, false);

  assert.equal(
    updateProfileSchema.safeParse({ name: 'Selamawit Bekele', title: 'VP Engineering' }).success,
    true
  );
  assert.equal(updateProfileSchema.safeParse({ name: 'S' }).success, false);

  assert.equal(
    updatePreferencesSchema.safeParse({
      theme: 'dark',
      notificationPrefs: { incidentAlerts: true },
    }).success,
    true
  );
  assert.equal(updatePreferencesSchema.safeParse({ theme: 'solarized' }).success, false);
});
