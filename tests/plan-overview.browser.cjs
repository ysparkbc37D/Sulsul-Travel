/* 큰 계획 화면·거점 상세 회귀 (v2.3.3, 계획 4단계 24차). 합성 여행만 쓰고 외부 호출은 막는다. 조작은 실제 클릭으로 한다.
 * 1) 큰 계획: 거점·날·일정 수, 거점 바로가기(planBlocks.jump: 카드 강조, 카드가 없으면 그 거점 상세를 연다), 카드 열기.
 * 2) 거점 상세: 날짜 고르기, 하루 거점의 기간은 '7.4' 하나만(v2.3.2까지 '7.4 – 7.4'), 여러 날은 '7.1 – 7.2'.
 *    빈 날의 '일정 추가하기'·'기억 남기기', 완료·보관 묶음.
 * 3) 공유 사본 HTML(거점 제목·장소·숙소·우선 경험·메모)은 글자로만 보인다.
 * 4) 화면에 인라인 처리기가 없고, 모든 data-on-* 이름이 등록되어 있으며, 320px에서 넘치지 않고, 페이지 오류가 없다. */
const {chromium}=require('./helpers/playwright.cjs');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const types={'.html':'text/html; charset=utf-8','.js':'application/javascript','.mjs':'application/javascript','.css':'text/css','.png':'image/png','.json':'application/json','.woff2':'font/woff2','.ico':'image/x-icon','.webmanifest':'application/manifest+json','.svg':'image/svg+xml'};
const server=http.createServer((req,res) => {
  const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
  const file=path.resolve(root,'.'+(pathname==='/' ? '/index.html' : pathname));
  if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}
  fs.readFile(file,(error,content) => {if(error){res.writeHead(404).end();return;}res.setHeader('Cache-Control','no-store');res.setHeader('Content-Type',types[path.extname(file)] || 'application/octet-stream');res.end(content);});
});
const TRIP_ID='plan-overview-trip';
const sp=(id,title,time,extra={})=>({id,title,time,cat:'sight',...extra});
const seedTrip={id:TRIP_ID,title:'가상 큰 계획',startDate:'2031-07-01',durationDays:4,countries:['일본'],cities:['가상시'],timeZone:'Asia/Seoul',revision:0,currency:'KRW',budget:0,journals:{},activityRecords:{},momentEntries:[],checklist:[],exchanges:[],expenses:[],
  planBlockMeta:{'pb-a':{title:'<img id="xss-block" src="x">',place:'가상시',lodging:'<b id="xss-lodging">숙소</b>',priorities:['<i id="xss-pri">야경</i>','시장'],notes:'<u id="xss-notes">메모</u>',status:'confirmed'}},
  days:[{id:'po-d1',dayNum:1,date:'2031-07-01',city:'가상시',planBlockId:'pb-a',spots:[sp('po-1','아침 산책','09:00',{completed:true}),sp('po-2','박물관','11:00'),sp('po-3','취소한 곳','15:00',{cancelled:true})]},
        {id:'po-d2',dayNum:2,date:'2031-07-02',city:'가상시',planBlockId:'pb-a',spots:[]},
        {id:'po-d3',dayNum:3,date:'2031-07-03',city:'둘째시',planBlockId:'pb-b',spots:[sp('po-4','둘째시 산책','10:00')]},
        {id:'po-d4',dayNum:4,date:'2031-07-04',city:'셋째시',planBlockId:'pb-c',spots:[sp('po-5','셋째시 시장','10:00')]}]};

const results=[];
async function check(name,run){try{results.push({name,passed:true,details:await run()});}catch(error){results.push({name,passed:false,error:String(error.stack||error).slice(0,1200)});}}

