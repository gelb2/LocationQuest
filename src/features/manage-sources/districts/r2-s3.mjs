// 정본: [Cloudflare R2 지도 저장소](../../../../INFRASTRUCTURE-MIGRATION-CANON.md#cloudflare-r2-지도-저장소)
// 의존성 없는 Cloudflare R2 S3 호환(AWS SigV4) 클라이언트.
import { createHash, createHmac } from 'node:crypto';

const EMPTY_SHA256 = 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';
const NO_RETRY_STATUSES = new Set([400, 401, 403, 404, 412]);
const RETRY_STATUSES = new Set([429, 500, 502, 503, 504]);
const defaultSleep = ms => new Promise(done => setTimeout(done, ms));

const sha256Hex = data => createHash('sha256').update(data).digest('hex');
const hmac = (key, data) => createHmac('sha256', key).update(data).digest();
const hmacHex = (key, data) => createHmac('sha256', key).update(data).digest('hex');

export function encodeRfc3986(value) {
  return encodeURIComponent(String(value)).replace(/[!'()*]/gu, ch => '%' + ch.charCodeAt(0).toString(16).toUpperCase());
}

export function encodeKey(key) {
  return String(key).replace(/^\/+/u, '').split('/').map(encodeRfc3986).join('/');
}

/** 문자열에서 비밀값을 제거한다. */
export function redactSecrets(text, secrets = []) {
  let out = String(text ?? '');
  for (const secret of secrets) {
    if (typeof secret === 'string' && secret.length >= 4) out = out.split(secret).join('[REDACTED]');
  }
  out = out.replace(/Credential=[^/\s,]+/gu, 'Credential=[REDACTED]');
  out = out.replace(/Signature=[a-f0-9]{16,}/giu, 'Signature=[REDACTED]');
  out = out.replace(/Bearer\s+[A-Za-z0-9._~+/=-]{8,}/giu, 'Bearer [REDACTED]');
  return out;
}

function formatAmzDate(date) {
  const d = date instanceof Date ? date : new Date(date);
  const pad = (n, len = 2) => String(n).padStart(len, '0');
  const dateStamp = `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}`;
  const timeStamp = `${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}`;
  return { dateStamp, amzDate: `${dateStamp}T${timeStamp}Z` };
}

function toBytes(body) {
  if (body === undefined || body === null || body === '') return Buffer.alloc(0);
  if (Buffer.isBuffer(body)) return body;
  if (body instanceof Uint8Array) return Buffer.from(body.buffer, body.byteOffset, body.byteLength);
  return Buffer.from(String(body), 'utf8');
}

function canonicalQueryString(searchParams) {
  const pairs = [];
  for (const [k, v] of searchParams.entries()) pairs.push([encodeRfc3986(k), encodeRfc3986(v)]);
  pairs.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0));
  return pairs.map(([k, v]) => `${k}=${v}`).join('&');
}

/** AWS SigV4 요청 서명(단위 시험용 결정적 헬퍼 포함). */
export function signRequest({
  method,
  url,
  headers = {},
  body = '',
  accessKeyId,
  secretAccessKey,
  region = 'auto',
  service = 's3',
  now = new Date(),
}) {
  const parsed = new URL(url);
  const bytes = toBytes(body);
  const payloadHash = bytes.length ? sha256Hex(bytes) : EMPTY_SHA256;
  const { dateStamp, amzDate } = formatAmzDate(now);

  const normalized = {};
  for (const [k, v] of Object.entries(headers)) {
    if (v === undefined || v === null) continue;
    normalized[k.toLowerCase()] = String(v).trim().replace(/\s+/gu, ' ');
  }
  normalized.host = parsed.host;
  normalized['x-amz-content-sha256'] = payloadHash;
  normalized['x-amz-date'] = amzDate;

  const sortedKeys = Object.keys(normalized).sort();
  const canonicalHeaders = sortedKeys.map(k => `${k}:${normalized[k]}\n`).join('');
  const signedHeaders = sortedKeys.join(';');
  const canonicalQuery = canonicalQueryString(parsed.searchParams);
  const canonicalRequest = [
    method.toUpperCase(),
    parsed.pathname,
    canonicalQuery,
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join('\n');

  const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;
  const stringToSign = ['AWS4-HMAC-SHA256', amzDate, credentialScope, sha256Hex(canonicalRequest)].join('\n');
  const kDate = hmac('AWS4' + secretAccessKey, dateStamp);
  const kRegion = hmac(kDate, region);
  const kService = hmac(kRegion, service);
  const kSigning = hmac(kService, 'aws4_request');
  const signature = hmacHex(kSigning, stringToSign);
  const authorization = `AWS4-HMAC-SHA256 Credential=${accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const outHeaders = { ...normalized, authorization };
  delete outHeaders.host;

  return {
    url: parsed.toString(),
    headers: outHeaders,
    canonicalRequest,
    stringToSign,
    signature,
    payloadHash,
    amzDate,
    authorization,
  };
}

function unescapeXml(value) {
  return String(value)
    .replace(/&amp;/gu, '&')
    .replace(/&lt;/gu, '<')
    .replace(/&gt;/gu, '>')
    .replace(/&quot;/gu, '"')
    .replace(/&apos;/gu, "'");
}

function xmlTag(xml, tag) {
  const match = new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`, 'u').exec(xml);
  return match ? unescapeXml(match[1]) : undefined;
}

