import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { launchBrowser } from './browser.mjs';
import { setClock } from './set-clock.mjs';

const base = process.env.LOCATIONQUEST_MAP_URL ?? 'http://127.0.0.1:43934/';
const output = process.env.LOCATIONQUEST_MAP_CAPTURE_DIR;
if (output) mkdirSync(output, { recursive: true });
const browser = await launchBrowser({ headless: true, args:['--enable-unsafe-swiftshader'] });
try {
  for (const [name, viewport] of [
    ['desktop', { width: 1440, height: 900 }],
    ['compact', { width: 390, height: 844 }],
  ]) {
    const context=await browser.newContext({ viewport, reducedMotion:'reduce', deviceScaleFactor:1 });
    const page=await context.newPage();
    const errors=[], layers=[];
    page.on('pageerror', error=>errors.push(error.message));
    page.on('console', message=>{if(message.type()==='error')errors.push(message.text());});
    page.on('request', request=>{if(request.url().includes('/data/gyeongan/'))layers.push(request.url());});
    await page.goto(base+'?view=2d&light=day');
    const host=page.locator('#scene');
    await page.waitForFunction(()=>document.getElementById('scene')?.dataset.mode==='2d');
    await page.waitForFunction(()=>document.querySelector('#scene canvas')?.width>100);
    const revision=await host.getAttribute('data-revision');
    assert.match(revision,/^[a-f0-9]{64}$/);
    assert.equal(await page.locator('.stop:not([hidden])').count(),4);
    await page.locator('[data-landmark="cheongseok"]').click();
    assert.equal(await page.locator('[data-landmark="cheongseok"]').getAttribute('aria-pressed'),'true');
    await page.getByRole('button',{name:'가까이 보기'}).click();
    const light=page.locator('#light');
    assert.equal(await light.innerText(),'노을');
    await light.click();
    if(output)await page.screenshot({path:join(output,name+'-2d-dusk.png')});
    for(const next of ['밤','아침','한낮']){assert.equal(await light.innerText(),next);await light.click();}
    await page.evaluate(()=>scrollTo(0,0));
    if(output)await page.screenshot({path:join(output,name+'-2d.png')});

    await page.getByRole('button',{name:'3D 환경',exact:true}).first().click();
    await page.waitForFunction(()=>document.getElementById('scene')?.dataset.mode==='3d', { timeout:25_000 });
    assert.equal(await host.getAttribute('data-revision'),revision);
    assert.equal(await page.locator('[data-landmark="cheongseok"]').getAttribute('aria-pressed'),'true');
    await page.getByRole('button',{name:'가까이 보기'}).click();
    await page.evaluate(()=>scrollTo(0,0));
    if(output)await page.screenshot({path:join(output,name+'-3d.png')});
    // The 3D map's clock takes the place of the light button.
    assert.equal(await light.isVisible(),false);
    await setClock(page, 1020);
    assert.equal(await page.locator('#timeline .time-now span').innerText(),'17:00');
    if(output)await page.screenshot({path:join(output,name+'-3d-dusk.png')});
    await page.getByRole('button',{name:'2D 환경',exact:true}).first().click();
    await page.waitForFunction(()=>document.getElementById('scene')?.dataset.mode==='2d');
    assert.equal(await page.locator('#scene canvas').count(),1);
    assert.equal(layers.length,8);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),viewport.width);
    assert.deepEqual(errors,[]);
    console.log(name+' '+revision.slice(0,12)+' · 2D/3D 전환, 같은 장소·조명, 목록과 레이어 8요청, 캔버스 1개 확인');
    await context.close();
  }
} finally {
  await browser.close();
}