(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin=`http://127.0.0.1:${server.address().port}`;
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH || undefined});
  const context=await browser.newContext({viewport:{width:390,height:844},timezoneId:'Asia/Seoul',serviceWorkers:'block'});
  await context.addInitScript(seed=>{if(!sessionStorage.getItem('po-seeded')){sessionStorage.setItem('po-seeded','1');localStorage.setItem('st_demo_choice_v1','started');localStorage.setItem('st_trips_v2',JSON.stringify([seed]));}},seedTrip);
  const page=await context.newPage(),errors=[];
  page.setDefaultTimeout(10000);
  page.on('pageerror',error=>errors.push(error.message));
  page.on('dialog',dialog=>dialog.accept());
  await page.clock.install({time:new Date('2031-06-20T12:00:00+09:00')});
  await page.route('**/*',route=>new URL(route.request().url()).hostname==='127.0.0.1'?route.continue():route.abort());
  const plan=sel=>page.locator(`#big-plan-container ${sel}`);
  const detail=sel=>page.locator(`#plan-block-detail-container ${sel}`);
  const isOpen=id=>page.evaluate(id=>{const m=document.getElementById(id);return !!m&&!m.classList.contains('sheet-closed');},id);
  const detailOpen=()=>page.evaluate(()=>!document.getElementById('plan-block-detail-page').classList.contains('hidden'));
  const closeAll=()=>page.evaluate(()=>document.querySelectorAll('.sheet-container').forEach(e=>{if(!e.classList.contains('sheet-closed'))closeModal(e.id,true);}));
  try{
    await page.goto(origin+'/',{waitUntil:'load'});
    await page.waitForFunction(()=>window.SulsulShell?.started);
    await page.addStyleTag({content:'*,*::before,*::after{animation:none!important;transition:none!important;scroll-behavior:auto!important}'});
    await page.evaluate(id=>{openTripWorkspace(id);switchTab('plan');SulsulTravel.PlanBlocks.openPresentation('overview');},TRIP_ID);

    await check('큰 계획: 수치·거점 바로가기·카드 열기',async()=>{
      const metrics=await plan('.companion-metrics').textContent();
      assert.match(metrics.replace(/\s+/g,''),/3개거점4일의여행4개일정/);
      const route=await page.evaluate(()=>[...document.querySelectorAll('#big-plan-container .companion-route button')].map(b=>({action:b.dataset.onClick,index:b.dataset.blockIndex})));
      assert.deepEqual(route.map(r=>r.action),['planBlocks.jump','planBlocks.jump','planBlocks.jump']);
      await plan('.companion-route button').nth(2).click();
      assert.equal(await page.evaluate(()=>document.querySelector('.companion-block-focus')?.id),'companion-block-2','바로가기한 카드 강조');
      assert.equal(await detailOpen(),false);
      // 카드가 없는 보기에서는 그 거점 상세를 연다.
      await page.evaluate(()=>{const el=document.getElementById('companion-block-1');el.id='moved';SulsulTravel.UiActions.has('planBlocks.jump');document.querySelectorAll('#big-plan-container .companion-route button')[1].click();el.id='companion-block-1';});
      assert.equal(await detailOpen(),true,'카드가 없으면 상세를 연다');
      assert.equal(await page.locator('#plan-block-detail-title').textContent(),'둘째시');
      await page.evaluate(()=>SulsulTravel.PlanBlocks.closeDetail());await page.waitForTimeout(100);
      await plan('.companion-block-open').first().click();
      assert.equal(await detailOpen(),true);
      return {metrics:metrics.replace(/\s+/g,' ').trim()};
    });

    await check('거점 상세: 날짜 고르기·기간 표기·빈 날 버튼·완료와 보관 묶음',async()=>{
      assert.equal(await page.locator('#plan-block-detail-meta').textContent(),'7.1 – 7.2 · 2일 체류');
      const first=await page.evaluate(()=>{const c=document.getElementById('plan-block-detail-container');return {pending:c.querySelectorAll('.companion-timeline > .companion-spot').length,completed:c.querySelector('details.companion-completed summary')?.textContent.trim(),retired:c.querySelector('details.companion-cancelled summary')?.textContent.trim()};});
      assert.deepEqual(first,{pending:1,completed:'완료한 일정 1개 보기',retired:'보관·취소·나중에 갈 곳 1개 보기'});
      await detail('.companion-day-picker button[data-day="1"]').click();
      assert.equal(await page.evaluate(()=>document.activeElement?.dataset.day),'1','고른 날짜에 포커스');
      assert.match(await detail('.companion-bento-empty h4').textContent(),/아직 일정이 비어 있는 하루예요/);
      await detail('.companion-bento-empty [data-on-click="scheduleTuning.openAddSpot"]').click();
      assert.equal(await isOpen('modal-spot'),true,'일정 추가 창');await closeAll();
      await page.evaluate(()=>SulsulTravel.PlanBlocks.closeDetail());await page.waitForTimeout(100);
      await plan('.companion-block-open').nth(2).click();
      assert.equal(await page.locator('#plan-block-detail-meta').textContent(),'7.4 · 1일 체류','하루 거점은 날짜 하나');
      assert.match(await plan('#companion-block-2 .companion-block-meta').textContent(),/DAY 4 · 7\.4$/);
      await detail('[data-on-click="planBlocks.openJournal"]').last().click();
      assert.equal(await detailOpen(),false);
      assert.equal(await page.evaluate(()=>State.activeTab),'journal');
      await page.evaluate(()=>{switchTab('plan');SulsulTravel.PlanBlocks.openPresentation('overview');});
      return first;
    });

    await check('공유 사본 HTML(거점 제목·숙소·우선 경험·메모)은 글자로만 보인다',async()=>{
      await plan('.companion-block-open').first().click();
      await detail('details.companion-context > summary').click();
      const ids=['xss-block','xss-lodging','xss-pri','xss-notes'];
      assert.deepEqual(await page.evaluate(list=>list.map(id=>document.getElementById(id)),ids),[null,null,null,null]);
      assert.equal(await page.locator('#plan-block-detail-title').textContent(),'<img id="xss-block" src="x">');
      assert.match(await detail('details.companion-context').textContent(),/<i id="xss-pri">야경<\/i> · 시장/);
      assert.match(await plan('#companion-block-0 .companion-block-heading').textContent(),/<img id="xss-block"/);
      assert.match(await plan('#companion-block-0 .companion-status').textContent(),/확정/);
      await page.evaluate(()=>SulsulTravel.PlanBlocks.closeDetail());await page.waitForTimeout(100);
      return ids;
    });

    await check('인라인 처리기 없음·등록된 동작 이름·320px·예전 전역 없음',async()=>{
      await page.setViewportSize({width:320,height:740});
      await page.evaluate(()=>SulsulTravel.PlanBlocks.render());
      const out=await page.evaluate(()=>({inline:document.querySelectorAll('#big-plan-container [onclick]').length,
        names:[...new Set([...document.querySelectorAll('#big-plan-container [data-on-click]')].map(e=>e.dataset.onClick))],
        overflow:document.documentElement.scrollWidth>innerWidth,
        globals:[typeof window.renderCompanionPlan,typeof window.renderCompanionDetail,typeof window.selectCompanionDetailDay,typeof window.scrollToPlanBlock]}));
      assert.equal(out.inline,0);assert.equal(out.overflow,false);
      assert.deepEqual(out.globals,['undefined','undefined','undefined','undefined']);
      assert.deepEqual(await page.evaluate(list=>list.filter(name=>!SulsulTravel.UiActions.has(name)),out.names),[]);
      await plan('.companion-block-open').first().click();
      const detailNames=await page.evaluate(()=>[...new Set([...document.querySelectorAll('#plan-block-detail-container [data-on-click]')].map(e=>e.dataset.onClick))]);
      assert.deepEqual(await page.evaluate(list=>list.filter(name=>!SulsulTravel.UiActions.has(name)),detailNames),[]);
      await page.evaluate(()=>SulsulTravel.PlanBlocks.closeDetail());
      return out.names.sort();
    });

    await check('페이지 오류가 없다',async()=>{assert.deepEqual(errors,[]);return {errors:errors.length};});
  }finally{await browser.close();server.close();}
  const passed=results.every(result=>result.passed);
  console.log(JSON.stringify({passed,checks:results.length,results},null,2));
  process.exitCode=passed?0:1;
})().catch(error=>{console.error(error);process.exitCode=1;server.close();});
