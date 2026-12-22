/* 워크스페이스 머리글·주요 탭·여행 도구 메뉴(SulsulTravel.WorkspaceHeader, v2.4.7)를 실제 버튼과 키로 검사한다.
 * 가상 주소(travel.test)에서 앱 파일만 내려주고 다른 외부 요청은 막는다. 합성 여행만 쓴다.
 * - 머리글과 주요 탭에는 인라인 처리기가 없다(shell.switchView·shell.switchTab·workspace.readTitle). 늘 숨겨 두던 머리글 지도 버튼은 없다.
 * - 주요 탭과 '동행·백업'은 해당 탭으로 옮기고, 내 여행 버튼은 허브로 간다.
 * - 여행 제목은 누르거나 Enter·Space를 눌러 전체 제목을 본다(h2 role="button", ui-actions.js가 키를 click으로 바꾼다).
 * - 여행 도구 메뉴는 도구를 고르면 닫힌다. v2.4.6은 통계·환율·회화·공유 창을 닫은 뒤에도 메뉴가 열린 채 화면 위쪽을 가렸다.
 * - 메뉴 바깥을 누르면 닫히고, 창이 없을 때 Esc는 메뉴를 닫고 메뉴 머리로 초점을 돌린다. 창이 열려 있으면 Esc는 창부터 닫는다. */
