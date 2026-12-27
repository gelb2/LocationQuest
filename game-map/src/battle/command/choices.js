// 정본: [명령 메뉴](../../../../design/BATTLE-CANON.md#명령-메뉴)
// 네 갈래에 놓는 명령: 목적지, 사격, 조종, 시점.
import { directions } from './model.js';

const choice = (label, value, run) => ({ label, value, run });
const fires = { up: 'both', right: 'ground', left: 'air' };
const fireLabels = { both: '전부', ground: '지상', air: '공중', mixed: '포탑별' };

export function addChoices(command, { field, navigation, setTargetMode, targetMode, restore, pause, paused, archive }) {
  const { presets, set, plans } = navigation;
  const running = () => plans?.find(plan => plan.id === navigation.activePlan);
  // 칸은 셋이다. 코스가 더 있으면 앞의 셋만 두고 나머지는 큰 지도에서 고른다.
  const near = plans?.slice(0, 3);
  command.add('up', {
    label: '목적지', get own() { return running()?.own; }, value: () => plans ? running()?.label ?? '신림동' : field.navigation.stops.at(-1)?.name ?? '',
    choices: plans ? {
      ...Object.fromEntries(near.map((plan, i) => [directions[i], { ...choice(plan.label, plan.label, () => navigation.follow(plan)), own: plan.own }])),
      left: choice('큰 지도', '큰 지도', navigation.open),
    } : Object.fromEntries(directions.map((direction, i) => [direction, choice(presets[i].name, presets[i].name, () => set([presets[i]]))])),
  });
  command.add('right', {
    label: '사격', value: () => fireLabels[targetMode()],
    choices: {
      ...Object.fromEntries(Object.entries(fires).map(([dir, mode]) => [dir, choice(fireLabels[mode], fireLabels[mode], () => setTargetMode(mode))])),
      down: { label: '포탑별', value: '포탑별', list: true },
    },
  });
  command.add('down', {
    label: '조종', value: () => field.driveLocked() ? '직접' : '자동',
    choices: {
      up: choice('자동', '자동', () => field.lockDrive(false)),
      down: choice('직접', '직접', () => field.lockDrive(true)),
      right: choice('도시 복구', '', restore),
      left: {
        label: '열람 기록', records: true, stays: paused,
        run() { if (!paused()) pause(false); archive(); },
      },
    },
  });
  const cameraChoices = { up: ['초고도', 'aerial'], left: ['전면', 'hero'], right: ['포수', 'gunner'] };
  command.add('left', {
    label: '시점', value: () => Object.values(cameraChoices).find(([, id]) => document.querySelector(`[data-cam=${id}]`).classList.contains('active'))?.[0] ?? '',
    choices: Object.fromEntries(Object.entries(cameraChoices).map(([dir, [label, id]]) => [
      dir, choice(label, label, () => document.querySelector(`[data-cam=${id}]`).click()),
    ])),
  });
}