function parseListObjectsXml(xml) {
  const objects = [];
  for (const match of xml.matchAll(/<Contents>([\s\S]*?)<\/Contents>/gu)) {
    const block = match[1];
    const key = xmlTag(block, 'Key');
    if (key === undefined) continue;
    objects.push({
      key,
      size: Number(xmlTag(block, 'Size') ?? 0),
      etag: xmlTag(block, 'ETag')?.replace(/^"|"$/gu, ''),
      lastModified: xmlTag(block, 'LastModified'),
    });
  }
  const truncated = xmlTag(xml, 'IsTruncated') === 'true';
  const nextToken = xmlTag(xml, 'NextContinuationToken');
  return { objects, truncated, nextToken };
}

function retryDelayMs(attempt, retryAfter, random) {
  if (retryAfter) {
    const seconds = Number(retryAfter);
    if (Number.isFinite(seconds) && seconds >= 0) return Math.min(30_000, Math.round(seconds * 1000));
    const dateMs = Date.parse(retryAfter) - Date.now();
    if (Number.isFinite(dateMs) && dateMs > 0) return Math.min(30_000, dateMs);
  }
  const base = 300 * 2 ** (attempt - 1);
  return Math.round(base * (0.8 + 0.4 * random()));
}

/** 환경 변수에서 R2 S3 자격 증명을 읽는다. 하나라도 없으면 null. */
export function r2ConfigFromEnv(env = process.env) {
  const accountId = env.LQ_R2_ACCOUNT_ID?.trim() || env.CLOUDFLARE_ACCOUNT_ID?.trim();
  const accessKeyId = env.R2_ACCESS_KEY_ID?.trim();
  const secretAccessKey = env.R2_SECRET_ACCESS_KEY?.trim();
  if (!accountId || !accessKeyId || !secretAccessKey) return null;
  return { accountId, accessKeyId, secretAccessKey };
}

