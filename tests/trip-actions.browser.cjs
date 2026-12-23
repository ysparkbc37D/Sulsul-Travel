/* 삭제 확인 창과 여행 삭제, 지난 일정으로 새 여행 만들기(SulsulTravel.TripActions, v2.3.8)를 실제 버튼으로 검사한다. 사용자 데이터와 외부 호출을 쓰지 않는다.
 * - 모듈은 고정되어 있고, 셸 입구(showConfirmDelete·requestDeleteTrip·requestDeleteSpot·requestDeleteExpense)가 모듈을 부른다.
 * - 여행 관리 창의 '이 일정으로 새 여행'은 일정·거점·준비물만 가져온다. 지출·기록·완료 표시·지운 일정은 두고 오고, 날짜는 새 출발일에 맞춘다.
 *   출발일을 비우면 날짜 미정으로 둔다. 원본은 바뀌지 않고, 저장에 실패하면 창과 입력이 남는다(v2.8.3, 실록 188호).
 *   v2.8.2까지의 여행 복제(duplicateTrip)는 부르는 버튼이 없었고 지난 지출과 기록까지 복사해 지웠다.
 * - 확인 창의 '취소'는 아무것도 지우지 않고, '삭제 실행'은 지운 뒤 창을 닫는다. 허브 카드의 삭제 버튼도 같은 창을 연다. */
