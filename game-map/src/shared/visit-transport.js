// 정본: [방문 통계](../../../OPERATOR-SECURITY-CANON.md#방문-통계)
// App editions replace this whole module. No cross-origin redirect or account cookie.
export function visitTransport() {
  if (location.protocol !== 'https:' || ['localhost', '127.0.0.1', '[::1]', 'tauri.localhost'].includes(location.hostname)) return;
  return signal => fetch('/api/visits', { method: 'POST', mode: 'same-origin', credentials: 'omit',
    referrerPolicy: 'origin', redirect: 'error', keepalive: true, body: JSON.stringify(signal) });
}
