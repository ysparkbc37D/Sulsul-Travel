/* 삭제 확인 창과 여행 삭제·복제(SulsulTravel.TripActions, v2.3.8)를 실제 버튼으로 검사한다. 사용자 데이터와 외부 호출을 쓰지 않는다.
 * - 모듈은 고정되어 있고, 셸 입구(showConfirmDelete·requestDeleteTrip·duplicateTrip·requestDeleteSpot·requestDeleteExpense)가 모듈을 부른다.
 * - 복제한 여행은 원본의 일정·지출 ID를 그대로 쓴다. 그래서 사본에서 '마지막 일정 변경 되돌리기'가 사본의 일정만 되돌린다.
 *   v2.3.7은 ID를 모두 새로 만들어 사본의 되돌리기가 늘 "변경할 일정이 이동되거나 없어졌습니다"로 실패했다(실록 143호).
 * - ID가 없는 예전 항목만 새 ID를 받는다.
 * - 확인 창의 '취소'는 아무것도 지우지 않고, '삭제 실행'은 지운 뒤 창을 닫는다. 허브 카드의 삭제 버튼도 같은 창을 연다. */
const {chromium}=require('./helpers/playwright.cjs');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const server=http.createServer((req,res)=>{const file=path.resolve(root,'.'+new URL(req.url,'http://localhost').pathname.replace(/\/$/,'/index.html'));if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}fs.readFile(file,(err,data)=>{if(err){res.writeHead(404).end();return;}res.setHeader('Content-Type',({'.html':'text/html','.js':'application/javascript','.mjs':'application/javascript','.css':'text/css','.json':'application/json'})[path.extname(file)]||'application/octet-stream');res.end(data);});});
const fixture=()=>({id:'actions-src',title:'가상 복제 원본',startDate:'2030-05-01',endDate:'2030-05-01',countries:['대한민국'],cities:['서울'],currency:'KRW',revision:0,
  days:[{id:'act-day',date:'2030-05-01',dayNum:1,city:'서울',title:'첫날',spots:[{id:'act-s1',title:'가상 장소 하나',time:'10:00'},{id:'act-s2',title:'가상 장소 둘',time:'12:00'}]}],
  expenses:[{id:'act-exp',title:'가상 점심',curr:'KRW',amount:12000,krw:12000,type:'expense',category:'meal',date:'2030-05-01'}],journals:{},checklist:[]});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin=`http://127.0.0.1:${server.address().port}`;const browser=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{})});const result={};
