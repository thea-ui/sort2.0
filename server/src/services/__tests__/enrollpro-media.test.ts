import test from 'node:test';
import assert from 'node:assert/strict';

import {
  getBatchSignedPhotos,
  getSignedPhoto,
  normalizeMediaEntityType,
  resolveMediaConfig,
  resolveUserPhotoIdentity,
} from '../enrollpro-media.service.js';

const env = (overrides: Record<string, string | undefined>): NodeJS.ProcessEnv =>
  overrides as NodeJS.ProcessEnv;

test('M1 entity aliases: learner/student and teacher/personnel normalize', () => {
  assert.equal(normalizeMediaEntityType('learner'), 'learner');
  assert.equal(normalizeMediaEntityType('Student'), 'learner');
  assert.equal(normalizeMediaEntityType('teacher'), 'teacher');
  assert.equal(normalizeMediaEntityType(' Personnel '), 'teacher');
  assert.equal(normalizeMediaEntityType('guardian'), null);
  assert.equal(normalizeMediaEntityType(undefined), null);
});

test('M2 config: an /api base maps to the v1 media mount and strips the origin', () => {
  const config = resolveMediaConfig(env({
    ENROLLPRO_BASE_URL: 'https://dev-jegs.buru-degree.ts.net/api',
    ENROLLPRO_INTEGRATION_API_KEY: 'sort-key',
  }));

  assert.equal(config.mediaBase, 'https://dev-jegs.buru-degree.ts.net/api/v1/media');
  assert.equal(config.origin, 'https://dev-jegs.buru-degree.ts.net');
  assert.equal(config.integrationKey, 'sort-key');
});

test('M3 config: an origin base still resolves the canonical media path', () => {
  const config = resolveMediaConfig(env({
    ENROLLPRO_BASE_URL: 'https://dev-jegs.buru-degree.ts.net/',
    ENROLLPRO_SYNC_SECRET: 'legacy-key',
  }));

  assert.equal(config.mediaBase, 'https://dev-jegs.buru-degree.ts.net/api/v1/media');
  assert.equal(config.origin, 'https://dev-jegs.buru-degree.ts.net');
  assert.equal(config.integrationKey, 'legacy-key');
});

test('M4 config: an explicit integration mount wins over the base heuristic', () => {
  const config = resolveMediaConfig(env({
    ENROLLPRO_BASE_URL: 'https://example.ts.net/api',
    ENROLLPRO_INTEGRATION_BASE_URL: 'https://example.ts.net/api/integration/v1/',
    ENROLLPRO_MEDIA_API_KEY: 'media-key',
  }));

  assert.equal(config.mediaBase, 'https://example.ts.net/api/integration/v1/media');
  assert.equal(config.origin, 'https://example.ts.net');
  assert.equal(config.integrationKey, 'media-key');
});

test('M5 identity: learners resolve by LRN, staff by Employee ID', () => {
  assert.deepEqual(
    resolveUserPhotoIdentity({
      role: 'STUDENT',
      employeeId: '109123456789',
      enrollproLrn: '109123456789',
      syncSource: 'ENROLLPRO',
    }),
    { entityType: 'learner', id: '109123456789' },
  );

  assert.deepEqual(
    resolveUserPhotoIdentity({
      role: 'TEACHER',
      employeeId: '2000074',
      syncSource: 'ENROLLPRO',
    }),
    { entityType: 'teacher', id: '2000074' },
  );

  assert.deepEqual(
    resolveUserPhotoIdentity({
      role: 'ADMIN',
      employeeId: 'T-102938',
      syncSource: 'ENROLLPRO',
    }),
    { entityType: 'teacher', id: 'T-102938' },
  );
});

test('M6 identity: local and placeholder-only accounts have no EnrollPro portrait', () => {
  assert.equal(
    resolveUserPhotoIdentity({ role: 'STUDENT', employeeId: 'OFF-0001', syncSource: 'LOCAL' }),
    null,
  );
  assert.equal(
    resolveUserPhotoIdentity({ role: 'STUDENT', employeeId: 'LRN-42', syncSource: 'ENROLLPRO' }),
    null,
  );
  assert.equal(resolveUserPhotoIdentity({ role: 'TEACHER', employeeId: '' }), null);
  assert.equal(resolveUserPhotoIdentity(null), null);
});

