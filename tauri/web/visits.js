// 정본: [방문 통계](../../OPERATOR-SECURITY-CANON.md#방문-통계)
// Only the release build can supply an approved destination and its transport.
// No destination is configured. Never send to the local map server.
export function appTransport({ release, enabled, destination, approved, post } = {}) {
  if (release !== true || enabled !== true || typeof post !== 'function' || !approved || destination !== approved) return;
  try {
    const url = new URL(destination);
    if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash || url.href !== destination) return;
    return signal => post(destination, signal);
  } catch { return; }
}

export const visitTransport = () => appTransport();
