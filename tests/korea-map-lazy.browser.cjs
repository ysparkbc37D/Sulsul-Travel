/* 국내 지도 경계선 늦게 받기 회귀(v2.7.0). 합성 자료만 쓰고 실제 클릭으로 확인한다.
 * 1) 앱을 시작하고 여행을 열어도 경계선을 받지 않는다. 방문 지도를 처음 열 때 한 번만 받는다.
 * 2) 받는 동안에도 지도 자리의 높이가 같고, 지역 이름으로 고를 수 있으며, 적던 검색어와 초점이 남는다.
 * 3) 받지 못하면 까닭과 다시 받기 버튼이 나오고, 누르면 지도가 그려진다.
 * 4) 국내 엽서는 지도를 받을 때까지 공유·저장을 막고, 끝내 못 받으면 알린 뒤 지도 없이 쓸 수 있다. 해외 엽서는 기다리지 않는다.
 * 5) 지도를 한 번도 열지 않은 설치본도 오프라인에서 지도가 열린다. */
const {chromium}=require('./helpers/playwright.cjs');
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
  const FILE='korea-map-paths.js';
  // mode: 'ok' 바로 응답 · 'hold' 풀어 줄 때까지 붙잡음 · 'fail' 연결 실패
  async function open({mode='ok',serviceWorkers='block'}={}){
    const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers,timezoneId:'Asia/Seoul'}),page=await context.newPage(),state={mode,requests:0,waiting:[]};
    page.setDefaultTimeout(8000);page.on('pageerror',error=>errors.push(error.message));
    if(serviceWorkers==='block')await context.route('**/*',async route=>{
      const url=new URL(route.request().url());if(url.origin!==origin)return route.abort();
      if(!url.pathname.endsWith(FILE))return route.continue();
      state.requests++;if(state.mode==='fail')return route.abort();
      if(state.mode==='hold')await new Promise(resolve=>state.waiting.push(resolve));
      return route.continue();
    });
    state.release=()=>{state.mode='ok';state.waiting.splice(0).forEach(resolve=>resolve());};
    await page.goto(origin+'/',{waitUntil:serviceWorkers==='block'?'networkidle':'load'});await page.waitForFunction(()=>window.SulsulShell?.started);
    await page.addStyleTag({content:'*,*::before,*::after{animation:none!important;transition:none!important;scroll-behavior:auto!important}'});
    return {context,page,state,openMap:()=>page.evaluate(()=>SulsulTravel.VisitMapUI.open()),
      drawn:()=>page.locator('#modal-visit-map path.vm-region-path').evaluateAll(list=>list.filter(path=>(path.getAttribute('d')||'').startsWith('M')).length),
      notice:page.locator('#modal-visit-map .vm-map-loading'),wrapHeight:()=>page.locator('#modal-visit-map .vm-svg-wrap').evaluate(element=>Math.round(element.getBoundingClientRect().height))};
  }
  try{
    await check('시작할 때 받지 않고 방문 지도를 열 때 한 번만 받는다',async()=>{
      const t=await open();assert.equal(t.state.requests,0);
      assert.equal(await t.page.evaluate(()=>SulsulTravel.TravelPlaces.buildCatalog().byId.get('kr-32-01')?.name),'강릉시','이름 찾기는 경계선 없이 된다');
      await t.openMap();await t.notice.waitFor({state:'detached'});assert.equal(await t.drawn(),17);
      await t.page.locator('#modal-visit-map svg path[data-sido-id="kr-32"]').click();assert.equal(await t.drawn(),18);
      await t.page.evaluate(()=>closeModal('modal-visit-map',true));await t.openMap();assert.equal(await t.notice.count(),0);assert.equal(t.state.requests,1);
      await t.context.close();
    });
    await check('받는 동안에도 고를 수 있고 높이·검색어·초점이 그대로다',async()=>{
      const t=await open({mode:'hold'});await t.openMap();await t.notice.waitFor();assert.match(await t.notice.textContent(),/받는 중/);assert.equal(await t.drawn(),0);
      const before=await t.wrapHeight();assert.ok(before>200,String(before));
      await t.page.locator('#modal-visit-map button.vm-chip[data-sido-id="kr-32"]').click();await t.page.locator('#vm-sido-child-search').click();await t.page.keyboard.type('강');
      const typed=await t.page.locator('#vm-sido-child-search').inputValue(),height=await t.wrapHeight();
      await t.page.evaluate(()=>{window.__search=document.activeElement;});
      t.state.release();await t.notice.waitFor({state:'detached'});
      assert.equal(await t.drawn(),18);assert.equal(await t.wrapHeight(),height);assert.equal(await t.page.locator('#vm-sido-child-search').inputValue(),typed);
      assert.equal(await t.page.evaluate(()=>window.__search.isConnected&&document.activeElement===window.__search),true,'검색 칸이 새로 그려지지 않는다');
      assert.equal(t.state.requests,1);await t.context.close();
    });
    await check('받지 못하면 알리고 다시 받기로 그려진다',async()=>{
      const t=await open({mode:'fail'});await t.openMap();const retry=t.page.getByRole('button',{name:'지도 다시 받기'});await retry.waitFor();
      assert.match(await t.notice.textContent(),/받지 못했습니다/);const box=await retry.boundingBox();assert.ok(box.height>=32&&box.x>=0&&box.x+box.width<=390);
      await t.page.screenshot({path:path.join(root,'.local-review','korea-map-lazy-fail-390.png')});
      await retry.click();await retry.waitFor();assert.equal(t.state.requests,2);
      t.state.mode='ok';await retry.click();await t.notice.waitFor({state:'detached'});assert.equal(await t.drawn(),17);await t.context.close();
    });
    const openCard=(t,regionId)=>t.page.evaluate(async regionId=>{
      const {TravelEssays:domain,EssayUI}=SulsulTravel;EssayUI.openPostcard(domain.SAMPLE_PREVIEW_ESSAYS.find(item=>regionId==='kr'?item.regionId.startsWith('kr-'):!item.regionId.startsWith('kr-')).id,{sample:true});
    },regionId);
    // 지도 상자 안에서 강조색이 아니라 '바탕과 다른 점'의 수를 센다. 지도가 없으면 글자만 남는다.
    const ink=t=>t.page.evaluate(()=>{const c=document.getElementById('essay-postcard-canvas'),d=c.getContext('2d').getImageData(120,190,c.width-240,380).data;let n=0;for(let i=0;i<d.length;i+=40)if(Math.abs(d[i]-d[0])+Math.abs(d[i+1]-d[1])+Math.abs(d[i+2]-d[2])>12)n++;return n;});
    await check('국내 엽서는 지도를 받은 뒤에야 공유할 수 있다',async()=>{
      const t=await open({mode:'hold'});await openCard(t,'kr');const share=t.page.locator('#postcard-share-btn'),save=t.page.locator('#postcard-download-btn');
      assert.equal(await share.isDisabled(),true);assert.equal(await save.isDisabled(),true);assert.match(await t.page.textContent('#postcard-feedback'),/받는 중/);const empty=await ink(t);
      t.state.release();await t.page.waitForFunction(()=>!document.getElementById('postcard-share-btn').disabled&&SulsulTravel.EssayUI.postcardState.blob);
      assert.match(await t.page.textContent('#postcard-feedback'),/준비되었습니다/);const full=await ink(t);assert.ok(full>empty+1000,`${empty} → ${full}`);await t.context.close();return {empty,full};
    });
    await check('엽서 지도를 끝내 못 받으면 알리고, 다시 열면 또 받는다',async()=>{
      const t=await open({mode:'fail'});await openCard(t,'kr');await t.page.waitForFunction(()=>!document.getElementById('postcard-share-btn').disabled);
      assert.match(await t.page.textContent('#postcard-feedback'),/지도 없이/);await t.page.evaluate(()=>closeModal('modal-essay-postcard',true));
      t.state.mode='ok';await openCard(t,'kr');await t.page.waitForFunction(()=>/준비되었습니다/.test(document.getElementById('postcard-feedback').textContent)&&SulsulTravel.KoreaMapLoader.ready());assert.equal(t.state.requests,2);await t.context.close();
    });
    await check('지도를 연 적 없는 설치본도 오프라인에서 열린다',async()=>{
      const t=await open({serviceWorkers:'allow'});await t.page.evaluate(()=>navigator.serviceWorker.ready);await t.page.reload();await t.page.waitForFunction(()=>window.SulsulShell?.started&&navigator.serviceWorker.controller);
      assert.equal(await t.page.evaluate(()=>SulsulTravel.KoreaMapLoader.ready()),false);await t.context.setOffline(true);
      await t.page.reload();await t.page.waitForFunction(()=>window.SulsulShell?.started);await t.openMap();await t.notice.waitFor({state:'detached'});assert.equal(await t.drawn(),17);await t.context.close();
    });
    await check('실행 중 오류가 없다',async()=>assert.deepEqual(errors,[]));
  }finally{await browser.close();server.close();}
  console.log(JSON.stringify(results,null,2));if(results.some(item=>!item.passed))process.exitCode=1;
})().catch(error=>{console.error(error);process.exit(1);});
