/* 여행 화면 개편 회귀(v3.0.1): 위쪽 다섯 탭과 여행 바, 날짜 줄, 순서 편집 도구의 자리, 알림과 SOS, SOS 전화 단추, 퀵 캡슐 사진,
 * 원화만 쓰는 여행의 환전, 지도 출처, 여행에서 여는 전체 통계. 합성 자료와 임시 프로필만 쓴다. */
const {chromium}=require('./helpers/playwright.cjs');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const root=path.resolve(process.env.SULSUL_TEST_ROOT||path.join(__dirname,'..'));
const types={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.png':'image/png','.webp':'image/webp','.json':'application/json','.woff2':'font/woff2'};
const server=http.createServer((req,res)=>{
  const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname),file=path.resolve(root,'.'+(pathname==='/'?'/index.html':pathname));
  if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}
  fs.readFile(file,(error,content)=>{if(error){res.writeHead(404).end();return;}res.setHeader('Content-Type',types[path.extname(file)]||'application/octet-stream');res.end(content);});
});
const iso=(start,offset)=>new Date(Date.parse(start+'T00:00:00Z')+offset*864e5).toISOString().slice(0,10);
// 여섯째 날이 오늘(2031-07-02)인 열흘 여행. 날짜 줄이 화면보다 길다.
const trip=(id,country,city,currency,extra={})=>({id,title:`가상 ${city} 여행`,startDate:'2031-06-27',endDate:'2031-07-06',durationDays:10,timeZone:'Asia/Seoul',countries:[country],cities:[city],revision:0,currency:'KRW',activeCurrencies:currency==='KRW'?['KRW']:['KRW',currency],budget:1000000,status:'ongoing',
  days:Array.from({length:10},(_,i)=>({id:`${id}-d${i}`,dayNum:i+1,date:iso('2031-06-27',i),city,title:`${city} ${i+1}일째`,spots:[['09:00','아침 산책'],['12:30','점심'],['15:00','미술관'],['19:00','저녁']].map(([time,title],n)=>({id:`${id}-${i}-${n}`,time,title,cat:n%2?'food':'tour',completed:false,fixed:false}))})),
  journals:{},expenses:[],checklist:[],activityRecords:{},momentEntries:[],...extra});
const TRIPS=[trip('tw','대만','타이베이','TWD'),trip('kr','대한민국','강릉','KRW'),trip('zz','아프가니스탄','카불','KRW')];
const results=[],check=async(name,fn)=>{try{results.push({name,passed:true,detail:await fn()});}catch(error){results.push({name,passed:false,error:String(error.stack||error)});}};

