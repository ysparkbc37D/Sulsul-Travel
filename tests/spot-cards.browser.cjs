/* 일정 카드·하루 일정 줄 회귀 (v2.3.2, 계획 4단계 23차). 합성 여행만 쓰고 외부 호출은 막는다. 조작은 실제 클릭으로 한다.
 * 1) 거점 상세에서 카드의 '위로', 더보기의 '아래로 이동', '30분 정렬' 적용이 변경 이력에 남고 막대로 되돌릴 수 있으며 저장과 함께 화면에 바로 반영된다
 *    (v2.3.1까지는 없는 함수 renderPlanDetail을 찾아 저장만 되고 화면은 그대로였다).
 * 2) 카드의 모든 버튼이 spotCard.* 동작으로 이어진다: 앞·뒤·사이 추가, 순서·위치 편집의 위로·날짜 이동·나중에·제거·복구,
 *    취소·대체·지연, 기록, 길찾기(이동 경로는 앞 일정에서 출발), 기사님.
 * 3) 숙소·이동 배지, 공유 사본 HTML(제목·시간·메모·팁)은 글자로만 보인다. 오늘 화면도 같은 카드를 쓴다.
 * 4) 예전 전역이 없고, 화면의 data-on-* 이름이 등록되어 있으며, 카드 안에 인라인 처리기가 없고, 320px에서 넘치지 않으며, 페이지 오류가 없다. */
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
const TRIP_ID='spot-card-trip';
const sp=(id,title,time,extra={})=>({id,title,time,cat:'sight',...extra});
const seedTrip={id:TRIP_ID,title:'가상 카드 여행',startDate:'2031-07-01',durationDays:2,countries:['일본'],cities:['가상시'],timeZone:'Asia/Seoul',revision:0,currency:'KRW',budget:0,journals:{},activityRecords:{},momentEntries:[],checklist:[],exchanges:[],expenses:[],
  days:[{id:'sc-d1',dayNum:1,date:'2031-07-01',city:'가상시',spots:[sp('sc-a','첫째','09:10'),sp('sc-b','둘째','10:40'),sp('sc-c','셋째','13:05')]},
        {id:'sc-d2',dayNum:2,date:'2031-07-02',city:'다른시',spots:[sp('sc-h','가상 호텔 체크인','15:00',{cat:'lodging',address:'가상로 1'}),sp('sc-f','공항 가는 길','18:00'),
          sp('sc-x','<img id="xss-title" src="x">','<b id="xss-time">밤</b>',{desc:'<i id="xss-desc">메모</i>',tip:'<u id="xss-tip">팁</u>'}),sp('sc-r','보류한 곳','20:00',{deferred:true})]}]};

const results=[];
async function check(name,run){try{results.push({name,passed:true,details:await run()});}catch(error){results.push({name,passed:false,error:String(error.stack||error).slice(0,1200)});}}

