/* 현장 일정 직접 편집(SulsulTravel.LiveItineraryUI, v2.4.3)을 실제 버튼으로 검사한다. 가상 주소(travel.test)에서
 * 앱 파일만 내려주고 다른 외부 요청은 막는다. 합성 여행만 쓰고 사용자 데이터를 쓰지 않는다.
 * - 모듈은 고정되어 있고 툴바·이동 창·이력 창에는 인라인 처리기가 없다(liveEdit.* 동작). 카드와 화면이 부르는 전역 이름은 그대로다.
 * - '이 위치로 이동', 툴바 '변경 되돌리기', 순서 화살표, '일정 보류'를 두 번 눌러도 한 번만 저장하고 충돌 안내를 띄우지 않는다.
 *   v2.4.2는 두 번째 저장이 같은 revision으로 나가 거절되며, 첫 저장이 성공했는데도 '편집을 시작한 뒤 여행이 변경됐습니다'를 띄웠다.
 * - 이동 창을 취소로 닫으면 이동 대상을 비운다. 이력 창의 되돌리기 버튼도 실제로 되돌린다. */
const {chromium}=require('./helpers/playwright.cjs');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const types={'.html':'text/html','.js':'application/javascript','.mjs':'application/javascript','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.png':'image/png','.svg':'image/svg+xml'};
const CONFLICT=/편집을 시작한 뒤 여행이 변경됐습니다/;
(async()=>{const browser=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{})});const result={};
try{
  const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block',hasTouch:true}),page=await context.newPage(),errors=[];
  await context.route('**/*',route=>{const u=new URL(route.request().url());if(u.hostname!=='travel.test')return route.abort();
    const file=path.resolve(root,'.'+u.pathname.replace(/\/$/,'/index.html'));if(!file.startsWith(root+path.sep))return route.fulfill({status:403,body:''});
    fs.readFile(file,(e,b)=>e?route.fulfill({status:404,body:''}):route.fulfill({status:200,contentType:types[path.extname(file)]||'application/octet-stream',body:b}));});
  page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&!/Failed to load resource/.test(m.text()))errors.push(m.text());});
  page.on('dialog',d=>d.accept());
  await page.goto('https://travel.test/',{waitUntil:'networkidle'});await page.waitForFunction(()=>window.SulsulShell?.started);
  await page.addStyleTag({content:'*,*::before,*::after{transition:none!important;animation:none!important}'});
  await page.evaluate(()=>{window.__toasts=[];const original=window.showToast;window.showToast=(message,...rest)=>{window.__toasts.push(String(message));return original(message,...rest);};});
  const seed=()=>page.evaluate(async()=>{const spot=(id,time)=>({id,time,title:'가상 '+id,cat:'sight'});
    const trip={id:'live-ui',title:'가상 현장 여행',startDate:'2030-05-01',endDate:'2030-05-02',countries:['대한민국'],cities:['서울'],currency:'KRW',revision:0,
      days:[{id:'d1',date:'2030-05-01',dayNum:1,city:'서울',title:'첫날',spots:[spot('a','09:00'),spot('b','10:00'),spot('c','11:00')]},{id:'d2',date:'2030-05-02',dayNum:2,city:'서울',title:'둘째',spots:[spot('x','09:00')]}],
      journals:{},activityRecords:{},momentEntries:[],expenses:[],checklist:[]};
    State.trips=await TripRepository.saveAll([trip]);State.activeTripId=trip.id;State.liveOrderEditing=false;State.companionTodaySelection={tripId:trip.id,dayIndex:0};
    switchView('workspace');switchTab('today');renderTodayTab();window.__toasts=[];});
  const view='#today-overview-container';
  const snapshot=()=>page.evaluate(()=>({order:getActiveTrip().days.map(d=>d.spots.filter(s=>!s.removed&&!s.deferred).map(s=>s.id).join('')).join('|'),history:getActiveTrip().planHistory?.length||0,undone:(getActiveTrip().planHistory||[]).filter(e=>e.undoneBy).length,deferred:getActiveTrip().days[0].spots.filter(s=>s.deferred).map(s=>s.id).join(''),toasts:window.__toasts}));
  const settle=()=>page.waitForFunction(()=>!SulsulTravel.LiveItineraryUI.state.saving).then(()=>page.waitForTimeout(300));

  // 1) 모양
  await seed();
  await page.locator(`${view} [data-live-toolbar="history"]`).click();await page.waitForTimeout(400);
  result.shape=await page.evaluate(()=>({frozen:Object.isFrozen(SulsulTravel.LiveItineraryUI),
    inline:document.querySelectorAll('.live-toolbar [onclick],#modal-live-history [onclick]').length,
    toolbar:document.querySelectorAll('#today-overview-container .live-toolbar [data-on-click^="liveEdit."]').length,
    globals:['renderLiveToolbar','openLiveInsert','moveLiveItem','openLiveMove','deferLiveItem','removeLiveItem','restoreLiveItem'].every(n=>typeof window[n]==='function'),
    oldInternals:['liveMoveSession','saveLiveMove','undoLiveSchedule','latestLiveScheduleChange','toggleLiveEditing','openLiveHistory','renderLiveHistory','updateLiveMovePositions','ensureLiveMoveModal'].filter(n=>n in window)}));
  assert.deepEqual(result.shape,{frozen:true,inline:0,toolbar:4,globals:true,oldInternals:[]});
  await page.locator('#modal-live-history').getByRole('button',{name:'변경 이력 닫기'}).click();
  assert.equal(await page.evaluate(()=>document.getElementById('modal-live-history').classList.contains('sheet-closed')),true);

  // 2) 순서 화살표 두 번 누름: 한 번만 옮기고 충돌 안내가 없다.
  await page.locator(`${view} [data-live-action="order-mode"]`).click();
  await page.locator(`${view} [data-spot-id="c"] [data-live-action="up"]`).dblclick();await settle();
  result.arrow=await snapshot();
  assert.deepEqual({order:result.arrow.order,history:result.arrow.history,conflict:result.arrow.toasts.some(t=>CONFLICT.test(t))},{order:'acb|x',history:1,conflict:false});

  // 3) 이동 창: 취소하면 대상을 비우고, '이 위치로 이동'을 두 번 눌러도 한 번만 옮긴다.
  await page.locator(`${view} [data-spot-id="a"] [data-live-action="move"]`).click();await page.waitForTimeout(400);
  await page.locator('#modal-live-move').getByRole('button',{name:'취소'}).click();
  assert.equal(await page.evaluate(()=>SulsulTravel.LiveItineraryUI.state.move),null);
  await page.waitForTimeout(400);await page.locator(`${view} [data-spot-id="a"] [data-live-action="move"]`).click();await page.waitForTimeout(400);
  await page.locator('#live-move-day').selectOption('d2');
  assert.deepEqual(await page.locator('#live-move-position option').evaluateAll(o=>o.map(x=>x.value)),['before:x','end']);
  await page.evaluate(()=>{window.__toasts=[];});
  await page.locator('#live-move-save').dblclick();await settle();
  result.move=await snapshot();result.move.feedback=await page.evaluate(()=>document.getElementById('live-move-feedback').textContent);
  result.move.closed=await page.evaluate(()=>document.getElementById('modal-live-move').classList.contains('sheet-closed'));
  assert.deepEqual({order:result.move.order,history:result.move.history,conflict:result.move.toasts.some(t=>CONFLICT.test(t)),feedback:result.move.feedback,closed:result.move.closed},{order:'cb|xa',history:2,conflict:false,feedback:'',closed:true});

  // 4) 보류 두 번 누름: 한 번만 보류한다.
  await page.evaluate(()=>{window.__toasts=[];});
  await page.locator(`${view} [data-spot-id="b"] [data-live-action="defer"]`).dblclick();await settle();
  result.defer=await snapshot();
  assert.deepEqual({deferred:result.defer.deferred,history:result.defer.history,conflict:result.defer.toasts.some(t=>CONFLICT.test(t))},{deferred:'b',history:3,conflict:false});

  // 5) 툴바 되돌리기 두 번 누름: 마지막 변경 하나만 되돌린다.
  await page.evaluate(()=>{window.__toasts=[];});
  await page.locator(`${view} [data-live-toolbar="undo"]`).dblclick();await settle();
  result.undo=await snapshot();
  assert.deepEqual({deferred:result.undo.deferred,undone:result.undo.undone,conflict:result.undo.toasts.some(t=>CONFLICT.test(t))},{deferred:'',undone:1,conflict:false});

  // 6) 이력 창의 되돌리기 버튼(실제 클릭)은 다음 변경을 되돌리고 목록을 다시 그린다.
  await page.locator(`${view} [data-live-toolbar="history"]`).click();await page.waitForTimeout(400);
  const entries=await page.locator('#modal-live-history .live-history-entry').count();
  await page.locator('#modal-live-history').getByRole('button',{name:'마지막 변경 되돌리기'}).click();await settle();
  result.historyUndo={undone:(await snapshot()).undone,entries:await page.locator('#modal-live-history .live-history-entry').count(),before:entries};
  assert.deepEqual(result.historyUndo,{undone:2,entries:entries+1,before:entries});
  await page.locator('#modal-live-history').getByRole('button',{name:'변경 이력 닫기'}).click();

  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({passed:true,checks:'고정 모듈·인라인 없음·전역 이름, 화살표·이동·보류·되돌리기 두 번 누름 1회와 충돌 안내 없음, 이동 창 취소 시 대상 비움, 이력 창 되돌리기',...result}));
}catch(error){console.error(error);console.log(JSON.stringify({passed:false,error:String(error.message||error).slice(0,600)}));process.exitCode=1;}
finally{await browser.close();}})();
