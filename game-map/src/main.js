// 정본: [공용 지도와 두 모드](../../WEB-ARCHITECTURE-CANON.md#공용-지도와-두-모드)
import { battlePage, explorePage } from '../../src/shared/server/map-entry.mjs';
import { watchRelease } from './mapped/new-release.js';
import { reloadInFront } from './mapped/open-failure.js';
import { openPage } from './shared/entry-pass.js';
import { openPageWork, pageEntry, pageLifetime, savePageState, startPage } from './shared/page-entry.js';

const page = pageEntry();
const { configuration, top } = page;
if (page.tool) {
  const editor = !top && configuration.get('editor') === 'argos';
  const query = new URLSearchParams(location.search);
  void openPage((editor ? battlePage : explorePage) + '?' + query + location.hash, window, { replace: true });
} else {
  startPage(page);
  await openPageWork(async () => {
    await import('./shared/copy/common/register.js');
    const { openLanguage } = await import('./shared/copy/index.js');
    const { mountBoot } = await import('./boot.js');
    const boot = mountBoot();
    if (!boot) throw new Error('첫 화면을 열 수 없습니다.');
    pageLifetime(boot.close);
    watchRelease(() => { if (!boot.loading) reloadInFront(); });
    await openPageWork(async () => {
      await openLanguage();
      await import('./visits.js');
      if (boot.still) return boot.ready();
      const { homeFlight } = await import('./mapped/home-flight.js');
      await homeFlight(boot);
    }, { failed: boot.failed });
  });
  savePageState();
}
