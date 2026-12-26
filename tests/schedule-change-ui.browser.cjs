/* 현장 일정 변경 창(SulsulTravel.ScheduleChangeUI, v2.4.0)을 실제 버튼으로 검사한다. 가상 주소(travel.test)에서
 * 앱 파일만 내려주고 다른 외부 요청은 막는다. 사용자 데이터를 쓰지 않는다.
 * - 모듈은 고정되어 있고 일정 변경·긴 글 창에는 인라인 처리기가 없다(scheduleChange.* 동작). 예전 전역 이름은 그대로 불린다.
 * - '이 일정 취소'와 '변경안 적용'을 두 번 눌러도 한 번만 저장하고 성공 안내만 뜬다. v2.3.9는 두 번째가 낡은 revision으로
 *   거절되어 '여행이 변경됐습니다' 안내가 성공 안내를 덮었다.
 * - 지연 시간 칸에서 Enter를 누르면 변경안을 보여 준다. v2.3.9는 아무 반응이 없었다.
 * - 취소 사유를 적고 취소한 일정을 예정으로 복구하면 카드에 '취소 사유'가 남지 않는다. 되돌리기는 사유까지 되살린다.
 *   v2.3.9는 복구한 일정에 이전 취소 사유가 계속 보였다. */
const {chromium}=require('./helpers/playwright.cjs');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const types={'.html':'text/html','.js':'application/javascript','.mjs':'application/javascript','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.png':'image/png','.svg':'image/svg+xml'};
const fixture=()=>({id:'change-trip',title:'가상 일정 변경 여행',startDate:'2030-05-01',endDate:'2030-05-01',countries:['대한민국'],cities:['서울'],currency:'KRW',revision:0,
  days:[{id:'change-day',date:'2030-05-01',dayNum:1,city:'서울',title:'첫날',spots:[{id:'walk',title:'가상 산책',time:'09:00~09:30',cat:'tour'},{id:'lunch',title:'가상 점심',time:'12:00',cat:'food'},{id:'fixed',title:'가상 고정 예약',time:'14:00',fixed:true}]}],
  journals:{},activityRecords:{},momentEntries:[],expenses:[],checklist:[]});