(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin=`http://127.0.0.1:${server.address().port}`;
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH || undefined});
  const context=await browser.newContext({viewport:{width:390,height:844},timezoneId:'Asia/Seoul',serviceWorkers:'block'});
  await context.addInitScript(seed=>{if(!sessionStorage.getItem('sc-seeded')){sessionStorage.setItem('sc-seeded','1');localStorage.setItem('st_demo_choice_v1','started');localStorage.setItem('st_trips_v2',JSON.stringify([seed]));}},seedTrip);
  const page=await context.newPage(),errors=[];
  page.setDefaultTimeout(10000);
  page.on('pageerror',error=>errors.push(error.message));
  page.on('dialog',dialog=>dialog.accept());
  await page.clock.install({time:new Date('2031-06-20T12:00:00+09:00')});
  await page.route('**/*',route=>new URL(route.request().url()).hostname==='127.0.0.1'?route.continue():route.abort());
  const detail=sel=>page.locator(`#plan-block-detail-container ${sel}`);
  const card=title=>detail(`.companion-spot:has(h4:text-is("${title}"))`).first();
  const order=()=>page.evaluate(()=>[...document.querySelectorAll('#plan-block-detail-container .companion-timeline > .companion-spot h4')].map(e=>e.textContent));
  const stored=dayIndex=>page.evaluate(async([id,d])=>JSON.parse(await TripRepository.readRaw()).find(t=>t.id===id).days[d].spots.map(s=>({title:s.title,time:s.time,deferred:!!s.deferred,removed:!!s.removed})),[TRIP_ID,dayIndex]);
  const settle=()=>page.evaluate(()=>TripRepository.idle());
  const isOpen=id=>page.evaluate(id=>{const m=document.getElementById(id);return !!m&&!m.classList.contains('sheet-closed');},id);
  const closeAll=()=>page.evaluate(()=>document.querySelectorAll('.sheet-container').forEach(e=>{if(!e.classList.contains('sheet-closed'))closeModal(e.id,true);}));
  // 도시가 다른 날은 다른 거점이다. 그 날이 든 거점을 열고 날짜 줄에서 그 날을 누른다.
  const openDay=async dayIndex=>{await page.evaluate(d=>{const blocks=SulsulTravel.PlanBlocks.buildBlocks(getActiveTrip());SulsulTravel.PlanBlocks.openBlock(blocks.findIndex(b=>b.days.some(x=>x.dayIndex===d)));},dayIndex);await page.waitForTimeout(200);
    await detail(`.companion-day-picker button[data-day="${dayIndex}"]`).click();await page.waitForTimeout(100);};
  try{
    await page.goto(origin+'/',{waitUntil:'load'});
    await page.waitForFunction(()=>window.SulsulShell?.started);
    await page.addStyleTag({content:'*,*::before,*::after{animation:none!important;transition:none!important;scroll-behavior:auto!important}'});
    await page.evaluate(id=>{openTripWorkspace(id);switchTab('plan');},TRIP_ID);
    await openDay(0);

    // 순서 도구와 사이 추가는 '순서·위치 편집'을 켠 동안에만 보인다(v3.0.1).
    const editing=async on=>{if(await page.evaluate(()=>document.body.classList.contains('live-order-editing'))!==on)await detail('[data-live-action="order-mode"]').click();};

    const history=()=>page.evaluate(()=>(getActiveTrip().planHistory||[]).map(event=>event.type).join());
    const bar=()=>page.evaluate(()=>document.getElementById('undo-bar')?.hidden===false?document.getElementById('undo-bar-text').textContent:'');
    const takeBack=async()=>{await page.click('#undo-bar-action');await settle();await page.waitForFunction(()=>document.getElementById('undo-bar').hidden);};
    await check('거점 상세: 위로·아래로 이동·30분 정렬이 저장과 함께 화면에 바로 반영되고 되돌릴 수 있다',async()=>{
      assert.deepEqual(await order(),['첫째','둘째','셋째']);
      assert.deepEqual([await detail('.spot-reorder-toolbar').isVisible(),await detail('.live-between-insert').first().isVisible()],[false,false],'평소에는 순서 도구가 없다');
      await editing(true);
      assert.equal((await detail('.spot-reorder-toolbar').innerText()).replace(/\s+/g,' ').trim(),'시간 맞추기 30분 정렬 1시간 정렬','카드마다 위로·아래로가 있으니 화살표를 켜는 단추는 따로 두지 않는다');
      await card('둘째').locator('[data-live-action="up"]').click();await settle();
      assert.deepEqual(await order(),['둘째','첫째','셋째'],'위로 이동이 화면에 반영');
      // 더보기 → 아래로 이동(둘째를 다시 아래로). 카드에서 옮긴 것도 이력에 남는다(v3.0.2). v3.0.1까지는 남지 않아 되돌릴 수 없었다.
      await card('둘째').locator('details.companion-spot-more > summary').click();
      await card('둘째').locator('.companion-spot-edit-actions [data-offset="1"]').click();await settle();
      assert.deepEqual(await order(),['첫째','둘째','셋째'],'더보기 이동이 화면에 반영');
      assert.deepEqual([(await stored(0)).map(s=>s.title),await history(),await bar()],[['첫째','둘째','셋째'],'move,move','일정을 아래로 옮겼습니다.']);
      await takeBack();assert.deepEqual([await order(),await history()],[['둘째','첫째','셋째'],'move,move,undo'],'막대로 되돌린다');
      // 도구 줄에서 되돌리면 같은 변경을 권하던 막대도 사라진다.
      await card('첫째').locator('[data-live-action="up"]').click();await settle();assert.notEqual(await bar(),'');
      await detail('[data-live-toolbar="undo"]').click();await settle();
      assert.deepEqual([await order(),await bar()],[['둘째','첫째','셋째'],'']);
      await card('첫째').locator('[data-live-action="up"]').click();await settle();assert.deepEqual(await order(),['첫째','둘째','셋째']);
      const disabled=title=>card(title).locator('.companion-spot-edit-actions [data-on-click="spotCard.move"]').evaluateAll(list=>list.map(button=>button.disabled));
      assert.deepEqual([await disabled('첫째'),await disabled('둘째'),await disabled('셋째')],[[true,false],[false,false],[false,true]]);
      // 30분 정렬 → 미리보기 → 적용.
      await detail('.spot-reorder-toolbar [data-minutes="30"]').click();
      await page.waitForFunction(()=>!document.getElementById('modal-spot-realignment')?.classList.contains('sheet-closed'));
      await page.locator('#spot-realignment-apply').click();await settle();
      const times=await page.evaluate(()=>[...document.querySelectorAll('#plan-block-detail-container .companion-timeline > .companion-spot time')].map(e=>e.textContent));
      const savedTimes=(await stored(0)).map(s=>s.time);
      assert.deepEqual(times,savedTimes,'정렬한 시각이 화면에 반영');
      assert.notDeepEqual(savedTimes,['09:10','10:40','13:05']);
      assert.match(await bar(),/^일정 시간을 맞췄습니다/);await takeBack();
      assert.deepEqual((await stored(0)).map(s=>s.time),['09:10','10:40','13:05'],'시간 정렬도 되돌린다');await editing(false);
      return {times};
    });

    await check('추가·길찾기·이동 경로·기록·취소 관리·기사님 버튼이 각 창과 주소로 이어진다',async()=>{
      await editing(true);await detail('.live-between-insert').nth(1).click();
      assert.equal(await isOpen('modal-spot'),true,'사이 추가 창');
      assert.deepEqual(await page.evaluate(()=>({position:document.getElementById('modal-spot').dataset.position,anchor:document.getElementById('modal-spot').dataset.anchorId})),{position:'before',anchor:'sc-b'});
      await closeAll();await editing(false);
      const urls=await page.evaluate(()=>{const opened=[],original=window.open;window.open=(...args)=>{opened.push(args[0]);return null;};
        document.querySelector('#plan-block-detail-container .companion-spot [data-on-click="spotCard.directions"][data-action="directions"]').click();
        document.querySelector('#plan-block-detail-container .companion-transit').click();window.open=original;return opened;});
      const first=new URL(urls[0]).searchParams,transit=new URL(urls[1]).searchParams;
      assert.deepEqual({dest:first.get('destination'),origin:first.get('origin')},{dest:'가상시 첫째',origin:null});
      assert.deepEqual({dest:transit.get('destination'),origin:transit.get('origin')},{dest:'가상시 둘째',origin:'가상시 첫째'});
      await card('첫째').locator('[data-on-click="spotCard.record"]').click();
      assert.equal(await isOpen('modal-activity-record'),true,'기록 창');await closeAll();
      await card('첫째').locator('details.companion-spot-more > summary').click();
      await card('첫째').locator('[data-on-click="spotCard.change"]').click();
      assert.equal(await isOpen('modal-schedule-change'),true,'취소·대체·지연 창');await closeAll();
      await card('첫째').locator('[data-on-click="companionModals.openTaxi"]').click();
      assert.equal(await isOpen('modal-taxi-card'),true,'기사님 카드');await closeAll();
      return {first:urls[0],transit:urls[1]};
    });

    await check('순서·위치 편집: 위로·날짜 이동·나중에·제거·복구가 저장되고 화면에 반영된다',async()=>{
      await openDay(1);
      await detail('[data-live-action="order-mode"]').click();
      await card('공항 가는 길').locator('.live-item-actions [data-on-click="spotCard.move"][data-offset="-1"]').click();await settle();
      assert.deepEqual((await stored(1)).slice(0,2).map(s=>s.title),['공항 가는 길','가상 호텔 체크인']);
      await card('공항 가는 길').locator('[data-on-click="spotCard.moveTo"]').click();
      assert.equal(await isOpen('modal-live-move'),true,'날짜·위치 이동 창');await closeAll();
      await card('공항 가는 길').locator('[data-on-click="spotCard.defer"]').click();await settle();
      assert.equal((await stored(1)).find(s=>s.title==='공항 가는 길').deferred,true);
      await card('가상 호텔 체크인').locator('[data-on-click="spotCard.remove"]').click();await settle();
      assert.equal((await stored(1)).find(s=>s.title==='가상 호텔 체크인').removed,true);
      await detail('details.companion-cancelled > summary').click();
      await card('보류한 곳').locator('[data-on-click="spotCard.restore"]').click();await settle();
      assert.equal((await stored(1)).find(s=>s.title==='보류한 곳').deferred,false);
      assert.equal(await card('보류한 곳').count(),1,'복구한 일정이 다시 보인다');
      await detail('[data-live-action="order-mode"]').click();
      return await stored(1);
    });

    await check('숙소·이동 배지와 공유 사본 HTML은 글자로만 보이고, 오늘 화면도 같은 카드를 쓴다',async()=>{
      await page.evaluate(async id=>{await commitTripCommand({tripId:id,change:trip=>{trip.days[1].spots.forEach(s=>{s.deferred=false;s.removed=false;});}});refreshScheduleViews();},TRIP_ID);
      await openDay(1);
      const badges=await page.evaluate(()=>[...document.querySelectorAll('#plan-block-detail-container .companion-kind-badge')].map(e=>e.textContent.trim()));
      assert.ok(badges.includes('체크인'),'숙소 배지');assert.ok(badges.includes('항공/공항'),'공항 이동 배지');
      assert.match(await detail('.companion-lodging-banner').first().textContent(),/가상로 1/);
      assert.deepEqual(await page.evaluate(()=>['xss-title','xss-time','xss-desc','xss-tip'].map(id=>document.getElementById(id))),[null,null,null,null]);
      assert.match(await detail('.companion-spot[data-spot-id="sc-x"] time').textContent(),/<b id="xss-time">밤<\/b>/);
      assert.equal(await detail('.companion-spot[data-spot-id="sc-x"] h4').textContent(),'<img id="xss-title" src="x">');
      await page.evaluate(()=>{SulsulTravel.PlanBlocks.closeDetail();switchTab('today');});
      const today=await page.evaluate(()=>document.querySelectorAll('#today-overview-container .companion-spot [data-on-click="spotCard.record"]').length);
      assert.ok(today>0,'오늘 화면 카드');
      await page.evaluate(()=>switchTab('plan'));
      return {badges};
    });

    await check('예전 전역이 없고, 카드에 인라인 처리기가 없으며, 모든 data-on-* 이름이 등록되어 있고, 320px에서 넘치지 않는다',async()=>{
      const globals=await page.evaluate(()=>({kind:typeof window.detectSpotCategoryKind,bridge:typeof window.renderCityTransitionBridge,spot:typeof window.companionSpot,frozen:Object.isFrozen(SulsulTravel.SpotCards)}));
      assert.deepEqual(globals,{kind:'undefined',bridge:'undefined',spot:'undefined',frozen:true});
      await page.setViewportSize({width:320,height:740});
      await openDay(0);
      await detail('[data-live-action="order-mode"]').click();
      const inline=await page.evaluate(()=>[...document.querySelectorAll('#plan-block-detail-container .companion-timeline [onclick]')].filter(e=>!e.closest('.activity-record-card')&&!e.classList.contains('activity-record-card')).length);
      assert.equal(inline,0);
      const names=await page.evaluate(()=>[...new Set([...document.querySelectorAll('#plan-block-detail-container [data-on-click]')].map(e=>e.dataset.onClick))]);
      assert.deepEqual(await page.evaluate(list=>list.filter(name=>!SulsulTravel.UiActions.has(name)),names),[]);
      const spotNames=names.filter(n=>n.startsWith('spotCard.')).sort();
      assert.deepEqual(spotNames,['spotCard.change','spotCard.defer','spotCard.directions','spotCard.insert','spotCard.move','spotCard.moveTo','spotCard.realign','spotCard.record','spotCard.remove']);
      assert.equal(await page.evaluate(()=>document.getElementById('plan-block-detail-scroll').scrollWidth>document.getElementById('plan-block-detail-scroll').clientWidth+1),false);
      await detail('[data-live-action="order-mode"]').click();
      return spotNames;
    });

    await check('페이지 오류가 없다',async()=>{assert.deepEqual(errors,[]);return {errors:errors.length};});
  }finally{await browser.close();server.close();}
  const passed=results.every(result=>result.passed);
  console.log(JSON.stringify({passed,checks:results.length,results},null,2));
  process.exitCode=passed?0:1;
})().catch(error=>{console.error(error);process.exitCode=1;server.close();});
