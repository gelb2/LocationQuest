import assert from 'node:assert/strict';
import test from 'node:test';
import { hot } from '../scripts/trace.mjs';

// Instruments 는 같은 값을 처음에만 `id` 로 적고 그다음 줄부터 `ref` 로 적는다. 둘째 줄은 프로세스와 함수를 모두 `ref` 로 부른다.
// 함수 이름의 `<`, `>` 는 `&lt;`, `&gt;` 로 적혀 온다. 풀지 않고 적던 앞 판은 여기서 이름이 달라 실패한다.
const xml = `<trace-query-result><node><schema name="time-profile"/>
<row><sample-time id="1" fmt="00:01">1</sample-time><thread id="2" fmt="Main Thread (22)"><tid id="3" fmt="22">22</tid><process id="4" fmt="com.apple.WebKit.WebContent (22)"><pid id="5" fmt="22">22</pid></process></thread><weight id="6" fmt="1.00 ms">1000000</weight><backtrace id="7"><frame id="8" name="WTF::HashMap&lt;int&gt;::find" addr="0x1"><binary id="9" name="JavaScriptCore"/></frame><frame id="10" name="main" addr="0x2"/></backtrace></row>
<row><sample-time ref="1"/><thread ref="2"/><weight ref="6"/><backtrace id="11"><frame ref="10"/></backtrace></row>
<row><sample-time ref="1"/><thread id="12" fmt="GPU (33)"><process id="13" fmt="com.apple.WebKit.GPU (33)"/></thread><weight id="14" fmt="2.00 ms">2000000</weight><backtrace ref="7"/></row>
</node></trace-query-result>`;

test('`ref` 로만 적힌 줄도 같은 프로세스와 함수에 더하고, 함수 자신과 부른 것까지를 나눈다', () => {
  const out = hot(xml), web = out.get('com.apple.WebKit.WebContent (22)'), gpu = out.get('com.apple.WebKit.GPU (33)');
  assert.deepEqual([...out.keys()], ['com.apple.WebKit.WebContent (22)', 'com.apple.WebKit.GPU (33)']);
  assert.equal(web.all, 2e6);
  assert.deepEqual([...web.self], [['WTF::HashMap<int>::find', 1e6], ['main', 1e6]]);
  assert.deepEqual([...web.total], [['WTF::HashMap<int>::find', 1e6], ['main', 2e6]]);
  assert.deepEqual([...gpu.self], [['WTF::HashMap<int>::find', 2e6]]);
});

test('새 호출 목록과 이전 목록에서 웹과 GPU의 함수별 시간이 같다', () => {
  const tagged = xml.replaceAll('backtrace', 'tagged-backtrace');
  assert.deepEqual(hot(tagged), hot(xml));
});

test('두 형식이 섞여도 다른 형식의 줄에 나온 함수를 참조한다', () => {
  const mixed = xml.replace('<backtrace id="11"', '<tagged-backtrace id="11"')
    .replace('<frame ref="10"/></backtrace>', '<frame ref="10"/></tagged-backtrace>');
  assert.deepEqual(hot(mixed), hot(xml));
});
