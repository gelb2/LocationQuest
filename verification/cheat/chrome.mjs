// 정본: [치트 검증판](../../design/BATTLE-CANON.md#치트-검증판)
import assert from 'node:assert/strict';
import { launchBrowser } from '../browser.mjs';

// Playwright가 헤드리스 Chrome에 넣는 음소거 인수까지 확인한다. 기기 음량은 바꾸지 않는다.
export async function launchGameChrome({ audible, report, args = [] }) {
  const browser = await launchBrowser({
    gpu: true,
    args: ['--use-angle=metal', '--enable-automation', ...args, ...(audible ? [] : ['--mute-audio'])],
    ignoreDefaultArgs: audible ? ['--mute-audio'] : [],
  });
  try {
    const cdp = await browser.newBrowserCDPSession();
    try {
      const flags = (await cdp.send('Browser.getBrowserCommandLine')).arguments;
      const muted = flags.some(flag => flag.split('=')[0] === '--mute-audio');
      report.chromeMuted = muted;
      console.log('Chrome --mute-audio', muted);
      assert.equal(muted, !audible, 'Chrome 출력 설정 불일치');
    } finally {
      await cdp.detach();
    }
    return browser;
  } catch (error) {
    await browser.close();
    throw error;
  }
}