(async()=>{const browser=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{})});const result={};
try{
  const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block',hasTouch:true}),page=await context.newPage(),errors=[];
  await context.route('**/*',route=>{const u=new URL(route.request().url());if(u.hostname!=='travel.test')return route.abort();
    const file=path.resolve(root,'.'+u.pathname.replace(/\/$/,'/index.html'));if(!file.startsWith(root+path.sep))return route.fulfill({status:403,body:''});
    fs.readFile(file,(e,b)=>e?route.fulfill({status:404,body:''}):route.fulfill({status:200,contentType:types[path.extname(file)]||'application/octet-stream',body:b}));});
  page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&!/Failed to load resource/.test(m.text()))errors.push(m.text());});
  page.on('dialog',d=>d.accept());
  // 안내를 모두 모은다. 마지막 안내만 보면 덮어쓴 안내를 놓친다.
  await page.addInitScript(()=>{window.__toasts=[];const timer=setInterval(()=>{if(typeof window.showToast==='function'&&!window.showToast.__wrapped){const original=window.showToast;window.showToast=function(message){window.__toasts.push(message);return original.apply(this,arguments);};window.showToast.__wrapped=true;clearInterval(timer);}},5);});
  await page.goto('https://travel.test/',{waitUntil:'networkidle'});await page.waitForFunction(()=>window.SulsulShell?.started);
  await page.addStyleTag({content:'*,*::before,*::after{transition:none!important;animation:none!important}'});
  const reset=()=>page.evaluate(async t=>{State.trips=await TripRepository.saveAll([t]);State.activeTripId=t.id;switchView('workspace');switchTab('today');window.__toasts=[];},fixture());
  const open=async index=>{await page.evaluate(i=>openScheduleChange(0,i),index);await page.waitForTimeout(400);};
  const spot=id=>page.evaluate(id=>getActiveTrip().days[0].spots.find(s=>s.id===id),id);

  // 1) 모양: 고정 모듈, 인라인 처리기 없음, 예전 전역 이름
  await reset();await open(0);
  await page.evaluate(()=>openReadableText('제목','본문'));await page.waitForTimeout(400);
  result.shape=await page.evaluate(()=>({frozen:Object.isFrozen(SulsulTravel.ScheduleChangeUI),
    inline:document.querySelectorAll('#modal-schedule-change [onclick],#modal-schedule-change [oninput],#modal-readable-text [onclick]').length,
    actions:document.querySelectorAll('#modal-schedule-change [data-on-click^="scheduleChange."],#modal-schedule-change [data-on-input^="scheduleChange."],#modal-readable-text [data-on-click^="scheduleChange."]').length,
    globals:['openScheduleChange','openReadableText','refreshScheduleViews'].every(n=>typeof window[n]==='function'),
    oldInternals:['editManagedSchedule','applyScheduleDelay','previewScheduleDelay','applyScheduleCancellation','deleteManagedSchedule','invalidateScheduleDelay'].filter(n=>n in window)}));
  assert.deepEqual(result.shape,{frozen:true,inline:0,actions:12,globals:true,oldInternals:[]});
  await page.locator('#modal-readable-text .sheet-sticky-actions button[data-on-click="scheduleChange.closeReadable"]').click();
  assert.equal(await page.evaluate(()=>document.getElementById('modal-readable-text').classList.contains('sheet-closed')),true);
  await page.waitForTimeout(400);await page.locator('#modal-schedule-change button[data-on-click="scheduleChange.close"]').click();
  assert.equal(await page.evaluate(()=>document.getElementById('modal-schedule-change').classList.contains('sheet-closed')),true);

  // 2) '이 일정 취소'를 두 번 눌러도 한 번 저장하고 성공 안내만 뜬다.
  await reset();await open(1);
  await page.locator('#schedule-change-reason').fill('가상 휴무');
  await page.locator('#schedule-cancel').dblclick();await page.waitForTimeout(800);
  result.doubleCancel=await page.evaluate(()=>({toasts:window.__toasts,revision:getActiveTrip().revision,cancelled:getActiveTrip().days[0].spots[1].cancelled}));
  assert.deepEqual(result.doubleCancel,{toasts:['일정을 취소로 보관했습니다. 언제든 복구할 수 있습니다.'],revision:1,cancelled:true});

  // 3) 예정으로 복구하면 취소 사유가 카드에 남지 않고, 되돌리기는 사유까지 되살린다.
  await page.evaluate(()=>window.__toasts=[]);await open(1);
  assert.equal(await page.textContent('#schedule-cancel'),'예정 일정으로 복구');
  await page.locator('#schedule-cancel').click();await page.waitForTimeout(600);
  const restored=await spot('lunch');
  result.restored={cancelled:restored.cancelled,reason:'cancelReason' in restored,at:'cancelledAt' in restored,
    card:await page.evaluate(()=>[...document.querySelectorAll('[data-spot-id="lunch"]')].some(card=>card.textContent.includes('취소 사유')))};
  assert.deepEqual(result.restored,{cancelled:false,reason:false,at:false,card:false});
  assert.equal(await page.evaluate(()=>commitLiveSchedule({type:'undo',tripId:'change-trip'},getActiveTrip().revision,'')),true);
  const undone=await spot('lunch');result.undo={cancelled:undone.cancelled,reason:undone.cancelReason};
  assert.deepEqual(result.undo,{cancelled:true,reason:'가상 휴무'});

  // 4) 지연 시간 칸에서 Enter를 누르면 변경안을 보여 준다.
  await reset();await open(0);
  await page.locator('#schedule-delay-minutes').fill('45');await page.locator('#schedule-delay-minutes').press('Enter');
  result.enter=await page.evaluate(()=>({changes:document.getElementById('schedule-delay-changes').textContent,apply:!document.getElementById('schedule-delay-apply').hidden}));
  assert.match(result.enter.changes,/09:00~09:30 → 09:45~10:15/);assert.equal(result.enter.apply,true);
  // 값을 고치면 변경안을 지운다(scheduleChange.invalidate).
  await page.locator('#schedule-delay-minutes').fill('30');
  assert.equal(await page.evaluate(()=>document.getElementById('schedule-delay-apply').hidden),true);

  // 5) '변경안 적용'을 두 번 눌러도 한 번 저장하고 성공 안내만 뜬다.
  await page.locator('#schedule-delay-preview').click();await page.evaluate(()=>window.__toasts=[]);
  await page.locator('#schedule-delay-apply').dblclick();await page.waitForTimeout(800);
  result.doubleDelay=await page.evaluate(()=>({toasts:window.__toasts,revision:getActiveTrip().revision,times:getActiveTrip().days[0].spots.map(s=>s.time)}));
  assert.deepEqual(result.doubleDelay,{toasts:['남은 일정에 지연을 적용했습니다. 보호 일정은 유지됩니다.'],revision:1,times:['09:30~10:00','12:30','14:00']});

  // 6) 저장 실패 뒤에는 버튼이 다시 눌린다.
  await reset();await open(1);
  await page.evaluate(()=>{window.__setItem=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k==='st_trips_v2')throw new DOMException('합성','QuotaExceededError');return window.__setItem.call(this,k,v);};});
  await page.locator('#schedule-cancel').click();await page.waitForTimeout(500);
  result.failed=await page.evaluate(()=>({disabled:document.getElementById('schedule-cancel').disabled,feedback:document.getElementById('schedule-change-feedback').textContent,cancelled:Boolean(getActiveTrip().days[0].spots[1].cancelled)}));
  await page.evaluate(()=>{Storage.prototype.setItem=window.__setItem;});
  assert.deepEqual({...result.failed,feedback:/저장하지 못했습니다/.test(result.failed.feedback)},{disabled:false,feedback:true,cancelled:false});
  await page.locator('#schedule-cancel').click();await page.waitForTimeout(500);
  assert.equal((await spot('lunch')).cancelled,true);

  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({passed:true,checks:'고정 모듈·인라인 없음·예전 전역, 두 번 누른 취소·지연 적용, 복구 시 취소 사유 정리와 되돌리기, Enter 변경안, 저장 실패 후 재시도',...result}));
}catch(error){console.error(error);console.log(JSON.stringify({passed:false,error:String(error.message||error).slice(0,600)}));process.exitCode=1;}
finally{await browser.close();}})();
