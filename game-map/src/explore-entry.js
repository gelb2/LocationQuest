import { coverLoading } from './shared/loading-cover.js';
import { openPageWork, pageEntry, savePageState, startPage } from './shared/page-entry.js';

const page = pageEntry();
if (page.entered === 'explore' || page.tool) {
  if (page.standalone) {
    document.querySelector('.brand').removeAttribute('href');
    document.querySelector('.bar nav').hidden = true;
    document.getElementById('next').hidden = true;
  }
  startPage(page);
  const { configuration } = page;
  const cover = coverLoading(false);
  await openPageWork(async () => {
    if (configuration.get('scene') === 'illustration') {
      await import('./illustration-main.js');
      cover?.close();
      return;
    }
    await Promise.all([
      import('./shared/copy/common/register.js'), import('./shared/copy/explore/register.js'), import('./ads/register.js'),
    ]);
    const { openLanguage } = await import('./shared/copy/index.js');
    await openLanguage();
    if (!page.tool) await import('./visits.js');
    const { openExplorePage } = await import('./explore/page.js');
    const { adPorts } = await import('./mapped/ad-ports.js');
    await openExplorePage(configuration, cover, adPorts());
  }, { cover });
  savePageState();
}
