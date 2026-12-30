import { coverLoading } from './shared/loading-cover.js';
import { openPageWork, pageEntry, startPage } from './shared/page-entry.js';
import { goHome } from './shared/entry-pass.js';

const page = pageEntry();
if (page.entered === 'battle') {
  startPage(page);
  const cover = coverLoading(true);
  await openPageWork(async () => {
    await Promise.all([import('./shared/copy/common/register.js'), import('./shared/copy/more/register.js')]);
    const { openLanguage } = await import('./shared/copy/index.js');
    await openLanguage();
    await import('./visits.js');
    const { openBattlePage } = await import('./battle/on-page/page.js');
    const { billboards } = await import('./ads/register-3d.js');
    await openBattlePage(new URLSearchParams(location.search), cover, billboards);
  }, { cover });
} else if (!page.top && page.configuration.get('editor') === 'argos') {
  startPage(page);
  await openPageWork(async () => {
    const { openCourseEditor } = await import('./battle/course-editor.js');
    document.getElementById('boot')?.remove();
    delete document.body.dataset.boot;
    await openCourseEditor(page.configuration);
  });
} else if (page.tool) {
  void goHome(window);
}