(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin=`http://127.0.0.1:${server.address().port}`,browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,headless:true}),errors=[];
  const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block',timezoneId:'Asia/Seoul'}),page=await context.newPage();
  await context.addInitScript(list=>{if(!sessionStorage.getItem('seeded')){sessionStorage.setItem('seeded','1');localStorage.setItem('st_demo_choice_v1','started');localStorage.setItem('st_trips_v2',JSON.stringify(list));}},TRIPS);
  await context.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
  page.setDefaultTimeout(8000);page.on('pageerror',error=>errors.push(error.message));
  await page.clock.install({time:new Date('2031-07-02T10:30:00+09:00')});
  // 탭은 읽던 자리를 다음 프레임에 되돌린다. 그 프레임을 먼저 보내야 검사가 옮긴 자리가 남는다.
  const show=async(id,tab)=>{await page.evaluate(([id,tab])=>{document.querySelectorAll('.sheet-container:not(.sheet-closed)').forEach(modal=>closeModal(modal.id,true));openTripWorkspace(id);switchTab(tab);},[id,tab]);await page.clock.runFor(60);await page.evaluate(()=>scrollTo(0,0));};
  const isOpen=id=>page.evaluate(id=>{const modal=document.getElementById(id);return Boolean(modal)&&!modal.classList.contains('sheet-closed');},id);
  const size=async(width,height=844)=>{await page.setViewportSize({width,height});await page.clock.runFor(200);};
  try{
    await page.goto(origin+'/');await page.waitForFunction(()=>window.SulsulShell?.started);
    await page.addStyleTag({content:'*,*::before,*::after{animation:none!important;transition:none!important;scroll-behavior:auto!important}'});

    await check('다섯 탭은 위쪽 한 줄이고 내리면 머리 바로 아래에 붙는다. 여행 바의 SOS와 여행 도구는 좁으면 두 줄로, 넓으면 나란히 선다',async()=>{
      const seen=[];
      for(const width of [320,390,640,768,1280]){
        await size(width);await show('tw','today');
        const top=await page.evaluate(()=>{const box=selector=>document.querySelector(selector).getBoundingClientRect(),nav=box('#companion-main-nav'),tabs=[...document.querySelectorAll('#companion-main-nav > button')].map(button=>button.getBoundingClientRect());
          return {names:[...document.querySelectorAll('#companion-main-nav > button')].map(button=>button.textContent.trim()).join(' '),row:new Set(tabs.map(tab=>Math.round(tab.top))).size,small:tabs.filter(tab=>tab.height<44||tab.width<44).length,under:nav.top>=box('.companion-trip-bar').bottom-1,stacked:box('.travel-tools summary').top>=box('#ws-btn-sos').bottom-1,over:document.documentElement.scrollWidth-innerWidth};});
        await page.evaluate(()=>scrollTo(0,700));await page.clock.runFor(60);
        // 붙는 자리는 머리글 높이를 잰 다음 프레임에 맞춰진다.
        await page.waitForFunction(()=>Math.abs(document.getElementById('companion-main-nav').getBoundingClientRect().top-document.querySelector('.companion-app-header').getBoundingClientRect().bottom)<=1.5);
        const stuck=await page.evaluate(()=>{const nav=document.getElementById('companion-main-nav').getBoundingClientRect(),head=document.querySelector('.companion-app-header').getBoundingClientRect();return {gap:Math.abs(nav.top-head.bottom)<=1.5,hit:document.elementFromPoint(nav.left+nav.width/2,nav.top+nav.height/2)?.closest('#companion-main-nav')!==null};});
        seen.push({width,...top,...stuck});
      }
      assert.ok(seen.every(item=>item.names==='일정 오늘 지출 기록 준비'&&item.row===1&&!item.small&&item.under&&item.over<=0&&item.gap&&item.hit),JSON.stringify(seen));
      assert.deepEqual(seen.map(item=>item.stacked),[true,true,false,false,false],JSON.stringify(seen));
      return seen.map(item=>item.width);
    });

    await check('여행 바의 SOS는 한 곳이고, 한 줄 알림은 뒤로가기와 SOS를 덮지 않는다',async()=>{
      await size(390);await show('tw','today');
      const sos=await page.evaluate(()=>[...document.querySelectorAll('#view-workspace [data-on-click="companionModals.openSos"]')].filter(button=>button.getClientRects().length).map(button=>button.id));
      assert.deepEqual(sos,['ws-btn-sos']);
      const covered=[];
      for(const width of [320,360,390,430,768]){
        await size(width);
        covered.push(await page.evaluate(()=>{showToast('저장했습니다.',{mark:'check'});const toast=document.getElementById('sulsul-global-toast').getBoundingClientRect(),hit=['#ws-btn-sos','.trip-bar-back'].filter(selector=>{const box=document.querySelector(selector).getBoundingClientRect();return box.left<toast.right&&box.right>toast.left&&box.top<toast.bottom&&box.bottom>toast.top;});return hit.join(' ');}));
        await page.clock.runFor(4000);
      }
      assert.deepEqual(covered,['','','','','']);
      return sos;
    });

    await check('날짜 줄은 고른 날이 보이게 밀려 있고, 여행 중이면 오늘과 기록 탭이 오늘(여섯째 날)에서 열린다',async()=>{
      const strip=async selector=>page.evaluate(selector=>{const pressed=document.querySelector(`${selector} [aria-pressed="true"]`),row=pressed.parentElement,a=pressed.getBoundingClientRect(),b=row.getBoundingClientRect();return {day:pressed.textContent.replace(/\s+/g,' ').trim(),long:row.scrollWidth>row.clientWidth+4,seen:a.left>=Math.max(0,b.left)-1&&a.right<=Math.min(innerWidth,b.right)+1};},selector);
      await size(390);await show('tw','today');const today=await strip('#today-overview-container .companion-day-picker');
      await show('tw','journal');const journal=await strip('#tab-content-journal .companion-day-picker');
      for(const item of [today,journal]){assert.match(item.day,/7\.2|7월 2일|6/,JSON.stringify(item));assert.deepEqual([item.long,item.seen],[true,true],JSON.stringify(item));}
      assert.equal(await page.evaluate(()=>State.activeJournalDay),5);
      return {today:today.day,journal:journal.day};
    });

    await check('순서·위치 편집은 켜면 맨 위에 도구가 붙고, 끄면 아래 일정 다듬기로 돌아간다',async()=>{
      const place=scope=>page.evaluate(scope=>{const root=document.querySelector(scope),bar=root.querySelector('.live-toolbar').getBoundingClientRect(),first=root.querySelector('.companion-spot').getBoundingClientRect();return {above:bar.top<first.top,count:root.querySelectorAll('.live-toolbar').length,inTune:Boolean(root.querySelector('.today-tune .live-toolbar')),pressed:root.querySelector('[data-live-action="order-mode"]').getAttribute('aria-pressed')};},scope);
      const seen=[];
      await show('tw','today');
      for(const scope of ['#today-overview-container','#plan-block-detail-container']){
        if(scope.startsWith('#plan')){await show('tw','plan');await page.evaluate(()=>SulsulTravel.PlanBlocks.openBlock(0));}
        assert.deepEqual(await place(scope),{above:false,count:1,inTune:true,pressed:'false'},scope);
        await page.evaluate(()=>SulsulTravel.LiveItineraryUI.toggleEditing());assert.deepEqual(await place(scope),{above:true,count:1,inTune:false,pressed:'true'},scope);
        await page.evaluate(()=>SulsulTravel.LiveItineraryUI.toggleEditing());assert.equal((await place(scope)).above,false,scope);seen.push(scope);
      }
      await page.evaluate(()=>SulsulTravel.PlanBlocks.hideDetail({restoreScroll:false}));
      return seen;
    });

    await check('SOS 창 아래에는 언제나 전화 단추 하나가 있다. 모르는 나라는 영사콜센터로 건다',async()=>{
      const calls={};
      for(const id of ['tw','kr','zz']){
        await show(id,'today');await page.click('#ws-btn-sos');assert.equal(await isOpen('modal-sos-emergency'),true);
        calls[id]=await page.evaluate(()=>[...document.querySelectorAll('#sos-actions a[href^="tel:"]')].map(link=>{const box=link.getBoundingClientRect();return {tel:link.getAttribute('href'),big:box.height>=44&&box.width>=120,seen:box.bottom<=innerHeight&&box.top>=0};}));
        await page.evaluate(()=>closeModal('modal-sos-emergency',true));
      }
      for(const [id,list] of Object.entries(calls))assert.ok(list.length===1&&list[0].big&&list[0].seen,`${id} ${JSON.stringify(list)}`);
      assert.deepEqual([calls.tw[0].tel,calls.kr[0].tel,calls.zz[0].tel],['tel:119','tel:119','tel:+82232100404']);
      return calls;
    });

    await check('퀵 캡슐의 사진은 찍기와 고르기가 따로 있고, 고르기는 카메라를 열지 않는다',async()=>{
      await show('tw','today');await page.evaluate(()=>SulsulTravel.QuickCapsule.open());
      const inputs=await page.evaluate(()=>['capsule-photo-input','capsule-photo-pick'].map(id=>[document.querySelector(`label[for="${id}"]`).textContent.trim(),document.getElementById(id).getAttribute('capture'),document.querySelector(`label[for="${id}"]`).getBoundingClientRect().height>=44]));
      assert.deepEqual(inputs,[['사진 찍기','environment',true],['고르기',null,true]]);
      await page.evaluate(()=>document.querySelectorAll('.sheet-container:not(.sheet-closed)').forEach(modal=>closeModal(modal.id,true)));
      return inputs;
    });

    await check('원화만 쓰는 여행에는 환전 단추와 환율 계산기가 없고, 외화를 쓰는 여행에는 있다',async()=>{
      const tools=()=>page.evaluate(()=>['exp-btn-exchange','quick-currency-converter','exp-view-tab-exchanges'].map(id=>document.getElementById(id).getClientRects().length>0));
      await show('kr','expenses');const won=await tools();await show('tw','expenses');const foreign=await tools();
      assert.deepEqual([won,foreign],[[false,false,false],[true,true,true]]);
      return 'ok';
    });

    await check('일정 지도 아래에 OpenStreetMap 출처가 보인다',async()=>{
      await show('tw','plan');await page.click('#companion-plan-nav [data-plan-presentation="map"]');
      await page.waitForFunction(()=>/OpenStreetMap/.test(document.getElementById('subtab-view-map').innerText));
      return 'ok';
    });

    await check('여행 도구의 통계는 이 여행으로 열리고, 모든 여행으로 바꿀 수 있다',async()=>{
      await show('tw','today');await page.click('details.travel-tools summary');await page.click('details.travel-tools [data-on-click="lifetimeAnalytics.open"]');
      const pressed=()=>page.evaluate(()=>['workspace','lifetime'].map(name=>document.getElementById(`btn-tab-stat-${name}`).getAttribute('aria-pressed')));
      assert.deepEqual(await pressed(),['true','false']);await page.click('#btn-tab-stat-lifetime');assert.deepEqual(await pressed(),['false','true']);
      assert.equal(await page.evaluate(()=>document.getElementById('stat-card-trips').getClientRects().length>0),true,'모은 여행의 통계가 보인다');
      await page.evaluate(()=>closeModal('modal-analytics',true));
      return 'ok';
    });

    await check('페이지 오류가 없다',async()=>{assert.deepEqual(errors,[]);return 'ok';});
  }finally{await browser.close();server.close();}
  const passed=results.every(result=>result.passed);
  console.log(JSON.stringify({passed,checks:results.length,results},null,2));
  process.exitCode=passed?0:1;
})().catch(error=>{console.error(error);process.exitCode=1;server.close();});
