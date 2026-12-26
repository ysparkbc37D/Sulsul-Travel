/* 변경 이력 창 회귀(v2.7.5). 실제 클릭으로 확인한다.
 * 1) 앱을 시작할 때 이력을 받지 않고, 창을 처음 열 때 한 번만 받는다. 지금 버전이 맨 위에 있다.
 * 2) 처음에는 20개만 보이고, 더 보기를 누르면 모두 나오며 초점이 이어지는 기록으로 간다. HTML처럼 보이는 글은 글자로 보인다.
 * 3) 받지 못하면 까닭과 다시 받기 버튼이 나오고, 누르면 목록이 나온다.
 * 4) 설정·여행 도구에서 열면 앞 창과 메뉴가 닫힌다.
 * 5) 한 번도 열지 않은 설치본도 오프라인에서 열린다. */
const {chromium}=require('./helpers/playwright.cjs');
const {until}=require('./helpers/until.cjs');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const types={'.html':'text/html; charset=utf-8','.js':'application/javascript','.mjs':'application/javascript','.css':'text/css','.png':'image/png','.json':'application/json','.woff2':'font/woff2','.ico':'image/x-icon','.webmanifest':'application/manifest+json','.svg':'image/svg+xml'};
const server=http.createServer((req,res)=>{
  const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname),file=path.resolve(root,'.'+(pathname==='/'?'/index.html':pathname));
  if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}
  fs.readFile(file,(error,content)=>{if(error){res.writeHead(404).end();return;}res.setHeader('Cache-Control','no-store');res.setHeader('Content-Type',types[path.extname(file)]||'application/octet-stream');res.end(content);});
});
const results=[];
async function check(name,run){try{results.push({name,passed:true,details:await run()});}catch(error){results.push({name,passed:false,error:String(error.stack||error).slice(0,1200)});}}