test('M7 single: a missing portrait (404) resolves to null and is cached', async () => {
  const originalFetch = globalThis.fetch;
  const originalBase = process.env.ENROLLPRO_BASE_URL;
  const originalKey = process.env.ENROLLPRO_INTEGRATION_API_KEY;
  let calls = 0;

  process.env.ENROLLPRO_BASE_URL = 'https://media.example/api';
  process.env.ENROLLPRO_INTEGRATION_API_KEY = 'test-key';
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    calls += 1;
    assert.equal(
      String(input),
      'https://media.example/api/v1/media/signed-url/learner/109000000001',
    );
    const headers = (init?.headers ?? {}) as Record<string, string>;
    assert.equal(headers['x-integration-key'], 'test-key');
    return new Response(JSON.stringify({ code: 'NOT_FOUND', message: 'no photo' }), {
      status: 404,
      headers: { 'Content-Type': 'application/json' },
    });
  }) as typeof fetch;

  try {
    assert.equal(await getSignedPhoto('learner', '109000000001'), null);
    assert.equal(await getSignedPhoto('student', '109000000001'), null);
    assert.equal(calls, 1);
  } finally {
    globalThis.fetch = originalFetch;
    if (originalBase === undefined) delete process.env.ENROLLPRO_BASE_URL;
    else process.env.ENROLLPRO_BASE_URL = originalBase;
    if (originalKey === undefined) delete process.env.ENROLLPRO_INTEGRATION_API_KEY;
    else process.env.ENROLLPRO_INTEGRATION_API_KEY = originalKey;
  }
});

test('M8 batch: posts once, absolutizes URLs, and keeps nulls for missing portraits', async () => {
  const originalFetch = globalThis.fetch;
  const originalBase = process.env.ENROLLPRO_BASE_URL;
  const originalKey = process.env.ENROLLPRO_INTEGRATION_API_KEY;

  process.env.ENROLLPRO_BASE_URL = 'https://media.example/api';
  process.env.ENROLLPRO_INTEGRATION_API_KEY = 'test-key';
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    assert.equal(String(input), 'https://media.example/api/v1/media/signed-urls');
    assert.equal(init?.method, 'POST');
    assert.deepEqual(JSON.parse(String(init?.body)), {
      items: [
        { entityType: 'learner', id: '109000000002' },
        { entityType: 'teacher', id: '2000088' },
      ],
    });
    return new Response(
      JSON.stringify({
        items: [
          {
            id: '109000000002',
            entityType: 'learner',
            signedUrl: '/api/v1/media/file/learner/109000000002?expires=1&sig=x',
            expiresAt: '2099-01-01T00:00:00.000Z',
          },
          { id: '2000088', entityType: 'teacher', signedUrl: null, expiresAt: null },
        ],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  }) as typeof fetch;

  try {
    const photos = await getBatchSignedPhotos([
      { entityType: 'learner', id: '109000000002' },
      { entityType: 'teacher', id: '2000088' },
    ]);

    assert.deepEqual(photos, [
      {
        entityType: 'learner',
        id: '109000000002',
        signedUrl: 'https://media.example/api/v1/media/file/learner/109000000002?expires=1&sig=x',
        expiresAt: '2099-01-01T00:00:00.000Z',
      },
      {
        entityType: 'teacher',
        id: '2000088',
        signedUrl: null,
        expiresAt: null,
      },
    ]);
  } finally {
    globalThis.fetch = originalFetch;
    if (originalBase === undefined) delete process.env.ENROLLPRO_BASE_URL;
    else process.env.ENROLLPRO_BASE_URL = originalBase;
    if (originalKey === undefined) delete process.env.ENROLLPRO_INTEGRATION_API_KEY;
    else process.env.ENROLLPRO_INTEGRATION_API_KEY = originalKey;
  }
});
