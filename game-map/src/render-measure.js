import { keepCounts } from '../../game-mode/src/ui/frame-meter.js';
export function measureRendering(host,renderer,reflection){
  const caption=document.createElement('output');
  caption.className='render-measure';
  caption.setAttribute('aria-live','off');
  host.append(caption);
  renderer.info.autoReset=false;
  const intervals=new Float64Array(120);
  let position=0,previous=null,calls=0,triangles=0;
  const waiting = '프레임 표본 수집 중';
  let view = '';
  const scoped = text => view ? view + ' · ' + text : text;
  const reset = () => {
    position = calls = triangles = 0;
    previous = null;
    const label = scoped(waiting);
    if (caption.textContent !== label) caption.textContent = label;
  };
  reset();
  document.addEventListener('visibilitychange',reset);

  return {
    reset,
    setView(label) {
      view = label;
      reset();
    },
    before(){keepCounts(renderer.info);renderer.info.reset();},
    /** `at` is the time of the frame as the browser schedules it, so the gaps are those the screen shows. */
    after(at=performance.now()){
      const now=at;
      if(previous===null){previous=now;return;}
      const elapsed=now-previous;
      previous=now;
      intervals[position++]=elapsed;
      calls+=renderer.info.render.calls;
      triangles+=renderer.info.render.triangles;
      if(position<intervals.length)return;
      intervals.sort();
      const p95=intervals[Math.ceil(intervals.length*.95)-1];
      caption.textContent=scoped(reflection)+' · '+intervals.length+'프레임 · p95 '+p95.toFixed(1)+'ms'
        +' · 드로콜 '+Math.round(calls/position)+' · 삼각형 '+Math.round(triangles/position)
        +' · 텍스처 '+renderer.info.memory.textures;
      position=0;calls=0;triangles=0;
    },
    destroy(){
      document.removeEventListener('visibilitychange',reset);
      caption.remove();
    },
  };
}
