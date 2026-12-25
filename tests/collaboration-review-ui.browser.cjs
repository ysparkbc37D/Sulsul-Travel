/* 공동 계획 비교 창(SulsulTravel.CollaborationReview, v2.4.5)을 실제 버튼으로 검사한다. 가상 주소(travel.test)에서
 * 앱 파일만 내려주고 다른 외부 요청은 막는다. 실제 공동 서버를 쓰지 않고, 합성 여행만 쓴다.
 * - 모듈은 고정되어 있고 비교 창에는 인라인 처리기가 없다(collabReview.* 동작). 다른 곳이 부르는 네 전역 이름은 그대로다.
 * - '새 사본으로 가져오기'와 '내 여행 일정에 적용'을 두 번 눌러도 한 번만 저장한다.
 *   v2.4.4는 두 번째 저장을 보냈다가 저장 충돌로 거절당했다.
 * - 적용을 누른 뒤 저장이 끝나기 전에 창을 닫아도, 저장이 끝나면 '적용함'과 여행 ID를 알린다.
 *   v2.4.4는 닫는 순간 '적용 안 함'을 알려, 계획은 저장됐는데 공유 창이 '적용을 완료하지 않았습니다'를 띄우고 방에 연결하지 않았다.
 * - 저장 중에 닫았는데 저장이 실패하면 '적용 안 함'을 알리고 안내를 띄운다. 기존 여행은 그대로다. */
