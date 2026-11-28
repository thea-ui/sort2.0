/**
 * EnrollPro Companion Media Photo API client.
 *
 * EnrollPro is the single authoritative source of learner and personnel
 * portraits. SORT never stores photo files or raw disk paths: it exchanges a
 * short-lived HMAC-signed URL and hands that URL to the browser for rendering.
 *
 * Contract: EnrollPro COMPANION-MEDIA-PHOTO-API.md (v1.0.0, RA 10173).
 */

const DEFAULT_ENROLLPRO_BASE = 'https://dev-jegs.buru-degree.ts.net/api';
const MEDIA_FETCH_TIMEOUT_MS = 8_000;
const MEDIA_CACHE_TTL_MS = 8 * 60 * 1000;
const NEGATIVE_CACHE_TTL_MS = 5 * 60 * 1000;
const MAX_CACHE_ENTRIES = 2_000;

export const MAX_MEDIA_BATCH_SIZE = 200;

export type MediaEntityType = 'learner' | 'student' | 'teacher' | 'personnel';
export type CanonicalMediaEntityType = 'learner' | 'teacher';

export interface SignedPhoto {
  /** Absolute, time-limited URL for an <img> tag. */
  signedUrl: string;
  expiresAt: string | null;
  expiresInSeconds?: number;
}

export interface PhotoReference {
  entityType: CanonicalMediaEntityType;
  id: string;
  signedUrl: string | null;
  expiresAt: string | null;
}

export interface BatchPhotoRequestItem {
  entityType: MediaEntityType;
  id: string | number;
}

export interface MediaUserRecord {
  role: string;
  employeeId?: string | null;
  enrollproLrn?: string | null;
  syncSource?: string | null;
}

export interface PhotoIdentity {
  entityType: CanonicalMediaEntityType;
  id: string;
}

export interface MediaConfig {
  mediaBase: string;
  origin: string;
  integrationKey: string;
}

interface MediaErrorOptions {
  status?: number;
  code?: string;
  unreachable?: boolean;
  misconfigured?: boolean;
}

export class EnrollProMediaError extends Error {
  status?: number;
  code?: string;
  unreachable: boolean;
  misconfigured: boolean;

  constructor(message: string, options: MediaErrorOptions = {}) {
    super(message);
    this.name = 'EnrollProMediaError';
    this.status = options.status;
    this.code = options.code;
    this.unreachable = options.unreachable === true;
    this.misconfigured = options.misconfigured === true;
  }
}

interface CachedPhoto {
  photo: SignedPhoto | null;
  /** Local cache deadline, never past the signed URL's usable lifetime. */
  expiresAt: number;
}

interface NormalizedRequestItem {
  key: string;
  entityType: CanonicalMediaEntityType;
  id: string;
}

const photoCache = new Map<string, CachedPhoto>();
const inflightSingles = new Map<string, Promise<SignedPhoto | null>>();

/**
 * Resolve EnrollPro media endpoints from the environment. `ENROLLPRO_BASE_URL`
 * is accepted with or without the `/api` suffix (both forms exist in older
 * deployments), and an explicit integration mount always wins.
 */
export function resolveMediaConfig(env: NodeJS.ProcessEnv = process.env): MediaConfig {
  const configuredBase = (env.ENROLLPRO_INTEGRATION_BASE_URL || '').trim().replace(/\/+$/, '');
  const rawBase = (env.ENROLLPRO_BASE_URL || DEFAULT_ENROLLPRO_BASE).trim().replace(/\/+$/, '');
  const base = rawBase || DEFAULT_ENROLLPRO_BASE;

  let mediaBase: string;
  if (configuredBase) {
    mediaBase = `${configuredBase}/media`;
  } else if (/\/integration\/v1$/i.test(base)) {
    mediaBase = `${base}/media`;
  } else if (/\/api$/i.test(base)) {
    mediaBase = `${base}/v1/media`;
  } else {
    mediaBase = `${base}/api/v1/media`;
  }

  const origin = (
    base
      .replace(/\/api\/integration\/v1$/i, '')
      .replace(/\/api$/i, '')
      .replace(/\/+$/, '') || base
  );

  const integrationKey = (
    env.ENROLLPRO_INTEGRATION_API_KEY ||
    env.ENROLLPRO_MEDIA_API_KEY ||
    env.ENROLLPRO_SYNC_SECRET ||
    ''
  ).trim();

  return { mediaBase, origin, integrationKey };
}

/** Map the documented aliases onto the two canonical entity families. */
export function normalizeMediaEntityType(value: unknown): CanonicalMediaEntityType | null {
  const raw = String(value ?? '').trim().toLowerCase();
  if (raw === 'learner' || raw === 'student') return 'learner';
  if (raw === 'teacher' || raw === 'personnel') return 'teacher';
  return null;
}

