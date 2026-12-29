// 정본: [자치구 소식 받기](../../../../SOURCE-PIPELINE-CANON.md#자치구-소식-받기)
// 서버 운영 알림 전송기. 웹훅이 비어 있거나 전송이 실패해도 본 작업을 중단하지 않는다.
import { redactSecrets } from './r2-s3.mjs';

const SUPPORTED_KINDS = new Set(['slack', 'discord', 'ntfy', 'generic']);

function formatWebhook(kind, { title, body, dedupeKey, level }) {
  const tag = String(level ?? 'error').toUpperCase();
  const safeTitle = String(title ?? 'LocationQuest 알림').slice(0, 200);
  const safeBody = String(body ?? '').slice(0, 1800);
  if (kind === 'slack') {
    return {
      headers: { 'content-type': 'application/json; charset=utf-8' },
      body: JSON.stringify({ text: `*[${tag}] ${safeTitle}*\n${safeBody}` }),
    };
  }
  if (kind === 'discord') {
    return {
      headers: { 'content-type': 'application/json; charset=utf-8' },
      body: JSON.stringify({ content: `**[${tag}] ${safeTitle}**\n${safeBody}`.slice(0, 1950) }),
    };
  }
  if (kind === 'ntfy') {
    const headers = {
      'content-type': 'text/plain; charset=utf-8',
      Title: safeTitle.replace(/[\r\n]+/gu, ' '),
      Priority: level === 'error' ? 'high' : 'default',
    };
    if (dedupeKey) headers['X-Dedupe-Key'] = String(dedupeKey).replace(/[\r\n]+/gu, '');
    return { headers, body: safeBody };
  }
  return {
    headers: { 'content-type': 'application/json; charset=utf-8' },
    body: JSON.stringify({
      title: safeTitle,
      body: safeBody,
      level: level ?? 'error',
      dedupeKey: dedupeKey ?? null,
      timestamp: new Date().toISOString(),
    }),
  };
}

/** 운영 웹훅으로 HTTPS 알림을 보낸다. 설정이 없거나 실패해도 예외를 던지지 않는다. */
export async function sendAlert(
  { title, body, dedupeKey, level = 'error' },
  {
    url = process.env.LQ_OPS_ALERT_WEBHOOK_URL?.trim(),
    kind = process.env.LQ_OPS_ALERT_WEBHOOK_KIND?.trim() || 'generic',
    token = process.env.LQ_OPS_ALERT_WEBHOOK_TOKEN?.trim(),
    fetcher = fetch,
    tell = () => {},
    timeoutMs = 8_000,
  } = {},
) {
  if (!url) return { sent: false, reason: 'unconfigured' };
  const secrets = [token, url].filter(Boolean);
  const clean = text => redactSecrets(text, secrets);

  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    tell('알림 전송 건너뜀: 잘못된 웹훅 주소');
    return { sent: false, reason: 'invalid_url' };
  }
  const localHttp = parsed.protocol === 'http:' && (parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost');
  if (parsed.protocol !== 'https:' && !localHttp) {
    tell('알림 전송 건너뜀: HTTPS 주소만 허용');
    return { sent: false, reason: 'insecure_url' };
  }

  const normalizedKind = SUPPORTED_KINDS.has(kind.toLowerCase()) ? kind.toLowerCase() : 'generic';
  const payload = formatWebhook(normalizedKind, { title, body, dedupeKey, level });
  const headers = { ...payload.headers };
  if (token) headers.authorization = `Bearer ${token}`;

  try {
    const response = await fetcher(parsed.toString(), {
      method: 'POST',
      headers,
      body: payload.body,
      redirect: 'error',
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) {
      const reason = `http_${response.status}`;
      tell(`알림 전송 실패: HTTP ${response.status}`);
      return { sent: false, status: response.status, reason };
    }
    return { sent: true, status: response.status, reason: 'ok' };
  } catch (error) {
    const reason = clean(error?.message ?? String(error));
    tell(`알림 전송 실패: ${reason}`);
    return { sent: false, reason };
  }
}

if (import.meta.main ?? process.argv[1] === new URL(import.meta.url).pathname) {
  const [title, body, level = 'error', dedupeKey] = process.argv.slice(2);
  const result = await sendAlert({ title: title || 'LocationQuest 자치구 소식', body: body || '', level, dedupeKey }, { tell: line => console.error(line) });
  console.log(JSON.stringify(result));
}