const {chromium}=require('./helpers/playwright.cjs');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const types={'.html':'text/html','.js':'application/javascript','.mjs':'application/javascript','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.png':'image/png','.svg':'image/svg+xml'};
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
  // 저장 횟수를 세고, 필요하면 저장을 늦추거나 실패시킨다.
  await page.evaluate(()=>{window.__toasts=[];const toast=window.showToast;window.showToast=(m,...r)=>{window.__toasts.push(String(m));return toast(m,...r);};
    window.__saves=0;window.__delay=0;window.__fail=false;const saveAll=TripRepository.saveAll.bind(TripRepository);
    TripRepository.saveAll=async(...args)=>{window.__saves++;if(window.__delay)await new Promise(r=>setTimeout(r,window.__delay));if(window.__fail)throw new Error('합성 저장 실패');return saveAll(...args);};});
  const seed=()=>page.evaluate(async()=>{
    window.__delay=0;window.__fail=false;
    const trip={id:'local-shared',title:'우리의 여행',startDate:'2030-10-07',endDate:'2030-10-07',timeZone:'Asia/Seoul',cities:['가상시'],countries:['칠레'],revision:0,currency:'KRW',budget:1000,checklist:[],planBlockMeta:{},
      days:[{id:'day-stable',dayNum:1,date:'2030-10-07',city:'가상시',spots:[{id:'spot-1',title:'항구 산책',time:'09:00',cat:'sight'}]}],journals:{0:{text:'보존할 개인 회고',photos:[]}},activityRecords:{},momentEntries:[],expenses:[]};
    State.trips=await TripRepository.saveAll([trip]);State.activeTripId=trip.id;switchView('workspace');switchTab('today');
    window.__saves=0;window.__delay=0;window.__fail=false;window.__toasts=[];});
  const start=(source='refresh')=>page.evaluate(source=>{
    const local=getActiveTrip(),body=SulsulTravel.Collaboration.sanitizePlan(local);body.title='서버에서 다듬은 여행';body.days[0].spots[0].time='10:30';
    window.reviewResult=null;
    SulsulTravel.CollaborationReview.review({remote:{id:'11111111-1111-4111-8111-111111111111',body,revision:2,role:'editor'},localTrip:local,link:{documentId:'11111111-1111-4111-8111-111111111111',revision:2,role:'editor'},source}).then(r=>{window.reviewResult=r;});
  },source).then(()=>page.waitForTimeout(400));
  const modal=page.locator('#modal-collaboration-review');
  const isClosed=()=>page.evaluate(()=>document.getElementById('modal-collaboration-review').classList.contains('sheet-closed'));

  // 1) 모양과 그냥 닫기
  await seed();await start();
  result.shape=await page.evaluate(()=>({frozen:Object.isFrozen(SulsulTravel.CollaborationReview),inline:document.querySelectorAll('#modal-collaboration-review [onclick]').length,
    actions:[...document.querySelectorAll('#modal-collaboration-review [data-on-click]')].map(e=>e.dataset.onClick).sort(),
    globals:['guardSharedTravelWrite','mountTravelCollaboration','requireSharedPlanEdit','cancelRemoteTravelReview'].every(n=>typeof window[n]==='function'),
    oldGlobals:['reviewRemoteTravelPlan','applyRemoteTravelPlan'].filter(n=>n in window)}));
  assert.deepEqual(result.shape,{frozen:true,inline:0,actions:['collabReview.apply','collabReview.close','collabReview.close','collabReview.copy'],globals:true,oldGlobals:[]});
  await modal.getByRole('button',{name:'닫기',exact:true}).click();
  await page.waitForFunction(()=>window.reviewResult);
  assert.deepEqual(await page.evaluate(()=>({result:window.reviewResult,review:State.collaborationReview,saves:window.__saves})),{result:{applied:false},review:null,saves:0});
  assert.equal(await isClosed(),true);

  // 2) '새 사본으로 가져오기' 두 번 누름: 한 번만 저장하고 사본은 하나다.
  await seed();await start();
  await page.evaluate(()=>{window.__delay=300;});
  await modal.getByRole('button',{name:'새 사본으로 가져오기'}).dblclick();
  assert.equal(await page.evaluate(()=>document.getElementById('collaboration-review-copy').disabled&&document.getElementById('collaboration-review-apply').disabled),true,'적용하는 동안 두 버튼을 막는다');
  await page.waitForFunction(()=>window.reviewResult);await page.waitForTimeout(400);
  result.copy=await page.evaluate(()=>({saves:window.__saves,titles:State.trips.map(t=>t.title),linked:!!State.trips.find(t=>t.id===window.reviewResult.tripId&&t.id!=='local-shared'),applied:window.reviewResult.applied,
    feedback:document.getElementById('collaboration-review-feedback').textContent}));
  assert.deepEqual({...result.copy,feedback:/저장하지 못했습니다/.test(result.copy.feedback)},{saves:1,titles:['우리의 여행','서버에서 다듬은 여행'],linked:true,applied:true,feedback:false});

  // 3) '내 여행 일정에 적용' 두 번 누름: 한 번만 저장한다. 개인 기록은 그대로다.
  await seed();await start();
  await page.evaluate(()=>{window.__delay=300;});
  await page.locator('#collaboration-review-apply').dblclick();
  await page.waitForFunction(()=>window.reviewResult);await page.waitForTimeout(400);
  result.apply=await page.evaluate(()=>({saves:window.__saves,title:getActiveTrip().title,time:getActiveTrip().days[0].spots[0].time,revision:getActiveTrip().revision,journal:getActiveTrip().journals[0].text,result:window.reviewResult,
    feedback:document.getElementById('collaboration-review-feedback').textContent}));
  assert.deepEqual({...result.apply,feedback:/저장하지 못했습니다/.test(result.apply.feedback)},{saves:1,title:'서버에서 다듬은 여행',time:'10:30',revision:1,journal:'보존할 개인 회고',result:{applied:true,tripId:'local-shared'},feedback:false});

  // 4) 적용을 누르고 저장이 끝나기 전에 닫아도, 저장이 끝나면 '적용함'을 알린다.
  await seed();await start();
  await page.evaluate(()=>{window.__delay=2500;});
  await page.locator('#collaboration-review-apply').click();await page.waitForTimeout(450);
  await modal.getByRole('button',{name:'닫기',exact:true}).click();
  assert.equal(await isClosed(),true,'저장 중에도 창은 닫힌다');
  assert.equal(await page.evaluate(()=>window.reviewResult),null,'저장이 끝나기 전에는 결과를 알리지 않는다');
  await page.waitForFunction(()=>window.reviewResult);await page.waitForTimeout(300);
  result.closedDuringSave=await page.evaluate(()=>({result:window.reviewResult,title:getActiveTrip().title,review:State.collaborationReview,toast:window.__toasts.includes('검토한 공동 계획을 저장했습니다. 개인 기록은 유지했습니다.'),closed:document.getElementById('modal-collaboration-review').classList.contains('sheet-closed')}));
  assert.deepEqual(result.closedDuringSave,{result:{applied:true,tripId:'local-shared'},title:'서버에서 다듬은 여행',review:null,toast:true,closed:true});

  // 5) 저장 중에 닫았는데 저장이 실패하면 '적용 안 함'과 안내. 기존 여행은 그대로다.
  await seed();await start();
  await page.evaluate(()=>{window.__delay=2500;window.__fail=true;});
  await page.locator('#collaboration-review-apply').click();await page.waitForTimeout(450);
  await modal.getByRole('button',{name:'닫기',exact:true}).click();
  await page.waitForFunction(()=>window.reviewResult);await page.waitForTimeout(300);
  result.failedAfterClose=await page.evaluate(()=>({result:window.reviewResult,title:getActiveTrip().title,review:State.collaborationReview,toast:window.__toasts.some(t=>/^공동 계획을 저장하지 못했습니다/.test(t))}));
  assert.deepEqual(result.failedAfterClose,{result:{applied:false},title:'우리의 여행',review:null,toast:true});

  // 6) 저장이 실패하고 창이 열려 있으면 안내를 남기고 버튼을 다시 풀어 준다. 다시 누르면 저장된다.
  await seed();await start();
  await page.evaluate(()=>{window.__fail=true;});
  await page.locator('#collaboration-review-apply').click();await page.waitForTimeout(300);
  result.retry=await page.evaluate(()=>({feedback:document.getElementById('collaboration-review-feedback').textContent,enabled:!document.getElementById('collaboration-review-apply').disabled,result:window.reviewResult}));
  assert.deepEqual({...result.retry,feedback:/^저장하지 못했습니다/.test(result.retry.feedback)},{feedback:true,enabled:true,result:null});
  await page.evaluate(()=>{window.__fail=false;});
  await page.locator('#collaboration-review-apply').click();
  await page.waitForFunction(()=>window.reviewResult);
  assert.deepEqual(await page.evaluate(()=>window.reviewResult),{applied:true,tripId:'local-shared'});

  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({passed:true,checks:'고정 모듈·인라인 없음·전역 이름, 닫기, 사본·적용 두 번 누름 1회 저장, 저장 중 닫기 후 적용함 알림, 저장 중 닫기 후 실패 알림, 실패 뒤 다시 적용',...result}));
}catch(error){console.error(error);console.log(JSON.stringify({passed:false,error:String(error.message||error).slice(0,600)}));process.exitCode=1;}
finally{await browser.close();}})();