/**
 * Resolve the EnrollPro identity for a mirrored SORT user. Learners are keyed
 * by LRN, staff by DepEd Employee ID. Local (offline walk-in) accounts have no
 * EnrollPro counterpart, so they always fall back to the initials avatar.
 */
export function resolveUserPhotoIdentity(user: MediaUserRecord | null | undefined): PhotoIdentity | null {
  if (!user || !user.role) return null;
  if (user.syncSource === 'LOCAL') return null;

  if (String(user.role).toUpperCase() === 'STUDENT') {
    const lrn = String(user.enrollproLrn ?? '').trim();
    if (lrn) return { entityType: 'learner', id: lrn };

    const employeeId = String(user.employeeId ?? '').trim();
    // Synced learners without an LRN carry the placeholder "LRN-<externalId>",
    // which is not a resolvable EnrollPro business key.
    if (!employeeId || /^LRN-/i.test(employeeId)) return null;
    return { entityType: 'learner', id: employeeId };
  }

  const employeeId = String(user.employeeId ?? '').trim();
  return employeeId ? { entityType: 'teacher', id: employeeId } : null;
}

function toAbsolutePhotoUrl(signedUrl: string, origin: string): string {
  if (/^https?:\/\//i.test(signedUrl)) return signedUrl;
  return `${origin}${signedUrl.startsWith('/') ? '' : '/'}${signedUrl}`;
}

function readCache(key: string): CachedPhoto | undefined {
  const entry = photoCache.get(key);
  if (!entry) return undefined;
  if (Date.now() >= entry.expiresAt) {
    photoCache.delete(key);
    return undefined;
  }
  return entry;
}

function writeCache(key: string, photo: SignedPhoto | null): void {
  const now = Date.now();
  const defaultTtl = photo ? MEDIA_CACHE_TTL_MS : NEGATIVE_CACHE_TTL_MS;
  const urlExpiry = photo?.expiresAt ? Date.parse(photo.expiresAt) : NaN;

  // Never serve (or keep) a signed URL that is within a minute of expiring:
  // the browser must receive enough remaining validity to load the image.
  const ttl = Number.isFinite(urlExpiry)
    ? Math.min(defaultTtl, Math.max(5_000, urlExpiry - now - 60_000))
    : defaultTtl;

  photoCache.set(key, { photo, expiresAt: now + ttl });

  if (photoCache.size > MAX_CACHE_ENTRIES) {
    const oldestKey = photoCache.keys().next().value;
    if (oldestKey) photoCache.delete(oldestKey);
  }
}

function normalizeRequestItem(item: BatchPhotoRequestItem): NormalizedRequestItem {
  const entityType = normalizeMediaEntityType(item?.entityType);
  const id = String(item?.id ?? '').trim();

  if (!entityType) {
    throw new EnrollProMediaError(
      'Unsupported entityType. Use "learner", "student", "teacher", or "personnel".',
      { status: 400, code: 'BAD_REQUEST' },
    );
  }
  if (!id) {
    throw new EnrollProMediaError('A non-empty entity id is required.', {
      status: 400,
      code: 'BAD_REQUEST',
    });
  }

  return { key: `${entityType}:${id.toLowerCase()}`, entityType, id };
}

function requireConfig(): MediaConfig {
  const config = resolveMediaConfig();
  if (!config.integrationKey) {
    throw new EnrollProMediaError(
      'EnrollPro integration API key is not configured (ENROLLPRO_INTEGRATION_API_KEY / ENROLLPRO_SYNC_SECRET).',
      { code: 'ENROLLPRO_MEDIA_NOT_CONFIGURED', misconfigured: true },
    );
  }
  return config;
}

async function mediaFetch(url: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(url, { ...init, signal: AbortSignal.timeout(MEDIA_FETCH_TIMEOUT_MS) });
  } catch (error: any) {
    throw new EnrollProMediaError(
      `EnrollPro media service unreachable: ${error?.message || 'network error'}`,
      { unreachable: true },
    );
  }
}

async function toMediaError(res: Response): Promise<EnrollProMediaError> {
  let code: string | undefined;
  let message = `EnrollPro media API returned HTTP ${res.status}`;

  try {
    const body = (await res.json()) as { code?: unknown; message?: unknown };
    if (typeof body?.code === 'string') code = body.code;
    if (typeof body?.message === 'string') message = body.message;
  } catch {
    // Non-JSON upstream failures keep the generic message.
  }

  return new EnrollProMediaError(message, { status: res.status, code });
}

