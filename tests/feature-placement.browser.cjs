/* 기능 배치 회귀(v2.6.8). 자주 쓰는 것이 첫 화면에 있고, 드물거나 위험한 것은 한 단계 안쪽에 있는지 실제 좌표로 잰다.
 * 1) 지출: '지출 기록'이 첫 화면에 있고 맨 위 금액이 여행 중 오늘 쓴 금액과 같다.
 * 2) 홈: 여행이 적으면 필터를 접어 첫 여행이 첫 화면에 보이고, 5개부터 펴며, 목록 보기는 진행 중 여행이 먼저다.
 * 3) 카드의 더보기 창: 사진·PDF·삭제가 한곳에 있고, 사진이 있을 때만 되돌리기가 보인다. 여행 이름의 HTML은 글자로만 보인다.
 * 4) 여행 도구에서 동행·백업으로 바로 가고, Gist 백업은 설정의 백업 탭에 있다.
 * 0) 앱을 연 뒤 화면을 내리고 처음 눌러도 맨 위로 튀지 않는다(뒤로가기 가드 교체).
 * 5) 준비 분류는 한 줄, 오늘 카드는 완료만, 일정 화면의 주 버튼은 일정 추가다. */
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
  const origin=`http://127.0.0.1:${server.address().port}`,browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH});
  const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block',timezoneId:'Asia/Seoul'}),page=await context.newPage(),errors=[];
  page.setDefaultTimeout(8000);page.on('pageerror',error=>errors.push(error.message));
  await context.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
  try{
    await page.goto(origin+'/',{waitUntil:'networkidle'});await page.waitForFunction(()=>window.SulsulShell?.started);
    await page.addStyleTag({content:'*,*::before,*::after{animation:none!important;transition:none!important;scroll-behavior:auto!important}'});
    const seed=count=>page.evaluate(async count=>{
      const key=offset=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul'}).format(new Date(Date.now()+offset*864e5));
      const spot=(id,time)=>({id,name:`가상 장소 ${id}`,time,category:'관광',city:'가상시'});
      const make=(id,title,start)=>({id,title,startDate:key(start),durationDays:3,timeZone:'Asia/Seoul',countries:['대한민국'],cities:['가상시'],revision:0,currency:'KRW',activeCurrencies:['KRW'],budget:300000,
        days:[0,1,2].map(i=>({id:`${id}-d${i}`,dayNum:i+1,date:key(start+i),city:'가상시',spots:i===1?[spot(`${id}-a`,'00:10'),spot(`${id}-b`,'23:50')]:[]})),journals:{},activityRecords:{},momentEntries:[],checklist:[],exchanges:[],
        expenses:[{id:`${id}-e0`,title:'가상 어제 지출',amount:5000,curr:'KRW',krw:5000,date:key(start),cat:'food',payMethod:'card',type:'expense'},{id:`${id}-e1`,title:'가상 오늘 지출',amount:12000,curr:'KRW',krw:12000,date:key(start+1),cat:'food',payMethod:'card',type:'expense'}]});
      const trips=[make('place-now','가상 진행 여행 <b id="xss-menu">굵게</b>',-1)];
      for(let i=1;i<count;i++)trips.push(make(`place-later-${i}`,`가상 예정 여행 ${i}`,30*i));
      State.trips=await TripRepository.saveAll(trips);State.activeTripId='place-now';switchView('hub');SulsulTravel.HubView.render();
    },count);
    const box=selector=>page.locator(selector).first().evaluate(element=>{const r=element.getBoundingClientRect();return {top:Math.round(r.top+scrollY),bottom:Math.round(r.bottom+scrollY),width:Math.round(r.width),height:Math.round(r.height)};});
    const openTab=async tab=>{await page.evaluate(tab=>{openTripWorkspace('place-now');switchTab(tab);scrollTo(0,0);},tab);await page.waitForTimeout(200);};
    const closed=id=>page.locator('#'+id).evaluate(element=>element.classList.contains('sheet-closed'));
    await seed(2);

    // 반드시 맨 먼저 한다. 가드 교체는 앱을 연 뒤 첫 누름에서 한 번만 일어난다.
    await check('화면을 내린 뒤 첫 누름에 스크롤 위치가 그대로다',async()=>{
      await openTab('expenses');await page.evaluate(()=>scrollTo({top:500,behavior:'instant'}));await page.waitForTimeout(100);
      const before=await page.evaluate(()=>Math.round(scrollY));assert.ok(before>200,String(before));
      await page.mouse.click(3,400);await page.waitForFunction(()=>history.state?.stAppNavigation?.activated===true);await page.waitForTimeout(300);
      assert.equal(await page.evaluate(()=>Math.round(scrollY)),before);assert.equal(await page.evaluate(()=>history.scrollRestoration),'auto');return before;
    });

    for(const [width,height] of [[390,844],[360,640]])await check(`${width}×${height} 지출 기록과 첫 여행이 메뉴에 가리지 않고 첫 화면에 있다`,async()=>{
      await page.setViewportSize({width,height});await page.evaluate(()=>{switchView('hub');scrollTo(0,0);});await page.waitForTimeout(150);
      const trip=await box('#trip-cards-grid .hub-trip-open'),dock=await page.locator('#hub-bottom-nav').evaluate(element=>element.getBoundingClientRect().top);assert.ok(trip.top<dock,JSON.stringify({trip,dock}));
      await openTab('expenses');const nav=await page.locator('#companion-main-nav').evaluate(element=>element.getBoundingClientRect().bottom),add=await box('.expense-quick .expense-add-action');
      assert.ok(add.top>=nav&&add.bottom<=height&&add.height>=48,JSON.stringify({add,nav}));return {trip,add,nav};
    });
    await page.setViewportSize({width:390,height:844});

    await check('지출 맨 위 금액은 여행 중 오늘 쓴 금액이고, 누르면 내역으로 간다',async()=>{
      await openTab('expenses');
      assert.equal(await page.textContent('#exp-quick-label'),'오늘 쓴 금액');assert.equal(await page.textContent('#exp-quick-value'),'₩12,000');assert.match(await page.textContent('#exp-quick-sub'),/내역 2건/);
      await page.locator('.expense-quick-spent').click();
      await page.waitForFunction(()=>{const top=document.getElementById('exp-list-head').getBoundingClientRect().top;return top>=60&&top<700;});
      const head=await page.locator('#exp-list-head').evaluate(element=>element.getBoundingClientRect().top);
      await page.locator('.expense-quick .expense-add-action').click();assert.equal(await closed('modal-expense'),false);await page.evaluate(()=>closeModal('modal-expense',true));
      const small=await page.locator('#tab-content-expenses button').evaluateAll(list=>list.filter(b=>b.offsetParent).map(b=>({name:b.textContent.trim(),...(r=>({w:r.width,h:r.height}))(b.getBoundingClientRect())})).filter(b=>b.w<43.5||b.h<43.5));
      assert.deepEqual(small,[]);return {head};
    });

    await check('여행이 적으면 필터를 접고 5개부터 펴며, 직접 여닫은 상태는 다시 그려도 남는다',async()=>{
      await page.evaluate(()=>switchView('hub'));const panel=page.locator('#hub-filter-panel'),toggle=page.locator('#hub-filter-toggle');
      assert.equal(await panel.isHidden(),true);assert.equal(await toggle.getAttribute('aria-expanded'),'false');
      await seed(5);assert.equal(await panel.isVisible(),true);assert.equal(await toggle.getAttribute('aria-expanded'),'true');
      await toggle.click();await page.evaluate(()=>SulsulTravel.HubView.render());assert.equal(await panel.isHidden(),true);
      await toggle.click();assert.equal(await panel.isVisible(),true);assert.equal(await page.evaluate(()=>document.activeElement.id),'hub-search-input');
      await page.evaluate(()=>{State.hubViewMode='list';SulsulTravel.HubView.renderCards();});
      assert.equal(await page.locator('#trip-cards-grid .trip-st-card').first().getAttribute('data-trip-id'),'place-now','목록 보기에서 진행 중 여행이 먼저다');
      await page.evaluate(()=>{State.trips=[];SulsulTravel.HubView.render();});assert.equal(await page.locator('#hub-list-head').isHidden(),true);assert.equal(await panel.isHidden(),true);
      await seed(2);await page.evaluate(()=>{State.hubViewMode='grid';SulsulTravel.HubView.renderCards();});
    });

    await check('더보기 창에 사진·PDF·삭제가 모이고, 삭제는 확인 창을 거친다',async()=>{
      await page.evaluate(()=>switchView('hub'));
      const open=()=>page.locator('[data-on-click="hub.openMenu"][data-trip-id="place-now"]').first().click();
      await open();assert.equal(await closed('modal-hub-trip-menu'),false);assert.equal(await page.evaluate(()=>State.currentView),'hub','카드가 함께 열리지 않는다');
      const labels=await page.locator('.hub-trip-menu button').evaluateAll(list=>list.map(b=>b.textContent.trim()));assert.deepEqual(labels,['대표 사진 등록','PDF 여행 보고서','이 일정으로 새 여행','여행 삭제']);
      assert.equal(await page.locator('#xss-menu').count(),0);assert.match(await page.textContent('#hub-trip-menu-title'),/<b id="xss-menu">/);
      await page.locator('#modal-hub-trip-menu .sheet-x').click();assert.equal(await closed('modal-hub-trip-menu'),true);
      await open();await page.locator('.hub-trip-menu [data-on-click="hub.deleteTrip"]').click();
      assert.equal(await closed('modal-hub-trip-menu'),true);assert.equal(await closed('modal-confirm-delete'),false);assert.equal(await page.evaluate(()=>State.trips.length),2,'확인 전에는 지우지 않는다');
      await page.evaluate(()=>closeModal('modal-confirm-delete',true));return labels;
    });

    await check('여행 도구에서 동행·백업으로 바로 가고, Gist 백업은 설정의 백업 탭에 한 번만 있다',async()=>{
      await openTab('plan');await page.locator('details.travel-tools summary').click();await page.locator('details.travel-tools button',{hasText:'동행·백업'}).click();
      assert.equal(await page.evaluate(()=>State.activeTab),'sync');assert.equal(await page.locator('#tab-content-sync').isVisible(),true);
      await page.evaluate(()=>SulsulTravel.SettingsUI.open('data'));assert.equal(await page.locator('#panel-settings-data #btn-gist-push').isVisible(),true);assert.equal(await page.locator('[id="btn-gist-push"]').count(),1);
      assert.match(await page.textContent('#tab-settings-data'),/동행·백업/);await page.evaluate(()=>closeModal('modal-settings',true));
    });

    await check('여행 도구에서 AI 비서를 열고, 키가 없으면 등록 화면으로 안내하며, 여행이 바뀌면 대화를 비운다',async()=>{
      const chat=page.locator('#modal-ai-chat'),messages=page.locator('#ai-chat-messages > div');
      const openChat=async()=>{await openTab('plan');await page.locator('details.travel-tools summary').click();await page.locator('details.travel-tools button',{hasText:'AI 비서'}).click();};
      await openChat();assert.equal(await closed('modal-ai-chat'),false);assert.equal(await page.evaluate(()=>document.querySelector('details.travel-tools').open),false);
      const send=chat.getByRole('button',{name:'질문 보내기'}),box=await send.boundingBox();assert.ok(box.width>=44&&box.height>=44,JSON.stringify(box));
      await chat.getByLabel('AI 비서에게 물어볼 내용').fill('우산이 필요할까?');await send.click();
      await chat.getByText('Gemini API 키가 필요합니다').waitFor();assert.equal(await messages.count(),3);
      await page.evaluate(()=>closeModal('modal-ai-chat',true));await openChat();assert.equal(await messages.count(),3,'같은 여행이면 대화가 남는다');
      const ids=await page.evaluate(()=>[State.activeTripId,State.trips.find(t=>t.id!==State.activeTripId).id]);
      await page.evaluate(id=>{closeModal('modal-ai-chat',true);openTripWorkspace(id);openModal('modal-ai-chat');},ids[1]);assert.equal(await messages.count(),1,'다른 여행이면 비운다');
      // 답을 기다리는 동안 여행을 바꾸면 늦게 온 답을 새 대화에 넣지 않는다.
      const late=await page.evaluate(async id=>{const original=window.callGeminiApiWithFallback;let done;window.callGeminiApiWithFallback=()=>new Promise(resolve=>{done=resolve;});try{document.getElementById('ai-chat-input').value='늦은 질문';const sent=SulsulTravel.AiChat.send();closeModal('modal-ai-chat',true);openTripWorkspace(id);openModal('modal-ai-chat');done('늦은 답');await sent;return document.getElementById('ai-chat-messages').textContent.includes('늦은');}finally{window.callGeminiApiWithFallback=original;closeModal('modal-ai-chat',true);}},ids[0]);
      assert.equal(late,false);
    });

    await check('준비 분류는 한 줄이고 고른 분류가 보이는 곳에 있다',async()=>{
      await openTab('checklist');const chips=page.locator('#checklist-category-chips');
      const tops=await chips.locator('button').evaluateAll(list=>[...new Set(list.map(b=>Math.round(b.getBoundingClientRect().top)))]);assert.equal(tops.length,1,JSON.stringify(tops));
      await chips.locator('button').last().click();await page.waitForTimeout(150);
      const seen=await chips.evaluate(element=>{const p=element.querySelector('[aria-pressed="true"]').getBoundingClientRect(),c=element.getBoundingClientRect();return p.left>=c.left-1&&p.right<=c.right+1;});assert.equal(seen,true);
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
    });

    await check('오늘 카드는 완료만 보이고, 나머지는 더보기·다음 일정 카드에 있다',async()=>{
      await openTab('today');const cards=page.locator('#today-overview-container .companion-spot-actions');assert.equal(await cards.count(),2);
      assert.deepEqual(await cards.first().locator('button').evaluateAll(list=>list.map(b=>b.dataset.action)),['complete']);
      const menu=page.locator('#today-overview-container .companion-spot-more').first();await menu.locator('summary').click();
      for(const action of ['record','directions','taxi'])assert.equal(await menu.locator(`[data-action="${action}"]`).isVisible(),true,action);
      await menu.locator('summary').click();
      assert.equal(await page.locator('#today-overview-container .live-between-insert:visible').count(),0);
      await page.evaluate(()=>SulsulTravel.LiveItineraryUI.toggleEditing());assert.ok(await page.locator('#today-overview-container .live-between-insert:visible').count()>0,'순서 편집을 열면 사이 추가가 보인다');await page.evaluate(()=>SulsulTravel.LiveItineraryUI.toggleEditing());
      await cards.first().locator('button').click();await page.waitForFunction(()=>getActiveTrip().days[1].spots[0].completed);await page.waitForTimeout(150);
      const done=page.locator('#today-overview-container .companion-completed');await done.locator('summary').first().click();
      assert.deepEqual(await done.locator('.companion-spot-actions').first().locator('button').evaluateAll(list=>list.map(b=>b.dataset.action)),['complete','record'],'완료하면 기록이 바로 보인다');
    });

    await check('일정 화면의 주 버튼은 일정 추가이고 여행 중이면 오늘에 추가한다',async()=>{
      await openTab('plan');const primary=page.locator('.companion-intro-actions .companion-primary');assert.equal(await primary.count(),1);assert.match(await primary.textContent(),/일정 추가/);assert.equal(await primary.getAttribute('data-day'),'1');
    });

    await check('페이지 오류가 없다',async()=>assert.deepEqual(errors,[]));
  }finally{await browser.close();server.close();}
  const passed=results.every(result=>result.passed);console.log(JSON.stringify({passed,results},null,2));if(!passed)process.exitCode=1;
})().catch(error=>{console.error(error);process.exitCode=1;});
