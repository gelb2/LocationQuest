// 정본: [설정과 라이선스](../../../design/UI-CANON.md#설정과-라이선스)
import software from '../../../src/shared/licenses/software.json' with { type: 'json' };
import catalog from '../../../src/shared/licenses/map.json' with { type: 'json' };
import seoul from '../../../src/shared/licenses/seoul-sources.json' with { type: 'json' };
import clock from '../../../src/shared/licenses/timelapse-mit.json' with { type: 'json' };
import notices from '../../../src/shared/licenses/notices.json' with { type: 'json' };
import game from '../../package.json' with { type: 'json' };
import { say } from './copy/index.js';

function child(parent, tag, text) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  parent.append(node);
  return node;
}

// 원자료의 이름과 저작자 표기는 그대로 읽고, 화면의 제목과 단추만 현재 언어로 바꾼다.
function list(parent, heading, rows) {
  child(parent, 'h3', say(heading)).dataset.say = heading;
  const entries = child(parent, 'ul');
  for (const { name, from, url, license, edition, text } of rows) {
    const entry = child(entries, 'li');
    child(entry, 'strong', name);
    const info = [from, !text && license, edition].filter(Boolean);
    if (info.length) child(entry, 'span', info.join(' · '));
    if (url) child(entry, 'small', url).dir = 'ltr';
    if (text) {
      const more = child(entry, 'details');
      child(more, 'summary', license);
      child(more, 'p', text).lang = 'en';
    }
  }
}

function fill(parent) {
  list(parent, '오픈소스', [
    ...software.map(item => ({
      ...item, from: game.dependencies[item.pkg] ?? game.devDependencies[item.pkg], text: notices[item.pkg],
    })),
    { name: 'Three.js r128', license: 'MIT' },
    { name: 'lqm-viewer', from: clock.from, url: clock.url, license: 'MIT', text: clock.license },
    { name: 'Barlow Condensed', license: 'SIL Open Font License 1.1', text: notices['Barlow Condensed'] },
  ]);
  list(parent, '지도 자료', catalog.data);
  child(parent, 'p', catalog.copernicus).lang = 'en';
  list(parent, '서울 지도와 코스', seoul);
  list(parent, '행사와 명소', catalog.events);
}

/** 설정 창을 그대로 써서 전투를 멈춘 채로 읽고, 닫으면 처음 누른 단추에 초점을 돌린다. */
export function mountLicenses(dialog) {
  const open = dialog.querySelector('[data-licenses]'), back = dialog.querySelector('[data-settings]');
  const settings = dialog.querySelector('.settings-body'), page = dialog.querySelector('.license-page');
  const title = dialog.querySelector('#map-sound-title');
  function show(reading) {
    if (reading && !page.firstElementChild) fill(page);
    dialog.toggleAttribute('data-reading', reading);
    settings.hidden = reading;
    back.hidden = page.hidden = !reading;
    title.textContent = say(title.dataset.say = reading ? '오픈소스라이선스' : '설정');
    if (reading) {
      page.scrollTop = 0;
      page.focus({ preventScroll: true });
    } else if (dialog.open) open.focus({ preventScroll: true });
  }
  open.addEventListener('click', () => show(true));
  back.addEventListener('click', () => show(false));
  dialog.addEventListener('cancel', event => {
    if (page.hidden) return;
    event.preventDefault();
    show(false);
  });
  dialog.addEventListener('close', () => { if (!page.hidden) show(false); });
}
