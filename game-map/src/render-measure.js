import { keepCounts } from './shared/draw-counts.js';
import { say, written } from './shared/copy/index.js';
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
  const scoped = text => view ? say(view) + ' · ' + text : text;
  const reset = () => {
    position = calls = triangles = 0;
    previous = null;
    written(caption, () => {
      const label = scoped(say(waiting));
      if (caption.textContent !== label) caption.textContent = label;
    });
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
      const values={FRAMES:intervals.length,P95:p95.toFixed(1),CALLS:Math.round(calls/position),TRIANGLES:Math.round(triangles/position),TEXTURES:renderer.info.memory.textures};
      written(caption,()=>{caption.textContent=say('{SCOPE} · {FRAMES}프레임 · p95 {P95}ms · 드로콜 {CALLS} · 삼각형 {TRIANGLES} · 텍스처 {TEXTURES}',{SCOPE:scoped(say(reflection)),...values});});
      position=0;calls=0;triangles=0;
    },
    destroy(){
      document.removeEventListener('visibilitychange',reset);
      caption.remove();
    },
  };
}