const {chromium}=require('./helpers/playwright.cjs');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const server=http.createServer((req,res)=>{const file=path.resolve(root,'.'+new URL(req.url,'http://localhost').pathname.replace(/\/$/,'/index.html'));if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}fs.readFile(file,(err,data)=>{if(err){res.writeHead(404).end();return;}res.setHeader('Content-Type',({'.html':'text/html','.js':'application/javascript','.mjs':'application/javascript','.css':'text/css','.json':'application/json'})[path.extname(file)]||'application/octet-stream');res.end(data);});});
const fixture=()=>({id:'actions-src',title:'가상 원본 <b>여행</b>',startDate:'2030-05-01',endDate:'2030-05-01',countries:['대한민국'],cities:['서울'],currency:'KRW',revision:0,
  days:[{id:'act-day',date:'2030-05-01',dayNum:1,city:'서울',title:'첫날',spots:[{id:'act-s1',title:'가상 장소 하나',time:'10:00'},{id:'act-s2',title:'가상 장소 둘',time:'12:00'}]}],
  expenses:[{id:'act-exp',title:'가상 점심',curr:'KRW',amount:12000,krw:12000,type:'expense',category:'meal',date:'2030-05-01'}],journals:{0:{text:'가상 하루 회고',photos:[],date:'2030-05-01'}},activityRecords:{},
  momentEntries:[{id:'act-m',source:'manual',date:'2030-05-01',dayIndex:0,time:'10:00',text:'가상 순간',photos:[],photoThumbnails:[],mediaIds:[],coverIndex:0,visibility:'shared'}],checklist:[{id:'act-c',text:'여권',category:'서류',checked:true}]});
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
  result.shape=await page.evaluate(()=>{const api=SulsulTravel.TripActions;return {frozen:Object.isFrozen(api),api:['confirmDelete','deleteTrip','openReuse','reuseTrip','deleteSpot','deleteExpense'].every(k=>typeof api[k]==='function'),
    shell:[showConfirmDelete,requestDeleteTrip,requestDeleteSpot,requestDeleteExpense].every(f=>/SulsulTravel\.TripActions\./.test(String(f))),oldCopy:typeof window.duplicateTrip};});
  assert.deepEqual(result.shape,{frozen:true,api:true,shell:true,oldCopy:'undefined'});

  // 2) 이 일정으로 새 여행: 여행 관리 창에서 열어 이름과 출발일을 정한다.
  await page.evaluate(async t=>{State.trips=await TripRepository.saveAll([t]);State.activeTripId=t.id;
    await commitLiveSchedule({type:'remove',tripId:t.id,dayId:'act-day',itemId:'act-s2'},getActiveTrip().revision,'가상 제거');
    await commitTrip(t.id,trip=>{trip.days[0].spots[0].completed=true;trip.days[0].spots[0].visitedAt='2030-05-01T01:00:00Z';trip.status='completed';});},fixture());
  const source=()=>page.evaluate(()=>JSON.stringify(State.trips.find(t=>t.id==='actions-src'))),before=await source();
  const openReuse=async()=>{await page.evaluate(()=>switchView('hub'));await page.locator('[data-on-click="hub.openMenu"][data-trip-id="actions-src"]').first().click();
    await page.locator('#modal-hub-trip-menu [data-on-click="hub.reuseTrip"]').click();await page.waitForTimeout(400);};
  await openReuse();assert.equal(await isOpen('modal-trip-reuse'),true);assert.equal(await isOpen('modal-hub-trip-menu'),false);assert.equal(await page.locator('#modal-trip-reuse b').count(),0,'여행 이름은 글자로만 보인다');
  assert.equal(await page.inputValue('#trip-reuse-title'),'가상 원본 <b>여행</b> (새 계획)');assert.equal(await page.inputValue('#trip-reuse-start'),'','지난 날짜를 채워 두지 않는다');
  assert.match(await page.textContent('#modal-trip-reuse'),/1일 · 일정 1개/);
  await page.fill('#trip-reuse-title','가상 새 여행');await page.fill('#trip-reuse-start','2031-03-10');
  // 저장 실패: 창과 입력이 남고 여행은 늘지 않는다.
  await page.evaluate(()=>{window.__set=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k==='st_trips_v2')throw new DOMException('가상 용량 부족','QuotaExceededError');return window.__set.call(this,k,v);};});
  await page.click('#trip-reuse-submit');await page.waitForFunction(()=>!document.getElementById('trip-reuse-submit').disabled);
  result.reuseFailed={open:await isOpen('modal-trip-reuse'),title:await page.inputValue('#trip-reuse-title'),count:await page.evaluate(()=>State.trips.length)};assert.deepEqual(result.reuseFailed,{open:true,title:'가상 새 여행',count:1});
  await page.evaluate(()=>{Storage.prototype.setItem=window.__set;});
  // 두 번 눌러도 하나만 만든다.
  await page.evaluate(()=>{const b=document.getElementById('trip-reuse-submit');b.click();b.click();});await page.waitForFunction(()=>State.trips.length===2);await page.waitForFunction(()=>document.getElementById('modal-trip-reuse').classList.contains('sheet-closed'));
  result.reuse=await page.evaluate(()=>{const t=getActiveTrip();return {id:t.id,title:t.title,period:[t.startDate,t.endDate],days:t.days.map(d=>d.date),spots:t.days[0].spots.map(s=>[s.title,!!s.completed,s.visitedAt||'']),expenses:t.expenses.length,journals:Object.keys(t.journals||{}).length,moments:t.momentEntries.length,checked:t.checklist.map(c=>c.checked),view:State.currentView,tab:State.activeTab,stage:SulsulTravel.TripAdapter.resolveTripStage(t,new Date('2030-06-01T00:00:00Z')),undo:!!SulsulTravel.LiveItineraryUI.latestChange(t)};});
  const copyId=result.reuse.id;
  assert.deepEqual({...result.reuse,id:''},{id:'',title:'가상 새 여행',period:['2031-03-10','2031-03-10'],days:['2031-03-10'],spots:[['가상 장소 하나',false,'']],expenses:0,journals:0,moments:0,checked:[false],view:'workspace',tab:'plan',stage:'planned',undo:false});
  assert.equal(await source(),before,'원본은 바뀌지 않는다');
  await page.reload({waitUntil:'networkidle'});await page.waitForFunction(()=>window.SulsulShell?.started);assert.deepEqual(await page.evaluate(id=>State.trips.find(t=>t.id===id).days.map(d=>d.date),copyId),['2031-03-10']);

  // 3) 출발일을 비우면 날짜 미정(버킷리스트)이다. 좁은 화면에서도 창이 넘치지 않는다.
  await page.setViewportSize({width:320,height:640});await openReuse();
  const box=await page.evaluate(()=>{const s=document.querySelector('#modal-trip-reuse .sheet-box'),r=s.getBoundingClientRect();return {inside:r.left>=0&&r.right<=innerWidth&&r.bottom<=innerHeight&&s.scrollWidth<=s.clientWidth,small:[...s.querySelectorAll('button,input')].filter(e=>e.getBoundingClientRect().height<44).length};});assert.deepEqual(box,{inside:true,small:0});
  if(process.env.TRIP_REUSE_SHOT)await page.screenshot({path:process.env.TRIP_REUSE_SHOT});
  await page.click('#trip-reuse-submit');await page.waitForFunction(()=>State.trips.length===3);
  result.undated=await page.evaluate(()=>{const t=getActiveTrip();return {title:t.title,period:[t.startDate,t.endDate],days:t.days.map(d=>d.date),stage:SulsulTravel.TripAdapter.resolveTripStage(t)};});
  assert.deepEqual(result.undated,{title:'가상 원본 <b>여행</b> (새 계획)',period:['',''],days:['Day 1'],stage:'bucketlist'});
  await page.evaluate(async id=>{State.trips=await TripRepository.saveAll(State.trips.filter(t=>t.id!==id));SulsulTravel.HubView.render();},await page.evaluate(()=>State.activeTripId));await page.setViewportSize({width:390,height:844});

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
  await page.locator(`[data-on-click="hub.openMenu"][data-trip-id="${copyId}"]`).first().click();
  const button=page.locator(`#modal-hub-trip-menu [data-on-click="hub.deleteTrip"][data-trip-id="${copyId}"]`).first();
  await button.click();assert.equal(await isOpen('modal-confirm-delete'),true);assert.equal(await isOpen('modal-hub-trip-menu'),false,'여행 관리 창은 확인 창 뒤에 남지 않는다');
  assert.equal(await page.textContent('#confirm-delete-target'),'가상 새 여행');
  await page.locator('#confirm-delete-btn').click();
  await page.waitForFunction(id=>!State.trips.some(t=>t.id===id),copyId);
  result.hubDelete=await page.evaluate(()=>({left:State.trips.map(t=>t.id),closed:document.getElementById('modal-confirm-delete').classList.contains('sheet-closed')}));
  assert.deepEqual(result.hubDelete,{left:['actions-src'],closed:true});

  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({passed:true,checks:'API 고정·셸 입구, 지난 일정으로 새 여행(가져올 것·두고 올 것·저장 실패·두 번 누르기·날짜 미정), 지출 삭제 취소·실행, 허브 카드 삭제',...result}));
}catch(error){console.error(error);console.log(JSON.stringify({passed:false,error:String(error.message||error).slice(0,600)}));process.exitCode=1;}
finally{await browser.close();server.close();}})();
