/* 일정 순서 편집과 일정 시간 조정 미리보기(SulsulTravel.SpotRealignmentUI, v2.4.4)를 거점 상세의 실제 버튼으로 검사한다.
 * 가상 주소(travel.test)에서 앱 파일만 내려주고 다른 외부 요청은 막는다. 합성 여행만 쓰고 사용자 데이터를 쓰지 않는다.
 * - 미리보기 창에는 인라인 처리기가 없고(spotRealign.* 동작), 미리보기 대기값은 전역 대신 state.pending에 있다.
 * - '취소'를 누르면 창을 닫고 대기값을 비운다.
 * - 순서 편집의 위로 화살표와 '변경 적용'을 두 번 눌러도 한 번만 저장하고 충돌 안내를 띄우지 않는다.
 *   v2.4.3은 두 번째 저장이 같은 revision으로 나가 거절되며, 첫 저장이 성공했는데도 '편집을 시작한 뒤 여행이 변경됐습니다'를 띄웠다.
 *   '변경 적용'은 닫힌 창에 '저장하지 못했습니다'도 남겼다. */
const {chromium}=require('./helpers/playwright.cjs');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const types={'.html':'text/html','.js':'application/javascript','.mjs':'application/javascript','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.png':'image/png','.svg':'image/svg+xml'};
const CONFLICT=/편집을 시작한 뒤 여행이 변경됐습니다/;
(async()=>{const browser=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{})});const result={};
try{
  const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block',timezoneId:'Asia/Seoul'}),page=await context.newPage(),errors=[];
  await context.route('**/*',route=>{const u=new URL(route.request().url());if(u.hostname!=='travel.test')return route.abort();
    const file=path.resolve(root,'.'+u.pathname.replace(/\/$/,'/index.html'));if(!file.startsWith(root+path.sep))return route.fulfill({status:403,body:''});
    fs.readFile(file,(e,b)=>e?route.fulfill({status:404,body:''}):route.fulfill({status:200,contentType:types[path.extname(file)]||'application/octet-stream',body:b}));});
  page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&!/Failed to load resource/.test(m.text()))errors.push(m.text());});
  page.on('dialog',d=>d.accept());
  await page.goto('https://travel.test/',{waitUntil:'networkidle'});await page.waitForFunction(()=>window.SulsulShell?.started);
  await page.addStyleTag({content:'*,*::before,*::after{transition:none!important;animation:none!important}'});
  await page.evaluate(async()=>{window.__toasts=[];const original=window.showToast;window.showToast=(message,...rest)=>{window.__toasts.push(String(message));return original(message,...rest);};
    const spot=(id,time)=>({id,time,title:'가상 '+id,cat:'sight'});
    const trip={id:'realign-ui',title:'가상 순서 여행',startDate:'2031-07-01',endDate:'2031-07-01',countries:['일본'],cities:['가상시'],currency:'KRW',revision:0,
      days:[{id:'r-d1',dayNum:1,date:'2031-07-01',city:'가상시',spots:[spot('a','09:00'),spot('b','09:05'),spot('c','09:10')]}],journals:{},activityRecords:{},momentEntries:[],expenses:[],checklist:[]};
    State.trips=await TripRepository.saveAll([trip]);State.activeTripId=trip.id;
    openTripWorkspace(trip.id);switchTab('plan');SulsulTravel.PlanBlocks.openBlock(0);});
  await page.waitForTimeout(300);
  const detail=sel=>page.locator(`#plan-block-detail-container ${sel}`);
  const stored=()=>page.evaluate(()=>({ids:getActiveTrip().days[0].spots.map(s=>s.id).join(''),times:getActiveTrip().days[0].spots.map(s=>s.time).join(' '),revision:getActiveTrip().revision,toasts:window.__toasts}));
  const settle=()=>page.waitForFunction(()=>!SulsulTravel.SpotRealignmentUI.state.saving).then(()=>page.evaluate(()=>TripRepository.idle())).then(()=>page.waitForTimeout(300));

  // 1) 순서 편집: 셋째를 위로 두 번 눌러도 한 칸만 옮긴다. 순서 도구는 '순서·위치 편집'을 켜야 보인다(v3.0.1).
  await detail('[data-live-action="order-mode"]').click();
  await detail('.spot-reorder-toolbar [data-on-click="spotCard.toggleReorder"]').click();
  await page.evaluate(()=>{window.__toasts=[];});
  await detail('.companion-spot:has(h4:text-is("가상 c")) .companion-spot-reorder-ctrls [data-dir="-1"]').first().dblclick();await settle();
  result.move=await stored();
  assert.deepEqual({ids:result.move.ids,revision:result.move.revision,conflict:result.move.toasts.some(t=>CONFLICT.test(t))},{ids:'acb',revision:1,conflict:false});
  await detail('.spot-reorder-toolbar [data-on-click="spotCard.toggleReorder"]').click();

  // 2) 미리보기 모양과 취소
  await detail('.spot-reorder-toolbar [data-minutes="30"]').click();
  await page.waitForFunction(()=>!document.getElementById('modal-spot-realignment')?.classList.contains('sheet-closed'));
  result.shape=await page.evaluate(()=>({frozen:Object.isFrozen(SulsulTravel.SpotRealignmentUI),inline:document.querySelectorAll('#modal-spot-realignment [onclick]').length,
    actions:document.querySelectorAll('#modal-spot-realignment [data-on-click^="spotRealign."]').length,pending:!!SulsulTravel.SpotRealignmentUI.state.pending,
    oldGlobals:['__spotRealignmentPending','cancelSpotRealignment','applySpotRealignment'].filter(n=>n in window),
    globals:['moveCompanionSpotOrder','realignSpotSchedule','toggleSpotReorderMode'].every(n=>typeof window[n]==='function')}));
  assert.deepEqual(result.shape,{frozen:true,inline:0,actions:4,pending:true,oldGlobals:[],globals:true});
  await page.waitForTimeout(400);
  await page.locator('#modal-spot-realignment').getByRole('button',{name:'취소'}).click();
  assert.deepEqual(await page.evaluate(()=>({closed:document.getElementById('modal-spot-realignment').classList.contains('sheet-closed'),pending:SulsulTravel.SpotRealignmentUI.state.pending})),{closed:true,pending:null});

  // 3) '변경 적용'을 두 번 눌러도 한 번만 저장한다.
  await detail('.spot-reorder-toolbar [data-minutes="30"]').click();
  await page.waitForFunction(()=>!document.getElementById('modal-spot-realignment')?.classList.contains('sheet-closed'));
  await page.evaluate(()=>{window.__toasts=[];});
  await page.locator('#spot-realignment-apply').dblclick();await settle();
  result.apply=await stored();
  result.apply.guidance=await page.evaluate(()=>document.getElementById('spot-realignment-guidance').textContent);
  result.apply.closed=await page.evaluate(()=>document.getElementById('modal-spot-realignment').classList.contains('sheet-closed'));
  assert.deepEqual({times:result.apply.times,revision:result.apply.revision,conflict:result.apply.toasts.some(t=>CONFLICT.test(t)),failed:/저장하지 못했습니다/.test(result.apply.guidance),closed:result.apply.closed},
    {times:'09:00 09:30 10:00',revision:2,conflict:false,failed:false,closed:true});

  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({passed:true,checks:'위로 화살표 두 번 누름 1회, 미리보기 모양·취소, 변경 적용 두 번 누름 1회와 충돌 안내 없음',...result}));
}catch(error){console.error(error);console.log(JSON.stringify({passed:false,error:String(error.message||error).slice(0,600)}));process.exitCode=1;}
finally{await browser.close();}})();