/** Cloudflare R2 S3 호환 클라이언트를 만든다. */
export function createR2Client({
  accountId,
  accessKeyId,
  secretAccessKey,
  region = 'auto',
  endpoint,
  fetcher = fetch,
  sleep = defaultSleep,
  now = () => new Date(),
  random = Math.random,
  maxAttempts = 3,
  timeoutMs = 30_000,
} = {}) {
  if (!accountId || !accessKeyId || !secretAccessKey) {
    throw new Error('R2 S3 자격 증명(accountId, accessKeyId, secretAccessKey)이 필요합니다');
  }
  const baseUrl = (endpoint ?? `https://${accountId}.r2.cloudflarestorage.com`).replace(/\/+$/u, '');
  const secrets = [accessKeyId, secretAccessKey];
  const redact = text => redactSecrets(text, secrets);

  function objectUrl(bucket, key) {
    return `${baseUrl}/${encodeRfc3986(bucket)}/${encodeKey(key)}`;
  }

  async function send(method, url, { headers = {}, body = '' } = {}) {
    const bodyBytes = toBytes(body);
    const hasBody = method !== 'GET' && method !== 'HEAD' && method !== 'DELETE' && bodyBytes.length > 0;
    let lastError;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      const signed = signRequest({
        method,
        url,
        headers,
        body: bodyBytes,
        accessKeyId,
        secretAccessKey,
        region,
        service: 's3',
        now: now(),
      });
      try {
        const response = await fetcher(signed.url, {
          method,
          headers: signed.headers,
          body: hasBody ? bodyBytes : undefined,
          redirect: 'error',
          signal: AbortSignal.timeout(timeoutMs),
        });
        if (RETRY_STATUSES.has(response.status) && attempt < maxAttempts) {
          await response.arrayBuffer().catch(() => {});
          await sleep(retryDelayMs(attempt, response.headers?.get?.('retry-after'), random));
          continue;
        }
        return response;
      } catch (error) {
        lastError = error;
        if (attempt >= maxAttempts) {
          const clean = new Error(`R2 요청 실패(${method}): ${redact(error?.message ?? String(error))}`);
          clean.code = error?.code ?? 'R2_NETWORK_ERROR';
          throw clean;
        }
        await sleep(retryDelayMs(attempt, null, random));
      }
    }
    throw new Error(`R2 요청 실패(${method}): ${redact(lastError?.message ?? 'unknown')}`);
  }

  async function failResponse(action, response) {
    const snippet = await response.text().catch(() => '');
    const error = new Error(`R2 ${action} 실패 (HTTP ${response.status}): ${redact(snippet.slice(0, 240))}`);
    error.status = response.status;
    error.retryable = !NO_RETRY_STATUSES.has(response.status) && RETRY_STATUSES.has(response.status);
    throw error;
  }

  const normalizeEtag = value => (typeof value === 'string' ? value.replace(/^W\//i, '') : undefined);

  return {
    async getObject(bucket, key) {
      const response = await send('GET', objectUrl(bucket, key), { headers: { 'accept-encoding': 'identity' } });
      if (response.status === 404) return { ok: false, status: 404, notFound: true };
      if (!response.ok) await failResponse(`getObject(${key})`, response);
      const body = Buffer.from(await response.arrayBuffer());
      const etag = normalizeEtag(response.headers?.get?.('etag'));
      return {
        ok: true,
        status: response.status,
        body,
        etag,
        contentType: response.headers?.get?.('content-type') ?? undefined,
        contentLength: body.length,
      };
    },

    async headObject(bucket, key) {
      const response = await send('HEAD', objectUrl(bucket, key), { headers: { 'accept-encoding': 'identity' } });
      if (response.status === 404) return { ok: false, status: 404, exists: false, notFound: true };
      if (!response.ok) await failResponse(`headObject(${key})`, response);
      const rawLength = response.headers?.get?.('content-length');
      return {
        ok: true,
        status: response.status,
        exists: true,
        etag: normalizeEtag(response.headers?.get?.('etag')),
        contentType: response.headers?.get?.('content-type') ?? undefined,
        contentLength: rawLength !== null && rawLength !== undefined ? Number(rawLength) : undefined,
        lastModified: response.headers?.get?.('last-modified') ?? undefined,
      };
    },

    async putObject(bucket, key, body, { contentType, ifNoneMatch, ifMatch } = {}) {
      const headers = {};
      if (contentType) headers['content-type'] = contentType;
      if (ifNoneMatch) headers['if-none-match'] = ifNoneMatch;
      if (ifMatch) headers['if-match'] = normalizeEtag(ifMatch);
      const response = await send('PUT', objectUrl(bucket, key), { headers, body });
      if (response.status === 412) {
        await response.arrayBuffer().catch(() => {});
        return { ok: false, status: 412, preconditionFailed: true };
      }
      if (!response.ok) await failResponse(`putObject(${key})`, response);
      await response.arrayBuffer().catch(() => {});
      return {
        ok: true,
        status: response.status,
        etag: normalizeEtag(response.headers?.get?.('etag')),
      };
    },

    async deleteObject(bucket, key) {
      const response = await send('DELETE', objectUrl(bucket, key));
      if (response.status === 404) return { ok: true, status: 404, notFound: true };
      if (!response.ok) await failResponse(`deleteObject(${key})`, response);
      await response.arrayBuffer().catch(() => {});
      return { ok: true, status: response.status };
    },

    async listObjectsV2(bucket, { prefix = '', maxKeys = 1000 } = {}) {
      const objects = [];
      let token;
      for (;;) {
        const url = new URL(`${baseUrl}/${encodeRfc3986(bucket)}`);
        url.searchParams.set('list-type', '2');
        if (prefix) url.searchParams.set('prefix', prefix);
        if (maxKeys) url.searchParams.set('max-keys', String(maxKeys));
        if (token) url.searchParams.set('continuation-token', token);
        const response = await send('GET', url.toString());
        if (!response.ok) await failResponse(`listObjectsV2(${prefix})`, response);
        const parsed = parseListObjectsXml(await response.text());
        objects.push(...parsed.objects);
        if (!parsed.truncated || !parsed.nextToken) break;
        token = parsed.nextToken;
      }
      return { ok: true, objects };
    },
  };
}