(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin=`http://127.0.0.1:${server.address().port}`,browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH}),errors=[];
  async function open({mode='ok',serviceWorkers='block'}={}){
    const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers,timezoneId:'Asia/Seoul'}),page=await context.newPage(),state={mode,requests:0};
    page.setDefaultTimeout(8000);page.on('pageerror',error=>errors.push(error.message));
    if(serviceWorkers==='block')await context.route('**/*',route=>{
      const url=new URL(route.request().url());if(url.origin!==origin)return route.abort();
      if(!url.pathname.endsWith('/version-history.js'))return route.continue();
      state.requests++;return state.mode==='fail'?route.abort():route.continue();
    });
    await page.goto(origin+'/',{waitUntil:serviceWorkers==='block'?'networkidle':'load'});await page.waitForFunction(()=>window.SulsulShell?.started);
    await page.addStyleTag({content:'*,*::before,*::after{animation:none!important;transition:none!important;scroll-behavior:auto!important}'});
    return {context,page,state,entries:page.locator('#version-history-list .version-entry'),isOpen:id=>page.locator('#'+id).evaluate(element=>!element.classList.contains('sheet-closed'))};
  }
  try{
    const t=await open(),{page,state,entries}=t;
    await check('시작할 때 받지 않고, 배지를 누르면 지금 버전부터 20개를 보인다',async()=>{
      assert.equal(state.requests,0);assert.equal(await page.evaluate(()=>SulsulTravel.VersionHistory),undefined);
      await page.locator('#app-ver-badge').click();await entries.first().waitFor();
      assert.equal(state.requests,1);assert.equal(await entries.count(),20);
      assert.equal(await entries.first().locator('.version-entry-number').textContent(),await page.evaluate(()=>'v'+APP_VER));
      assert.equal(await page.locator('.version-entry-now').count(),1);assert.equal(await page.locator('#version-history-list').getAttribute('aria-busy'),'false');
      const close=await page.getByRole('button',{name:'변경 이력 닫기'}).boundingBox();assert.ok(close.width>=44&&close.height>=44,JSON.stringify(close));return close;
    });
    await check('더 보기를 누르면 모두 나오고 초점이 이어지며, 글은 글자로 들어간다',async()=>{
      await page.locator('.version-more').click();
      const total=await page.evaluate(()=>SulsulTravel.VersionHistory.length);assert.equal(await entries.count(),total);assert.ok(total>=164);
      assert.equal(await page.evaluate(()=>[...document.querySelectorAll('.version-entry')].indexOf(document.activeElement)),20);
      assert.equal(await page.locator('.version-more').count(),0);
      const tags=await page.locator('#version-history-list *').evaluateAll(list=>[...new Set(list.map(e=>e.tagName))].sort());
      assert.deepEqual(tags,['B','CODE','DIV','H4','LI','OL','P','SPAN','TIME']);
      assert.ok(await entries.filter({hasText:'<select>'}).count(),'HTML처럼 보이는 글이 그대로 보인다');
      assert.equal(await page.locator('#version-history-list').evaluate(e=>/\*\*|`/.test(e.textContent)),false,'표시 기호가 남지 않는다');
      for(const width of [320,390]){await page.setViewportSize({width,height:844});assert.ok(await page.locator('#version-history-list').evaluate(e=>e.scrollWidth<=e.clientWidth+1),String(width));}
      return total;
    });
    await check('다시 열면 새로 받지 않고 맨 위부터 보인다',async()=>{
      await page.evaluate(()=>closeModal('modal-version-history',true));await page.locator('#app-ver-badge').click();
      await page.waitForFunction(()=>document.querySelectorAll('.version-entry').length===20);assert.equal(state.requests,1);
      assert.equal(await page.locator('#version-history-list').evaluate(e=>e.scrollTop),0);await page.evaluate(()=>closeModal('modal-version-history',true));
    });
    await check('설정과 여행 도구에서 열면 앞 창과 메뉴가 닫힌다',async()=>{
      await page.evaluate(()=>SulsulTravel.SettingsUI.open('data'));await page.locator('#modal-settings [data-on-click="versionHistory.open"]').click();
      assert.deepEqual([await t.isOpen('modal-settings'),await t.isOpen('modal-version-history')],[false,true]);await page.evaluate(()=>closeModal('modal-version-history',true));
      await page.evaluate(async()=>{await addDemoTrip();openTripWorkspace(State.trips[0].id);});
      await page.locator('details.travel-tools > summary').click();await page.locator('details.travel-tools [data-on-click="versionHistory.open"]').click();
      assert.equal(await page.locator('details.travel-tools').evaluate(e=>e.open),false);assert.equal(await t.isOpen('modal-version-history'),true);
    });
    await t.context.close();
    await check('받지 못하면 까닭과 다시 받기를 보이고, 누르면 목록이 나온다',async()=>{
      const f=await open({mode:'fail'});await f.page.locator('#app-ver-badge').click();
      const retry=f.page.getByRole('button',{name:'다시 받기'});await retry.waitFor();assert.match(await f.page.locator('.version-status').textContent(),/받지 못했습니다/);
      f.state.mode='ok';await retry.click();await f.entries.first().waitFor();assert.equal(f.state.requests,2);await f.context.close();
    });
    await check('한 번도 열지 않은 설치본도 오프라인에서 열린다',async()=>{
      const o=await open({serviceWorkers:'allow'});await o.page.evaluate(()=>navigator.serviceWorker.ready);
      await until(o.page,async()=>{for(const key of await caches.keys())if((await (await caches.open(key)).keys()).some(r=>r.url.includes('version-history.js')))return true;return false;},null,{timeout:20000});
      await o.page.reload();await o.page.waitForFunction(()=>window.SulsulShell?.started&&navigator.serviceWorker.controller);await o.context.setOffline(true);
      await o.page.locator('#app-ver-badge').click();await o.entries.first().waitFor();await o.context.close();
    });
    assert.deepEqual(errors,[]);
  }catch(error){results.push({name:'예상하지 못한 오류',passed:false,error:String(error.stack||error)});}
  finally{await browser.close();server.close();}
  console.log(JSON.stringify(results,null,1));if(results.some(r=>!r.passed))process.exitCode=1;
})();
