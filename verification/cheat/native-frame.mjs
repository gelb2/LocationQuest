// 정본: [치트 검증판](../../design/BATTLE-CANON.md#치트-검증판)
import assert from 'node:assert/strict';

// WebKit page.screenshot injects a <style> tag to sync animations. Keep the site's CSP and
// capture a native JPEG frame instead. A missing frame or a blocked style remains a failure.
export async function nativeFrame(page) {
  const { promise, resolve } = Promise.withResolvers();
  await page.screencast.start({ size: page.viewportSize(), onFrame: ({ data }) => resolve(data) });
  let timer;
  try {
    const timeout = new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error('WebKit 화면 미수신')), 15000);
    });
    const bytes = await Promise.race([promise, timeout]);
    assert.equal(bytes.subarray(0, 3).toString('hex'), 'ffd8ff');
    return bytes;
  } finally {
    clearTimeout(timer);
    await page.screencast.stop();
  }
}
