/* 오늘 화면(하루의 여행)·현장 HUD 회귀 (v2.3.0, 계획 4단계 21차). 합성 여행만 쓰고 외부 호출은 막는다. 조작은 실제 클릭으로 한다.
 * 시간은 Playwright의 가짜 시계(page.clock)로 흘린다. 여행지는 서울 시간대, 첫날은 2031-07-01이다.
 * 1) 시계: 분이 바뀌면 현지 시각과 남은 시간 배지가 바뀌고, 시작 시각이 되면 진행 중으로 바뀐다.
 *    화면 전체를 다시 그리지 않으므로 펼친 '완료한 일정'·더보기 메뉴와 포커스가 그대로다(v2.2.9까지는 처음 그린 값에 멈춰 있었다).
 * 2) 시차는 분 단위다(인도 3시간 30분·네팔 3시간 15분·애들레이드 30분). 자정을 넘기는 일정(23:00~01:00)은 23:30에 진행 중이다.
 * 3) 버튼: 상황 조정(사유가 채워진 튜닝 창)·지출 바로가기·길찾기·기록·순간 기록·완료(저장)·지도·하루 회고.
 * 4) 다른 날을 미리 보면 HUD가 '이 날 지출'·'이 날 일정 완주'로 부른다. 공유 사본 HTML은 글자로만 보인다.
 * 5) 여행지 날짜가 바뀌면(자정) 다시 그려 그날을 연다.
 * 6) 화면의 모든 data-on-* 이름이 등록되어 있고 페이지 오류가 없으며, 320px에서 가로로 넘치지 않는다. */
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
const TRIP_ID='today-trip';
const spot=(id,title,time,extra={})=>({id,title,time,cat:'sight',...extra});
const seedTrip={id:TRIP_ID,title:'가상 오늘 여행',startDate:'2031-07-01',durationDays:3,countries:['일본'],cities:['가상시'],timeZone:'Asia/Seoul',revision:0,currency:'KRW',activeCurrencies:['KRW','USD'],budget:0,journals:{},activityRecords:{},momentEntries:[],checklist:[],exchanges:[],
  expenses:[{id:'tv-e1',title:'첫날 간식',amount:12,curr:'USD',krw:16000,date:'2031-07-01',type:'expense',cat:'food',payMethod:'card'},
            {id:'tv-e2',title:'둘째 날 저녁',amount:42000,curr:'KRW',krw:42000,date:'2031-07-02',type:'expense',cat:'food',payMethod:'card'}],
  days:[{id:'tv-d1',dayNum:1,date:'2031-07-01',city:'가상시',spots:[spot('tv-s1','아침 산책','08:00',{completed:true}),spot('tv-s2','가상 박물관','11:00~12:00'),spot('tv-s3','야시장 <img id="xss-title" src="x">','23:00~01:00')]},
        {id:'tv-d2',dayNum:2,date:'2031-07-02',city:'가상시',spots:[spot('tv-s5','둘째 날 일정','<b id="xss-time">저녁</b>')]},
        {id:'tv-d3',dayNum:3,date:'2031-07-03',city:'빈 날 <i id="xss-city">도시</i>',spots:[]}]};

const results=[];
async function check(name,run){try{results.push({name,passed:true,details:await run()});}catch(error){results.push({name,passed:false,error:String(error.stack||error).slice(0,1200)});}}

