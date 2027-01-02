// 정본: [화면 배치](../../../../design/UI-CANON.md#화면-배치)
// 장소 판의 계절과 날씨 단추. 고른 값은 주소의 `season=`, `sky=` 에 적는다. 2D 지도에서는 숨긴다.
import { say } from '../../shared/copy/index.js';
import { onSeason, seasonUniform, seasons, setSeason } from '../../world-real/season.js';
import { onSky, setSky, skyNow, weathers } from '../../world-real/sky-state.js';

const seasonNames = ['봄', '여름', '가을', '겨울'], weatherNames = { clear: '맑음', cloudy: '흐림', rain: '비' };

function write(element, text) {
  element.dataset.say = text;
  element.textContent = say(text);
}

/** `panel` 의 설정 줄 아래에 단추 두 줄을 놓는다. `show(3D 지도인지)` 로 보이고, 날씨는 `#scene[data-sky]` 에 적어 배경음이 읽는다. */
export function mountSkyKeys(panel, page = document) {
  let shown = false;
  const host = page.getElementById('scene');
  const keep = (name, value) => {
    const address = new URLSearchParams(location.search);
    address.set(name, value);
    history.replaceState(history.state, '', '?' + address);
  };
  const row = (label, values, choose) => {
    const group = page.createElement('div');
    group.className = 'sky-keys';
    group.setAttribute('role', 'group');
    group.dataset.sayLabel = label;
    group.setAttribute('aria-label', say(label));
    group.hidden = true;
    const keys = values.map(value => {
      const key = page.createElement('button');
      key.type = 'button';
      key.addEventListener('click', () => choose(value));
      group.append(key);
      return key;
    });
    return { group, keys };
  };
  const season = row('계절', seasons, value => { setSeason(value); keep('season', value); });
  const weather = row('날씨', weathers, value => { setSky(value); keep('sky', value); });
  const paint = () => {
    season.keys.forEach((key, i) => { write(key, seasonNames[i]); key.setAttribute('aria-pressed', String(i === seasonUniform.value)); });
    weather.keys.forEach((key, i) => {
      // 겨울에 내리는 것은 눈이다.
      write(key, weathers[i] === 'rain' && seasonUniform.value === 3 ? '눈' : weatherNames[weathers[i]]);
      key.setAttribute('aria-pressed', String(weathers[i] === skyNow()));
    });
    if (shown && skyNow() !== 'clear') host.dataset.sky = skyNow();
    else delete host.dataset.sky;
  };
  const stops = [onSeason(paint), onSky(paint)];
  const settings = panel.querySelector('.place-settings');
  settings.after(season.group, weather.group);
  paint();
  return {
    show(on) {
      shown = on;
      season.group.hidden = weather.group.hidden = !on;
      paint();
    },
    dispose() {
      for (const stop of stops) stop();
      season.group.remove();
      weather.group.remove();
    },
  };
}
