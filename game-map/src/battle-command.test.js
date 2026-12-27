// 정본: [명령 메뉴](../../design/BATTLE-CANON.md#명령-메뉴) · 안내: [지도 전투 조작](../../game-mode/README.md#지도-전투-조작)
import assert from 'node:assert/strict';
import test from 'node:test';
import { makeCommand } from './battle/command.js';
import { shouldHide } from './shared/idle.js';

function fixture() {
  const painted = [];
  let mode = '전부';
  const command = makeCommand((...state) => painted.push(state));
  command.add('right', {
    label: '사격', value: () => mode,
    choices: {
      up: { label: '전부', value: '전부', run: () => { mode = '전부'; } },
      left: { label: '공중', value: '공중', run: () => { mode = '공중'; } },
    },
  });
  return { command, painted, value: () => mode };
}

test('등록한 명령의 두 번째 방향에서 확정한다', () => {
  const { command, painted, value } = fixture();
  command.open();
  assert.equal(command.stage, 1);
  assert.deepEqual([...painted.at(-1)[1].keys()], ['right']);
  command.direction('up');
  assert.equal(command.stage, 1);
  command.direction('right');
  assert.equal(command.stage, 2);
  assert.equal(painted.at(-1)[3], '전부');
  command.direction('left'); // 반대 방향도 두 번째 선택이다.
  assert.equal(command.stage, 3);
  assert.equal(painted.at(-1)[4], 'left');
  assert.equal(value(), '공중');
  command.release();
  assert.equal(command.stage, 3);
  command.direction('up');
  assert.equal(value(), '공중');
  command.close();
  assert.equal(command.stage, 0);
});

test('탭을 떼도 메뉴가 남고 방향을 누른 채 떼면 미완료 명령을 취소한다', () => {
  const { command, value } = fixture();
  command.press();
  command.direction('right', true);
  command.release();
  assert.equal(command.stage, 1);
  command.press();
  command.release();
  assert.equal(command.stage, 0);
  command.press();
  command.direction('right');
  command.direction('left', true);
  assert.equal(command.stage, 2);
  command.release();
  assert.equal(command.stage, 0);
  command.open();
  command.direction('right');
  command.close(); // 창의 blur 처리
  command.direction('left');
  assert.equal(command.stage, 0);
  assert.equal(value(), '전부');
});

test('포탑별 목록은 손을 떼도 방향 입력을 받다가 닫힌다', () => {
  const moves = [];
  const command = makeCommand(() => {}, direction => moves.push(direction));
  command.add('right', { label: '사격', value: () => '포탑별', choices: { down: { list: true } } });
  command.open();
  command.direction('right');
  command.direction('down');
  command.release();
  command.direction('down');
  command.direction('left');
  command.direction('right', true);
  command.close();
  command.direction('right');
  assert.deepEqual(moves, ['down', 'left']);
});

test('3초가 지나고 조작 중인 사람이 없을 때만 조작을 숨긴다', () => {
  const quiet = [false, false, false, false, false];
  assert.equal(shouldHide(2999, ...quiet), false);
  assert.equal(shouldHide(3000, ...quiet), true);
  for (let i = 0; i < quiet.length; i++) {
    const active = quiet.slice(); active[i] = true;
    assert.equal(shouldHide(9000, ...active), false);
  }
});