try{
  const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'}),page=await context.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&!/Failed to load resource/.test(m.text()))errors.push(m.text());});
  page.on('dialog',d=>d.accept());
  await context.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
  await page.goto(origin+'/',{waitUntil:'networkidle'});await page.waitForFunction(()=>window.SulsulShell?.started);
  await page.addStyleTag({content:'*,*::before,*::after{transition:none!important;animation:none!important}'});
  const isOpen=id=>page.evaluate(id=>!document.getElementById(id).classList.contains('sheet-closed'),id);

  // 1) 모양과 셸 입구
  result.shape=await page.evaluate(()=>{const api=SulsulTravel.TripActions;return {frozen:Object.isFrozen(api),api:['confirmDelete','deleteTrip','cloneTrip','duplicateTrip','deleteSpot','deleteExpense'].every(k=>typeof api[k]==='function'),
    shell:[showConfirmDelete,requestDeleteTrip,duplicateTrip,requestDeleteSpot,requestDeleteExpense].every(f=>/SulsulTravel\.TripActions\./.test(String(f))),windowDuplicate:window.duplicateTrip===duplicateTrip};});
  assert.deepEqual(result.shape,{frozen:true,api:true,shell:true,windowDuplicate:true});

  // 2) 원본에서 일정 하나를 제거한 뒤 복제하면 사본도 같은 ID를 쓰고, 사본의 되돌리기는 사본만 되돌린다.
  result.duplicate=await page.evaluate(async t=>{
    State.trips=await TripRepository.saveAll([t]);State.activeTripId=t.id;
    const removed=await commitLiveSchedule({type:'remove',tripId:t.id,dayId:'act-day',itemId:'act-s2'},getActiveTrip().revision,'가상 제거');
    await duplicateTrip(t.id);const copy=State.trips.find(x=>x.id!==t.id);
    const ids=trip=>({spots:trip.days[0].spots.map(s=>s.id),expenses:trip.expenses.map(e=>e.id)});
    const sameIds=JSON.stringify(ids(copy))===JSON.stringify(ids(State.trips.find(x=>x.id===t.id)));
    State.activeTripId=copy.id;const undo=await SulsulTravel.LiveItineraryUI.undo();
    const copyAfter=State.trips.find(x=>x.id===copy.id),src=State.trips.find(x=>x.id===t.id);
    return {removed:!!removed,active:copy.id!==t.id&&!copy.isSample&&copy.title==='가상 복제 원본 (사본)',sameIds,undo,
      copyRestored:!copyAfter.days[0].spots.find(s=>s.id==='act-s2').removed,srcStillRemoved:!!src.days[0].spots.find(s=>s.id==='act-s2').removed,
      srcUndoable:!!SulsulTravel.LiveItineraryUI.latestChange(src),copyId:copy.id};
  },fixture());
  assert.deepEqual({...result.duplicate,copyId:undefined},{removed:true,active:true,sameIds:true,undo:true,copyRestored:true,srcStillRemoved:true,srcUndoable:true,copyId:undefined});
  await page.reload({waitUntil:'networkidle'});await page.waitForFunction(()=>window.SulsulShell?.started);
  result.persisted=await page.evaluate(copyId=>{const copy=State.trips.find(x=>x.id===copyId),src=State.trips.find(x=>x.id==='actions-src');
    return {copy:!copy.days[0].spots.find(s=>s.id==='act-s2').removed,src:!!src.days[0].spots.find(s=>s.id==='act-s2').removed};},result.duplicate.copyId);
  assert.deepEqual(result.persisted,{copy:true,src:true});

  // 3) ID가 없는 예전 항목만 새 ID를 받는다.
  result.legacy=await page.evaluate(()=>{const c=SulsulTravel.TripActions.cloneTrip({id:'old',title:'예전',days:[{id:'d',spots:[{title:'ID 없음'},{id:'keep',title:'있음'}]}],expenses:[{title:'ID 없는 지출'}]},'new-id');
    return {id:c.id,spot0:/^spot_[a-z0-9]+$/.test(c.days[0].spots[0].id),spot1:c.days[0].spots[1].id,exp:/^exp_[a-z0-9]+$/.test(c.expenses[0].id)};});
  assert.deepEqual(result.legacy,{id:'new-id',spot0:true,spot1:'keep',exp:true});

  // 4) 지출 삭제: '취소'는 그대로 두고 '삭제 실행'은 지운 뒤 창을 닫는다.
  await page.evaluate(()=>{State.activeTripId='actions-src';openTripWorkspace('actions-src');switchTab('expenses');});
  await page.evaluate(()=>requestDeleteExpense(0));assert.equal(await isOpen('modal-confirm-delete'),true);
  assert.match(await page.textContent('#confirm-delete-target'),/가상 점심/);
  await page.waitForTimeout(400);// 창 열기 직후 350ms 연타 방지
  await page.locator('#modal-confirm-delete button',{hasText:'취소'}).click();
  result.cancel=await page.evaluate(()=>({open:!document.getElementById('modal-confirm-delete').classList.contains('sheet-closed'),count:getActiveTrip().expenses.length}));
  assert.deepEqual(result.cancel,{open:false,count:1});
  await page.evaluate(()=>requestDeleteExpense(0));await page.waitForTimeout(400);await page.locator('#confirm-delete-btn').click();
  await page.waitForFunction(()=>document.getElementById('modal-confirm-delete').classList.contains('sheet-closed'));
  result.deleted=await page.evaluate(()=>getActiveTrip().expenses.length);assert.equal(result.deleted,0);

  // 5) 허브 카드의 더보기 → 삭제 버튼 → 같은 창 → 삭제 실행으로 사본 여행을 지운다.
  await page.evaluate(()=>switchView('hub'));
  await page.locator(`[data-on-click="hub.openMenu"][data-trip-id="${result.duplicate.copyId}"]`).first().click();
  const button=page.locator(`#modal-hub-trip-menu [data-on-click="hub.deleteTrip"][data-trip-id="${result.duplicate.copyId}"]`).first();
  await button.click();assert.equal(await isOpen('modal-confirm-delete'),true);assert.equal(await isOpen('modal-hub-trip-menu'),false,'여행 관리 창은 확인 창 뒤에 남지 않는다');
  assert.equal(await page.textContent('#confirm-delete-target'),'가상 복제 원본 (사본)');
  await page.locator('#confirm-delete-btn').click();
  await page.waitForFunction(id=>!State.trips.some(t=>t.id===id),result.duplicate.copyId);
  result.hubDelete=await page.evaluate(()=>({left:State.trips.map(t=>t.id),closed:document.getElementById('modal-confirm-delete').classList.contains('sheet-closed')}));
  assert.deepEqual(result.hubDelete,{left:['actions-src'],closed:true});

  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({passed:true,checks:'API 고정·셸 입구, 복제 사본 ID 유지·사본만 되돌리기·새로 고친 뒤 유지, ID 없는 항목만 새 ID, 지출 삭제 취소·실행, 허브 카드 삭제',...result}));
}catch(error){console.error(error);console.log(JSON.stringify({passed:false,error:String(error.message||error).slice(0,600)}));process.exitCode=1;}
finally{await browser.close();server.close();}})();
