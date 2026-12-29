// 정본: [오프닝](../../design/BATTLE-CANON.md#오프닝)
import assert from 'node:assert/strict';
import test from 'node:test';
import { openDocument } from '../../verification/explore-page/dom.mjs';
import { openingEffects } from './battle/opening/effects.js';
import { markup } from './battle/opening/markup.js';
import {
  T_CNN_START, T_THERMAL, T_CP24_START, T_SIGNAL_LOSS, T_ARD_START, T_ARD_RAMSTEIN, T_OVERRIDE,
  T_BBC_START, T_BBC_FLEET, T_BBC_FIGHTERS, T_BBC_TANKS, T_SEOUL_LOCK, T_END_CARD,
} from './battle/opening/timeline.js';

function capture(canvas) {
  const labels = [];
  const skip = () => {};
  const pen = {
    clearRect() { labels.length = 0; },
    fillText(text) { labels.push(text); },
    save: skip, restore: skip, fillRect: skip, strokeRect: skip, beginPath: skip, moveTo: skip,
    lineTo: skip, stroke: skip, closePath: skip, fill: skip, setLineDash: skip,
  };
  canvas.getContext = () => pen;
  return labels;
}

test('네 방송의 도표는 티커 안에서 그리고 방송 사이의 도표는 기존 효과 화면에서 그린다', () => {
  const doc = openDocument('<html><body></body></html>');
  const root = doc.createElement('div');
  root.innerHTML = markup;
  const canvas = root.querySelector('#fx-canvas');
  const news = root.querySelector('#ticker-wrap').querySelector('#ticker-chart');
  const overlay = capture(canvas), ticker = capture(news);
  const fx = openingEffects(canvas, true);
  const north = 'NA INFRASTRUCTURE // LIVE NODES';
  const markets = 'FRANKFURT DAX // ECB LIQUIDITY';
  const mobilization = '8-NATION MOBILIZATION // INDEX';
  for (const [width, height, safe] of [[912, 420, 59], [1366, 1024, 0]]) {
    fx.resize(width, height, safe);
    for (const [time, title, intermission] of [
      [T_CNN_START, north], [T_THERMAL, north], [T_CP24_START, north], [T_SIGNAL_LOSS],
      [T_ARD_START, markets], [T_ARD_RAMSTEIN, markets],
      [T_OVERRIDE, undefined, 'SUB-AGENT [GEO-LLM] // DRIFT'],
      [T_OVERRIDE + 4, undefined, 'SEED MATCH PROBABILITY // SEOUL'],
      [T_BBC_START, mobilization], [T_BBC_FLEET, mobilization], [T_BBC_FIGHTERS, mobilization],
      [T_BBC_TANKS, mobilization], [T_SEOUL_LOCK], [T_END_CARD],
    ]) {
      ticker.length = 0;
      fx.draw(time);
      assert.equal(ticker[0], title, String(time));
      assert.equal(overlay[0], intermission, String(time));
    }
  }
});