const {chromium}=require('./helpers/playwright.cjs');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const types={'.html':'text/html','.js':'application/javascript','.mjs':'application/javascript','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.png':'image/png','.svg':'image/svg+xml'};
const TITLE='아주 긴 가상 여행 제목이 머리글에서 잘려 보이는 경우를 확인하는 합성 여행';
(async()=>{const browser=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{})});const result={};
try{
  const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'}),page=await context.newPage(),errors=[];
  await context.route('**/*',route=>{const u=new URL(route.request().url());if(u.hostname!=='travel.test')return route.abort();
    const file=path.resolve(root,'.'+u.pathname.replace(/\/$/,'/index.html'));if(!file.startsWith(root+path.sep))return route.fulfill({status:403,body:''});
    fs.readFile(file,(e,b)=>e?route.fulfill({status:404,body:''}):route.fulfill({status:200,contentType:types[path.extname(file)]||'application/octet-stream',body:b}));});
  page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&!/Failed to load resource/.test(m.text()))errors.push(m.text());});
  page.on('dialog',d=>d.accept());
  await page.goto('https://travel.test/',{waitUntil:'networkidle'});await page.waitForFunction(()=>window.SulsulShell?.started);
  await page.addStyleTag({content:'*,*::before,*::after{transition:none!important;animation:none!important}'});
  await page.evaluate(async title=>{
    const trip={id:'header-synthetic',title,startDate:'2030-10-07',endDate:'2030-10-08',timeZone:'America/Santiago',cities:['가상시'],countries:['칠레'],revision:0,currency:'KRW',budget:1000,checklist:[],planBlockMeta:{},
      days:[{id:'d1',dayNum:1,date:'2030-10-07',city:'가상시',spots:[{id:'s1',title:'항구 산책',time:'09:00',cat:'sight'}]},{id:'d2',dayNum:2,date:'2030-10-08',city:'가상시',spots:[]}],journals:{},activityRecords:{},momentEntries:[],expenses:[]};
    State.trips=await TripRepository.saveAll([trip]);openTripWorkspace(trip.id);
  },TITLE);
  await page.waitForTimeout(400);
  const menu=page.locator('details.travel-tools');
  const menuOpen=()=>menu.evaluate(e=>e.open);
  const openModals=()=>page.evaluate(()=>[...document.querySelectorAll('.sheet-container:not(.sheet-closed)')].map(e=>e.id));
  const closeAll=()=>page.evaluate(()=>{for(const m of document.querySelectorAll('.sheet-container:not(.sheet-closed)'))closeModal(m.id,true);});

  // 1) 모양: 고정 모듈, 머리글·주요 탭에 인라인 없음, 동작 이름, 숨긴 지도 버튼 없음
  result.shape=await page.evaluate(()=>({frozen:Object.isFrozen(SulsulTravel.WorkspaceHeader),
    inline:document.querySelectorAll('.companion-trip-bar [onclick],.companion-trip-bar [onkeydown],#companion-main-nav [onclick],#nav-tab-sync[onclick]').length,
    nav:[...document.querySelectorAll('#companion-main-nav button')].map(b=>`${b.dataset.onClick}:${b.dataset.tab}`),
    sync:`${document.getElementById('nav-tab-sync').dataset.onClick}:${document.getElementById('nav-tab-sync').dataset.tab}`,
    title:document.getElementById('ws-trip-sub-title').dataset.onClick,headerMap:!!document.getElementById('ws-btn-header-map')}));
  assert.deepEqual(result.shape,{frozen:true,inline:0,nav:['plan','today','expenses','journal','checklist'].map(t=>`shell.switchTab:${t}`),sync:'shell.switchTab:sync',title:'workspace.readTitle',headerMap:false});

  // 2) 주요 탭·동행·백업·내 여행 버튼
  result.tabs=[];
  for(const tab of ['today','expenses','journal','checklist','plan']){
    await page.locator(`#nav-tab-${tab}`).click();await page.waitForTimeout(150);
    result.tabs.push(await page.evaluate(()=>`${State.activeTab}:${document.querySelector('#companion-main-nav [aria-current="page"]')?.id}`));
  }
  assert.deepEqual(result.tabs,['today','expenses','journal','checklist','plan'].map(t=>`${t}:nav-tab-${t}`));
  await page.locator('#nav-tab-checklist').click();await page.waitForTimeout(150);
  await page.locator('#nav-tab-sync').click();await page.waitForTimeout(150);
  result.sync=await page.evaluate(()=>State.activeTab);assert.equal(result.sync,'sync');
  // 머리글의 내 여행 버튼은 지금 스타일(companion-refresh.css)이 늘 숨긴다. 동작 연결만 프로그램 클릭으로 확인한다.
  await page.evaluate(()=>document.querySelector('.companion-trip-bar [data-on-click="shell.switchView"]').click());await page.waitForTimeout(200);
  result.hub=await page.evaluate(()=>State.currentView);assert.equal(result.hub,'hub');
  await page.evaluate(()=>openTripWorkspace('header-synthetic'));await page.waitForTimeout(300);

  // 3) 여행 제목: 누름·Enter·Space로 전체 제목
  const readTitle=async open=>{await open();await page.waitForTimeout(350);const r=await page.evaluate(()=>({modals:[...document.querySelectorAll('.sheet-container:not(.sheet-closed)')].map(e=>e.id),text:document.getElementById('readable-text-body')?.textContent}));await closeAll();await page.waitForTimeout(150);return r;};
  result.title={
    click:await readTitle(()=>page.locator('#ws-trip-sub-title').click()),
    enter:await readTitle(async()=>{await page.locator('#ws-trip-sub-title').focus();await page.keyboard.press('Enter');}),
    space:await readTitle(async()=>{await page.locator('#ws-trip-sub-title').focus();await page.keyboard.press(' ');})};
  for(const key of ['click','enter','space'])assert.deepEqual(result.title[key],{modals:['modal-readable-text'],text:TITLE},key);

  // 4) 도구를 고르면 메뉴가 닫힌다(창을 연 도구는 창을 닫은 뒤에도 메뉴가 닫혀 있다)
  result.tools={};
  const names=await menu.locator('div button').evaluateAll(list=>list.filter(b=>b.offsetParent!==null).map(b=>b.textContent.trim()));
  for(const name of names){
    await menu.locator('summary').click();await page.waitForTimeout(120);
    assert.equal(await menuOpen(),true,`${name}: 메뉴가 열린다`);
    await menu.locator('div button',{hasText:name}).first().click();await page.waitForTimeout(400);
    const opened=await openModals(),closedRightAway=!(await menuOpen());
    await closeAll();await page.waitForTimeout(150);
    result.tools[name]={opened:opened.length?opened.join():await page.evaluate(()=>`tab:${State.activeTab}`),closed:closedRightAway&&!(await menuOpen())};
  }
  for(const name of ['통계','환율','회화','공유','동행·백업'])assert.ok(result.tools[name],`${name} 도구가 보인다`);
  for(const [name,value] of Object.entries(result.tools))assert.equal(value.closed,true,`${name}: 고른 뒤 메뉴가 닫힌다`);
  assert.equal(result.tools['동행·백업'].opened,'tab:sync');
  assert.equal(names.filter(name=>/SOS|준비/.test(name)).length,0,'바로 옆 SOS 단추·아래 준비 탭과 겹치는 도구는 두지 않는다');
  await page.evaluate(()=>switchTab('plan'));await page.waitForTimeout(150);

  // 5) 바깥 누름과 Esc
  await menu.locator('summary').click();await page.waitForTimeout(120);
  const dates=await page.locator('#ws-trip-sub-dates').boundingBox();
  result.coveredWhileOpen=await page.evaluate(({x,y})=>!!document.elementFromPoint(x,y)?.closest('details.travel-tools'),{x:dates.x+dates.width/2,y:dates.y+dates.height/2});
  await page.mouse.click(4,600);await page.waitForTimeout(120);
  result.outside=await menuOpen();
  await menu.locator('summary').click();await page.waitForTimeout(120);
  await page.keyboard.press('Escape');await page.waitForTimeout(120);
  result.escape={open:await menuOpen(),focus:await page.evaluate(()=>document.activeElement?.matches('details.travel-tools > summary'))};
  // 창이 열려 있으면 Esc는 창부터 닫고, 다음 Esc가 메뉴를 닫는다.
  await menu.locator('summary').click();await page.waitForTimeout(120);
  await page.evaluate(()=>openModal('modal-settings'));await page.waitForTimeout(450);
  await page.keyboard.press('Escape');await page.waitForTimeout(150);
  const afterFirst={modals:await openModals(),menu:await menuOpen()};
  await page.keyboard.press('Escape');await page.waitForTimeout(150);
  result.escapeWithModal={afterFirst,afterSecond:await menuOpen()};
  assert.deepEqual({outside:result.outside,escape:result.escape,escapeWithModal:result.escapeWithModal},
    {outside:false,escape:{open:false,focus:true},escapeWithModal:{afterFirst:{modals:[],menu:true},afterSecond:false}});

  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({passed:true,checks:'고정 모듈·인라인 없음·숨긴 지도 버튼 없음, 주요 탭·동행·백업·내 여행, 제목 누름·Enter·Space, 도구를 고르면 메뉴 닫힘, 바깥 누름·Esc·창이 있을 때 Esc 순서',...result}));
}catch(error){console.error(error);console.log(JSON.stringify({passed:false,error:String(error.message||error).slice(0,600)}));process.exitCode=1;}
finally{await browser.close();}})();
