// 정본: [오프닝](../../../../design/BATTLE-CANON.md#오프닝)
// 잡음 줄, 그래프, 번쩍임. 그리는 값은 오프닝 v9의 숫자 그대로다.
import { ARD_DUR, BBC_DUR, T_ARD_START, T_BBC_START, T_CNN_START, T_OVERRIDE, T_SEOUL_LOCK, T_SIGNAL_LOSS } from './timeline.js';

function drawChart(ctx, x, y, w, h, title, values, color, highlightCut = -1, cutLabel = '') {
  ctx.save();
  ctx.fillStyle = 'rgba(7, 9, 13, 0.82)';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x, y, w, h);

  ctx.strokeStyle = 'rgba(255,255,255,0.06)';
  for (let i = 1; i < 4; i++) {
    const gy = y + (h * i) / 4;
    ctx.beginPath(); ctx.moveTo(x, gy); ctx.lineTo(x + w, gy); ctx.stroke();
  }

  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 10px ui-monospace, Menlo, monospace';
  ctx.fillText(title, x + 8, y + 15);

  if (values.length > 1) {
    ctx.beginPath();
    for (let i = 0; i < values.length; i++) {
      const px = x + 8 + ((w - 16) * i) / (values.length - 1);
      const py = y + h - 10 - values[i] * (h - 32);
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.lineTo(x + w - 8, y + h - 10);
    ctx.lineTo(x + 8, y + h - 10);
    ctx.closePath();
    ctx.fillStyle = color === '#e5252a' ? 'rgba(229,37,42,0.16)' : (color === '#38bdf8' ? 'rgba(56,189,248,0.15)' : 'rgba(245,158,11,0.14)');
    ctx.fill();
  }

  if (highlightCut >= 0 && highlightCut <= 1) {
    const cx = x + 8 + (w - 16) * highlightCut;
    ctx.strokeStyle = '#e5252a';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 3]);
    ctx.beginPath(); ctx.moveTo(cx, y + 20); ctx.lineTo(cx, y + h - 8); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#e5252a';
    ctx.fillText(cutLabel, Math.min(cx + 5, x + w - 76), y + 32);
  }
  ctx.restore();
}

/** `still` 은 동작 줄이기를 켠 화면이다. 번쩍임과 잡음을 그리지 않는다. */
export function openingEffects(canvas, still) {
  const ctx = canvas.getContext('2d');
  // 도표는 티커가 차지한 높이를 따라간다. 그릴 때마다 글의 크기를 다시 재지 않는다.
  const chart = canvas.parentElement.querySelector('#ticker-chart');
  const plot = chart.getContext('2d');
  let lastChart = '', dirty = true;
  function news(title, values, color, cut, label) {
    const key = `${title}|${values.length}|${cut ?? -1}|${chart.width}x${chart.height}`;
    if (key === lastChart) return;
    lastChart = key;
    plot.clearRect(0, 0, chart.width, chart.height);
    drawChart(plot, 0, 0, chart.width, chart.height, title, values, color, cut, label);
  }
  let flash = 0, glitch = 0, edge = 22;
  return {
    /** `safe` 는 화면 오른쪽에서 카메라 구멍이 가리는 너비다. */
    resize(width, height, safe) {
      canvas.width = Math.min(width, 1280);
      canvas.height = Math.min(height, 720);
      edge = Math.max(22, safe * canvas.width / width);
      lastChart = '';
      dirty = true;
    },
    /** 번쩍임과 잡음의 세기를 정한다. 비워 둔 값은 그대로다. */
    hit(light = flash, noise = glitch) { if (still) return; flash = light; glitch = noise; },
    draw(t) {
      const w = canvas.width, h = canvas.height;
      if (dirty || !still) {
        ctx.clearRect(0, 0, w, h);
        dirty = false;
      }

      const count = Math.floor(32 + glitch * 180);
      if (!still && count > 0) {
        ctx.fillStyle = `rgba(255,255,255,${(0.04 + glitch * 0.24).toFixed(3)})`;
        for (let i = 0; i < count; i++) {
          ctx.fillRect(Math.random() * w, Math.random() * h, 2 + Math.random() * (glitch > 0.2 ? 85 : 3), 1.5);
        }
        dirty = true;
      }

      if (t >= T_CNN_START && t < T_SIGNAL_LOSS) {
        const p = Math.min(1, (t - T_CNN_START) / (T_SIGNAL_LOSS - T_CNN_START));
        const vals = [];
        for (let i = 0; i < 28; i++) {
          const u = i / 27;
          if (u <= p) vals.push(Math.max(0.03, 0.92 - u * 0.92 + Math.sin(i * 2.7) * 0.08));
        }
        news('NA INFRASTRUCTURE // LIVE NODES', vals, '#e5252a');
      } else if (t >= T_ARD_START && t < T_OVERRIDE) {
        const p = Math.min(1, (t - T_ARD_START) / ARD_DUR);
        const vals = [];
        for (let i = 0; i < 28; i++) {
          const u = i / 27;
          if (u <= p) {
            const v = u < 0.35 ? 0.86 - u * 0.4 + Math.sin(i * 3.2) * 0.04 : Math.max(0.04, 0.72 - (u - 0.35) * 1.45);
            vals.push(v);
          }
        }
        news('FRANKFURT DAX // ECB LIQUIDITY', vals, '#38bdf8', p > 0.35 ? 0.35 : -1, 'HALTED');
      } else if (t >= T_OVERRIDE && t < T_BBC_START) {
        const dt = t - T_OVERRIDE;
        const cw = Math.min(286, w * 0.32), ch = 104;
        const cx = w - cw - edge, cy = h - ch - 64;
        const vals = [];
        if (dt < 3.2) {
          const p = Math.min(1, dt / 2.9);
          for (let i = 0; i < 26; i++) {
            const u = i / 25;
            if (u <= p) vals.push(u > 0.65 ? 0.05 : Math.min(0.95, 0.2 + u * 1.15 + Math.sin(i * 3.1) * 0.12));
          }
          drawChart(ctx, cx, cy, cw, ch, 'SUB-AGENT [GEO-LLM] // DRIFT', vals, '#e5252a', p > 0.65 ? 0.65 : -1, 'TERMINATED');
        } else {
          const p = Math.min(1, (dt - 3.2) / 2.6);
          for (let i = 0; i < 26; i++) {
            const u = i / 25;
            if (u <= p) vals.push(u < 0.7 ? 0.08 + Math.sin(i) * 0.02 : 0.94);
          }
          drawChart(ctx, cx, cy, cw, ch, 'SEED MATCH PROBABILITY // SEOUL', vals, '#f59e0b');
        }
        dirty = true;
      } else if (t >= T_BBC_START && t < T_SEOUL_LOCK) {
        const p = Math.min(1, (t - T_BBC_START) / BBC_DUR);
        const vals = [];
        for (let i = 0; i < 28; i++) {
          const u = i / 27;
          if (u <= p) vals.push(Math.min(0.96, 0.35 + u * 0.62 + Math.sin(i * 4.1) * 0.03));
        }
        news('8-NATION MOBILIZATION // INDEX', vals, '#f59e0b');
      }

      if (flash > 0.01) {
        ctx.fillStyle = `rgba(235, 240, 245, ${Math.min(0.85, flash).toFixed(3)})`;
        ctx.fillRect(0, 0, w, h);
        flash *= 0.80;
        dirty = true;
      }
      glitch *= 0.88;
    },
  };
}