async function fetchSinglePhoto(
  entityType: CanonicalMediaEntityType,
  id: string,
): Promise<SignedPhoto | null> {
  const config = requireConfig();
  const res = await mediaFetch(
    `${config.mediaBase}/signed-url/${entityType}/${encodeURIComponent(id)}`,
    {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'x-integration-key': config.integrationKey,
      },
    },
  );

  if (res.status === 404) return null;
  if (!res.ok) throw await toMediaError(res);

  const data = (await res.json().catch(() => null)) as
    | { signedUrl?: unknown; expiresAt?: unknown; expiresInSeconds?: unknown }
    | null;

  if (!data || typeof data.signedUrl !== 'string' || !data.signedUrl) {
    throw new EnrollProMediaError('EnrollPro returned an invalid media response.', {
      status: 502,
      code: 'INVALID_MEDIA_RESPONSE',
    });
  }

  return {
    signedUrl: toAbsolutePhotoUrl(data.signedUrl, config.origin),
    expiresAt: typeof data.expiresAt === 'string' ? data.expiresAt : null,
    ...(typeof data.expiresInSeconds === 'number'
      ? { expiresInSeconds: data.expiresInSeconds }
      : {}),
  };
}

/**
 * Fetch one portrait reference. Returns `null` when the entity exists but has
 * no uploaded photo (EnrollPro HTTP 404), matching the batch contract.
 */
export async function getSignedPhoto(
  entityType: MediaEntityType,
  id: string | number,
): Promise<SignedPhoto | null> {
  const item = normalizeRequestItem({ entityType, id });
  const cached = readCache(item.key);
  if (cached) return cached.photo;

  const inflight = inflightSingles.get(item.key);
  if (inflight) return inflight;

  const promise = fetchSinglePhoto(item.entityType, item.id)
    .then((photo) => {
      writeCache(item.key, photo);
      return photo;
    })
    .finally(() => {
      inflightSingles.delete(item.key);
    });

  inflightSingles.set(item.key, promise);
  return promise;
}

async function fetchBatchPhotos(
  items: NormalizedRequestItem[],
  config: MediaConfig,
): Promise<void> {
  const res = await mediaFetch(`${config.mediaBase}/signed-urls`, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      'x-integration-key': config.integrationKey,
    },
    body: JSON.stringify({
      items: items.map(({ entityType, id }) => ({ entityType, id })),
    }),
  });

  if (!res.ok) throw await toMediaError(res);

  const data = (await res.json().catch(() => null)) as
    | { items?: Array<{ entityType?: unknown; id?: unknown; signedUrl?: unknown; expiresAt?: unknown }> }
    | null;

  if (!data || !Array.isArray(data.items)) {
    throw new EnrollProMediaError('EnrollPro returned an invalid batch media response.', {
      status: 502,
      code: 'INVALID_MEDIA_RESPONSE',
    });
  }

  const resolved = new Map<string, SignedPhoto | null>();
  for (const item of data.items) {
    const entityType = normalizeMediaEntityType(item?.entityType);
    const id = String(item?.id ?? '').trim();
    if (!entityType || !id) continue;

    const signedUrl = typeof item.signedUrl === 'string' && item.signedUrl
      ? toAbsolutePhotoUrl(item.signedUrl, config.origin)
      : null;

    resolved.set(`${entityType}:${id.toLowerCase()}`, signedUrl
      ? {
          signedUrl,
          expiresAt: typeof item.expiresAt === 'string' ? item.expiresAt : null,
        }
      : null);
  }

  // Entities without a portrait (or omitted by EnrollPro) resolve to null, so
  // the batch never aborts because one learner lacks a photo.
  for (const item of items) {
    writeCache(item.key, resolved.get(item.key) ?? null);
  }
}

/**
 * Batch-fetch up to 200 portraits in one EnrollPro roundtrip. Items without a
 * photo (or without an EnrollPro identity) resolve to `signedUrl: null`.
 */
export async function getBatchSignedPhotos(
  requests: BatchPhotoRequestItem[],
): Promise<PhotoReference[]> {
  if (!Array.isArray(requests) || requests.length === 0) {
    throw new EnrollProMediaError('At least one media item is required.', {
      status: 400,
      code: 'BAD_REQUEST',
    });
  }
  if (requests.length > MAX_MEDIA_BATCH_SIZE) {
    throw new EnrollProMediaError(
      `A batch may contain at most ${MAX_MEDIA_BATCH_SIZE} media items.`,
      { status: 400, code: 'BAD_REQUEST' },
    );
  }

  const normalized = requests.map(normalizeRequestItem);
  const missing = new Map<string, NormalizedRequestItem>();

  for (const item of normalized) {
    if (readCache(item.key)) continue;
    missing.set(item.key, item);
  }

  if (missing.size > 0) {
    const config = requireConfig();
    await fetchBatchPhotos([...missing.values()], config);
  }

  return normalized.map((item) => {
    const photo = readCache(item.key)?.photo ?? null;
    return {
      entityType: item.entityType,
      id: item.id,
      signedUrl: photo?.signedUrl ?? null,
      expiresAt: photo?.expiresAt ?? null,
    };
  });
}
