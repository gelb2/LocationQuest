// 정본: [방문 통계](../../../OPERATOR-SECURITY-CANON.md#방문-통계)
// App editions replace this whole module. No cross-origin redirect or account cookie.
export function visitTransport(site = location, post = fetch) {
  if (site.protocol !== 'https:' || ['localhost', '127.0.0.1', '[::1]', 'tauri.localhost'].includes(site.hostname)) return;
  let paused = 0;
  return async signal => {
    if (Date.now() < paused) return;
    const response = await post('/api/visits', { method: 'POST', mode: 'same-origin', credentials: 'omit',
      referrerPolicy: 'origin', redirect: 'error', keepalive: true, body: JSON.stringify(signal) });
    if (response.status === 429) paused = Date.now() + 900_000;
  };
}