(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin=`http://127.0.0.1:${server.address().port}`;
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH || undefined});
  const context=await browser.newContext({viewport:{width:390,height:844},timezoneId:'Asia/Seoul',serviceWorkers:'block'});
  await context.addInitScript(seed=>{if(!sessionStorage.getItem('tv-seeded')){sessionStorage.setItem('tv-seeded','1');localStorage.setItem('st_demo_choice_v1','started');localStorage.setItem('st_trips_v2',JSON.stringify([seed]));}},seedTrip);
  const page=await context.newPage(),errors=[],dialogs=[];
  page.setDefaultTimeout(10000);
  page.on('pageerror',error=>errors.push(error.message));
  page.on('dialog',dialog=>{dialogs.push(dialog.message());dialog.accept();});
  await page.clock.install({time:new Date('2031-07-01T10:30:00+09:00')});
  await page.route('**/*',route=>new URL(route.request().url()).hostname==='127.0.0.1'?route.continue():route.abort());
  const stored=()=>page.evaluate(async id=>JSON.parse(await TripRepository.readRaw()).find(t=>t.id===id),TRIP_ID);
  const today=sel=>page.locator(`#today-overview-container ${sel}`);
  const hud=()=>page.evaluate(()=>{const c=document.getElementById('today-overview-container');const text=s=>c.querySelector(s)?.textContent.trim();
    return {clock:text('[data-today-clock]'),offset:text('[data-today-offset]'),badge:text('.companion-next-header .companion-countdown-badge'),active:c.querySelector('.companion-next').classList.contains('is-active'),
      expenseLabel:text('.hud-card-expense .hud-card-label'),expense:text('.hud-card-expense .hud-card-val'),expenseSub:text('.hud-card-expense .hud-card-sub'),progress:text('.hud-progress-label'),next:text('.companion-next h3'),
      pressed:[...c.querySelectorAll('.companion-day-picker button')].findIndex(b=>b.getAttribute('aria-pressed')==='true')};});
  const closeAll=()=>page.evaluate(()=>document.querySelectorAll('.sheet-container').forEach(e=>{if(!e.classList.contains('sheet-closed'))closeModal(e.id,true);}));
  const settle=()=>page.evaluate(()=>TripRepository.idle());
  try{
    await page.goto(origin+'/',{waitUntil:'load'});
    await page.waitForFunction(()=>window.SulsulShell?.started);
    await page.addStyleTag({content:'*,*::before,*::after{animation:none!important;transition:none!important;scroll-behavior:auto!important}'});
    await page.evaluate(id=>{openTripWorkspace(id);switchTab('today');},TRIP_ID);

    await check('시계: 분이 바뀌면 시각·배지만 바뀌고 펼친 목록·메뉴·포커스는 그대로다',async()=>{
      const first=await hud();
      assert.deepEqual({clock:first.clock,offset:first.offset,badge:first.badge,active:first.active,next:first.next,pressed:first.pressed},{clock:'10:30',offset:'한국과 시차 없음',badge:'⏱️ 30분 뒤 시작',active:false,next:'가상 박물관',pressed:0});
      await today('details.companion-completed > summary').click();
      await today('details.companion-spot-more > summary').first().click();
      await today('.companion-day-picker button').nth(1).focus();
      const marker=await page.evaluate(()=>{const c=document.getElementById('today-overview-container');c.querySelector('.companion-next h3').dataset.mark='same-node';return c.querySelector('details.companion-completed').open&&c.querySelector('details.companion-spot-more').open;});
      assert.equal(marker,true);
      await page.clock.runFor(5*60000);
      const later=await hud();
      const kept=await page.evaluate(()=>{const c=document.getElementById('today-overview-container');return {completedOpen:c.querySelector('details.companion-completed').open,moreOpen:c.querySelector('details.companion-spot-more').open,
        focusIndex:[...c.querySelectorAll('.companion-day-picker button')].indexOf(document.activeElement),sameNode:c.querySelector('.companion-next h3').dataset.mark==='same-node'};});
      assert.deepEqual({clock:later.clock,badge:later.badge},{clock:'10:35',badge:'⏱️ 25분 뒤 시작'});
      assert.deepEqual(kept,{completedOpen:true,moreOpen:true,focusIndex:1,sameNode:true});
      await page.clock.runFor(30*60000);
      const started=await hud();
      assert.deepEqual({clock:started.clock,badge:started.badge,active:started.active},{clock:'11:05',badge:'🟢 지금 진행 중 (11:00~12:00)',active:true});
      return {first:first.badge,later:later.badge,started:started.badge};
    });

    await check('시차는 분 단위이고, 자정을 넘기는 일정은 23:30에 진행 중이다',async()=>{
      const out=await page.evaluate(()=>{
        const at=new Date('2031-07-01T01:30:00Z'),info=tz=>SulsulTravel.TodayView.tripTimeInfo(tz,at).diffLabel.replace(/ \(서울 .*\)$/,'');
        const day=getActiveTrip().days[0],night=day.spots[2],text=h=>{const e=document.createElement('div');e.innerHTML=h;return e.textContent.trim();};
        const badge=clock=>text(SulsulTravel.TodayView.countdownBadgeHtml(night,day,day.date,clock));
        const range=SulsulTravel.TodayView.parseTimeRange('23:00~01:00');
        return {kolkata:info('Asia/Kolkata'),kathmandu:info('Asia/Kathmandu'),adelaide:info('Australia/Adelaide'),madrid:info('Europe/Madrid'),la:info('America/Los_Angeles'),seoul:info('Asia/Seoul'),
          range:[range.startMinutes,range.endMinutes,range.endTimeStr,range.overnight],at2230:badge('22:30'),at2330:badge('23:30'),
          oddTime:SulsulTravel.TodayView.countdownBadgeHtml({time:'<b id="x">저녁</b>'},day,day.date,'10:00').includes('&lt;b id=')};
      });
      assert.deepEqual(out,{kolkata:'한국보다 3시간 30분 느림',kathmandu:'한국보다 3시간 15분 느림',adelaide:'한국보다 30분 빠름',madrid:'한국보다 7시간 느림',la:'한국보다 16시간 느림',seoul:'한국과 시차 없음',
        range:[1380,1500,'01:00',true],at2230:'⏱️ 30분 뒤 시작',at2330:'🟢 지금 진행 중 (23:00~01:00)',oddTime:true});
      return out;
    });

    // v2.8.7까지는 만든 여행에 시간대가 없어 어느 나라에서나 '한국과 시차 없음'이고 현지 시각이 서울 시각이었다.
    await check('시간대를 적지 않은 여행도 그날 도시의 시각과 시차를 보이고, 모르는 도시는 지어내지 않는다',async()=>{
      const out=await page.evaluate(()=>{const trip=getActiveTrip(),keep={timeZone:trip.timeZone,countries:trip.countries,city:trip.days[0].city};
        const see=(countries,city)=>{delete trip.timeZone;trip.countries=countries;trip.days[0].city=city;SulsulTravel.TodayView.selectDay(0);const box=document.getElementById('today-overview-container');
          return [box.querySelector('[data-today-offset]').textContent.replace(/ \(서울 .*\)$/,''),box.querySelector('[data-today-clock]').textContent!==SulsulTravel.TripAdapter.localTimeKey(new Date(),'Asia/Seoul'),box.querySelector('.companion-next-header .companion-countdown-badge').textContent.trim()];};
        const seen={paris:see(['프랑스'],'파리'),osaka:see(['일본'],'오사카'),unknown:see(['미국'],'가상시')};Object.assign(trip,{timeZone:keep.timeZone,countries:keep.countries});trip.days[0].city=keep.city;SulsulTravel.TodayView.render();return seen;});
      assert.deepEqual(out.paris.slice(0,2),['한국보다 7시간 느림',true]);assert.deepEqual(out.osaka.slice(0,2),['한국과 시차 없음',false]);assert.equal(out.unknown[0],'시차를 몰라 휴대폰 시각이에요');
      assert.notEqual(out.paris[2],out.osaka[2],'남은 시간도 여행지의 시계로 센다');
      return out;
    });

    await check('버튼: 상황 조정·지출·길찾기·기록·순간 기록·지도·완료가 실제로 동작한다',async()=>{
      await closeAll();await page.evaluate(()=>document.querySelectorAll('#today-overview-container details[open]').forEach(d=>d.open=false));
      await today('[data-on-click="today.adjust"]').first().click();
      assert.equal(await page.inputValue('#tuning-reason-input'),'비가 와서 실내 위주로 변경');
      assert.equal(await page.locator('#tuning-reason-input').isVisible(),true);
      await page.waitForTimeout(400);await closeAll();
      await today('.hud-card-expense').click();
      assert.equal(await page.evaluate(()=>State.activeTab),'expenses');
      await page.evaluate(()=>switchTab('today'));
      await page.evaluate(()=>{window.openedUrls=[];window.open=(...args)=>{window.openedUrls.push(String(args[0]));return null;};});
      await today('.companion-next [data-on-click="today.directions"]').click();
      const url=await page.evaluate(()=>window.openedUrls.at(-1));
      assert.match(url,/^https:\/\/www\.google\.com\/maps\/dir\/\?api=1&destination=/);
      assert.equal(new URL(url).searchParams.get('destination'),'가상시 가상 박물관');
      await today('.companion-next [data-on-click="today.record"]').click();
      assert.equal(await page.evaluate(()=>!document.getElementById('modal-activity-record').classList.contains('sheet-closed')),true,'일정 기록 창');
      await page.waitForTimeout(400);await closeAll();
      await today('.companion-record[data-on-click="today.moment"]').click();
      assert.equal(await page.evaluate(()=>!document.getElementById('modal-moment-record').classList.contains('sheet-closed')),true,'순간 기록 창');
      await page.waitForTimeout(400);await closeAll();
      await today('.companion-next [data-on-click="today.complete"]').click();
      await settle();
      const saved=(await stored()).days[0].spots.find(s=>s.id==='tv-s2');
      assert.equal(saved.completed,true,'완료가 저장된다');
      const after=await hud();
      assert.match(after.next,/^야시장 <img id="xss-title" src="x">$/);
      await today('.companion-section-title [data-on-click="today.openMap"]').click();
      assert.equal(await page.evaluate(()=>State.activeTab),'plan');
      await page.evaluate(()=>switchTab('today'));
      return {url:url.slice(0,60),next:after.next};
    });

    await check('다른 날을 미리 보면 이 날로 부르고, 빈 날에서 하루 회고로 간다. 공유 사본 HTML은 글자로만',async()=>{
      await today('.companion-day-picker button').nth(1).click();
      const second=await hud();
      assert.deepEqual({label:second.expenseLabel,value:second.expense,progress:second.progress,badge:second.badge,pressed:second.pressed},{label:'이 날 지출',value:'₩42,000',progress:'이 날 일정 완주',badge:'D-1',pressed:1});
      assert.equal(await page.evaluate(()=>document.activeElement?.getAttribute('aria-pressed')),'true','고른 날짜 버튼에 포커스');
      await today('.companion-day-picker button').nth(0).click();
      const first=await hud();
      assert.deepEqual({label:first.expenseLabel,value:first.expense,progress:first.progress},{label:'오늘 지출',value:'₩16,000',progress:'오늘 일정 완주'});
      assert.match(first.expenseSub,/12 · 1건 기록$/);
      await today('.companion-day-picker button').nth(2).click();
      assert.match(await today('.hud-city-badge').textContent(),/빈 날 <i id="xss-city">도시<\/i>/);
      assert.equal(await page.evaluate(()=>['xss-title','xss-time','xss-city'].filter(id=>document.getElementById(id)).length),0);
      await today('.companion-next [data-on-click="today.openJournal"]').click();
      assert.deepEqual(await page.evaluate(()=>({tab:State.activeTab,day:State.activeJournalDay})),{tab:'journal',day:2});
      await page.evaluate(()=>switchTab('today'));
      await today('.companion-day-picker button').nth(1).click();
      assert.match(await today('.companion-next > p').textContent(),/<b id="xss-time">저녁<\/b>/);
      assert.equal(await page.evaluate(()=>document.getElementById('xss-time')),null);
      return {second:second.expenseLabel,first:first.expenseLabel};
    });

    await check('여행지 날짜가 바뀌면(자정) 다시 그려 그날을 연다',async()=>{
      await page.evaluate(()=>{State.companionTodaySelection=null;SulsulTravel.TodayView.render();});
      assert.equal((await hud()).pressed,0);
      await page.clock.fastForward('13:00:00');
      await page.clock.runFor(60000);
      const next=await hud();
      assert.equal(next.pressed,1,'둘째 날이 열린다');
      assert.match(next.clock,/^00:0\d$/);
      assert.equal(next.expenseLabel,'오늘 지출');
      return {clock:next.clock};
    });

    await check('화면의 모든 data-on-* 이름이 등록되어 있고, 320px에서 가로로 넘치지 않는다(일정 없는 여행 포함)',async()=>{
      await page.setViewportSize({width:320,height:740});
      await today('.companion-day-picker button').nth(2).click();
      const collect=()=>page.evaluate(()=>[...new Set([...document.querySelectorAll('#today-overview-container [data-on-click],#today-overview-container [data-on-change],#today-overview-container [data-on-input]')].map(e=>e.dataset.onClick||e.dataset.onChange||e.dataset.onInput))]);
      const names=[...await collect()];
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
      // 일정이 하나도 없는 여행의 빈 화면(메모리에서만 비우고 되돌린다).
      const emptyNames=await page.evaluate(()=>{const trip=getActiveTrip(),days=trip.days;trip.days=[];try{SulsulTravel.TodayView.render();return [...document.querySelectorAll('#today-overview-container [data-on-click]')].map(e=>e.dataset.onClick);}finally{trip.days=days;SulsulTravel.TodayView.render();}});
      assert.deepEqual(emptyNames,['draftStudio.open','shell.switchTab']);
      const all=[...new Set([...names,...emptyNames])];
      const missing=await page.evaluate(list=>list.filter(name=>!SulsulTravel.UiActions.has(name)),all);
      assert.deepEqual(missing,[]);
      assert.equal(await page.evaluate(()=>document.querySelectorAll('#today-overview-container [onclick],#today-overview-container [onchange],#today-overview-container [oninput]').length),0,'오늘 화면에는 인라인 처리기가 없다(현장 편집 도구는 v2.4.3에서 liveEdit.*로 옮겼다)');
      return all.filter(name=>/^(today|shell)\./.test(name)).sort();
    });

    await check('페이지 오류가 없다',async()=>{assert.deepEqual(errors,[]);return {dialogs:dialogs.length};});
  }finally{await browser.close();server.close();}
  const passed=results.every(result=>result.passed);
  console.log(JSON.stringify({passed,checks:results.length,results},null,2));
  process.exitCode=passed?0:1;
})().catch(error=>{console.error(error);process.exitCode=1;server.close();});
