/* 삭제 되돌리기 회귀(v2.7.8). 합성 자료만 쓰고 실제 확인 창·버튼으로 지우고 되돌린다.
 * 1) 지출(사진 포함)·환전·준비물·하루 회고 사진·일정 기록·순간 기록·방문 기록·에세이: 지웠다가 되돌리면 저장본이 지우기 전과 글자까지 같다.
 * 2) 여행: 되돌릴 수 있는 동안 사진 보관본을 지우지 않는다. 되돌리면 새로 고친 뒤에도 자리와 사진이 같다. 확정하면 보관본을 지운다.
 * 3) 확정 전에 앱이 닫힌 여행: 바로 다음 실행은 건드리지 않고(다른 창에서 되돌리는 중일 수 있다), 시간이 지난 뒤의 실행이 정리한다.
 * 4) 새로 지우면 앞의 삭제는 확정된다. 10초가 지나면 사라진다. 되돌리기 저장이 실패하면 버튼이 남아 다시 누를 수 있다.
 * 5) 320px에서도 넘치지 않고, 하단 메뉴와 겹치지 않으며, 버튼이 44px 이상이다. */
const {chromium}=require('./helpers/playwright.cjs');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const root=path.resolve(process.env.SULSUL_TEST_ROOT||path.join(__dirname,'..'));
const types={'.html':'text/html; charset=utf-8','.js':'application/javascript','.mjs':'application/javascript','.css':'text/css','.png':'image/png','.json':'application/json','.woff2':'font/woff2','.ico':'image/x-icon','.webmanifest':'application/manifest+json','.svg':'image/svg+xml'};
const server=http.createServer((req,res)=>{
  const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname),file=path.resolve(root,'.'+(pathname==='/'?'/index.html':pathname));
  if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}
  fs.readFile(file,(error,content)=>{if(error){res.writeHead(404).end();return;}res.setHeader('Cache-Control','no-store');res.setHeader('Content-Type',types[path.extname(file)]||'application/octet-stream');res.end(content);});
});
const results=[];
async function check(name,run){try{results.push({name,passed:true,details:await run()});}catch(error){results.push({name,passed:false,error:String(error.stack||error).slice(0,900)});}}

(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin=`http://127.0.0.1:${server.address().port}`,browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH}),errors=[];
  const start=async page=>{await page.goto(origin+'/',{waitUntil:'networkidle'});await page.waitForFunction(()=>window.SulsulShell?.started);};
  async function open(clock=false){
    const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block',timezoneId:'Asia/Seoul'}),page=await context.newPage();
    page.setDefaultTimeout(8000);page.on('pageerror',error=>errors.push(error.message));page.on('dialog',dialog=>dialog.accept());
    await context.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
    if(clock)await page.clock.install({time:new Date('2030-08-01T03:00:00Z')});
    await start(page);
    await page.evaluate(async()=>{
      const photo=async(name,color)=>{const canvas=document.createElement('canvas');canvas.width=160;canvas.height=120;const g=canvas.getContext('2d');g.fillStyle=color;g.fillRect(0,0,160,120);
        return SulsulTravel.mediaRepository.prepare(new File([await new Promise(r=>canvas.toBlob(r))],name,{type:'image/png'}),{tripId:'undo-a'});};
      const shots=[];for(const color of ['#a33','#3a3','#33a','#aa3'])shots.push(await photo(color.slice(1)+'.png',color));
      const pick=(...list)=>({photos:list.map(i=>shots[i].source),photoThumbnails:list.map(i=>shots[i].thumbnailSource||shots[i].thumbnail),mediaIds:list.map(i=>shots[i].id)});
      const trip=(id,title,extra={})=>({id,title,startDate:id==='undo-b'?'2030-07-01':'2030-08-01',durationDays:2,timeZone:'Asia/Seoul',countries:['일본'],cities:['가상시'],revision:0,currency:'JPY',activeCurrencies:['KRW','JPY'],budget:1000000,
        days:[1,2].map(d=>({id:id+'-d'+d,dayNum:d,date:(id==='undo-b'?'2030-07-0':'2030-08-0')+d,city:'가상시',title:'하루 '+d,spots:[{id:id+'-s'+d,title:'가상 장소 '+d,time:'10:00'}]})),
        journals:{},activityRecords:{},momentEntries:[],checklist:[],exchanges:[],expenses:[],...extra});
      const a=trip('undo-a','가상 되돌리기',{
        expenses:[1,2,3].map(n=>({id:'e'+n,title:'가상 지출 '+n,amount:n*100,curr:'JPY',krw:n*900,date:'2030-08-01',cat:'food',payMethod:'card',type:'expense',photos:n===2?[shots[3].source]:[]})),
        exchanges:[1,2].map(n=>({id:'x'+n,fromCurr:'KRW',toCurr:'JPY',fromAmount:n*9000,toAmount:n*1000,rate:9,date:'2030-08-01'})),
        checklist:['여권','가상 충전기','우산'].map(text=>({text,cat:'기타',checked:false})),
        journals:{0:{id:'j1',dayId:'undo-a-d1',date:'2030-08-01',journalIdentityVersion:1,text:'가상 회고',...pick(0,1,2),coverIndex:1}},
        activityRecords:{r1:{id:'r1',text:'가상 일정 기록',...pick(1),title:'가상 장소 1',date:'2030-08-01'}},
        momentEntries:[1,2,3].map(n=>({id:'m'+n,date:'2030-08-01',time:'1'+n+':00',text:'가상 순간 '+n,...pick(n-1)}))});
      a.days[0].spots[0].recordId='r1';
      State.trips=await TripRepository.saveAll([a,trip('undo-b','가상 다른 여행')]);
      await SulsulTravel.PlaceStore.mutate(draft=>{let next=draft;for(const n of [1,2,3])next=SulsulTravel.TravelPlaces.createVisit(next,{regionId:'kr-11',date:'2026-12-0'+n,oneLine:'가상 방문 '+n}).state;return next;});
      await SulsulTravel.EssayStore.mutate(draft=>{let next=draft;for(const n of [1,2,3])next=SulsulTravel.TravelEssays.createEssay(next,{title:'가상 글 '+n,body:'본문 '+n}).state;return next;});
    });
    await start(page);await page.evaluate(()=>openTripWorkspace('undo-a'));
    return {context,page};
  }
  // 화면의 위임(data-on-click)을 그대로 지나게 임시 버튼을 눌러 지운다.
  const act=(page,name,data={})=>page.evaluate(({name,data})=>{const button=document.createElement('button');button.dataset.onClick=name;Object.assign(button.dataset,data);document.body.append(button);button.click();button.remove();},{name,data});
  const confirmDelete=async page=>{await page.waitForFunction(()=>!document.getElementById('modal-confirm-delete').classList.contains('sheet-closed'));await page.locator('#confirm-delete-btn').click();await page.waitForFunction(()=>document.getElementById('modal-confirm-delete').classList.contains('sheet-closed'));};
  // 저장본(다시 읽은 자료)에서 revision과 수정 시각만 뺀다.
  const stored=(page,pick)=>page.evaluate(async pick=>{await TripRepository.idle();const trip=JSON.parse(await TripRepository.readRaw()).find(t=>t.id==='undo-a');
    const places=SulsulTravel.PlaceStore.getState(),essays=SulsulTravel.EssayStore.getState();
    const value={expenses:trip.expenses,exchanges:trip.exchanges,checklist:trip.checklist,journals:trip.journals,activity:{records:trip.activityRecords,link:trip.days[0].spots[0].recordId||''},moments:trip.momentEntries,visits:places.visits,essays:essays.essays}[pick];return JSON.stringify(value);},pick);
  const live=(page,pick)=>page.evaluate(pick=>JSON.stringify(State.trips.find(t=>t.id==='undo-a')?.[pick]||null),pick);
  const barOpen=page=>page.locator('#undo-bar').isVisible();
  const undo=async page=>{await page.locator('#undo-bar-action').click();await page.waitForFunction(()=>document.getElementById('undo-bar').hidden);};
  const media=page=>page.evaluate(async()=>{const ids=['undo-a'];const db=await SulsulTravel.mediaRepository.open();try{return await new Promise((resolve,reject)=>{const request=db.transaction('photos').objectStore('photos').getAll();request.onsuccess=()=>resolve(request.result.filter(row=>ids.includes(row.tripId)).length);request.onerror=()=>reject(request.error);});}finally{db.close();}});

  try{
    const {page}=await open();
    const roundTrip=async(pick,remove,{message,confirm=true,field}={})=>{
      const before=await stored(page,pick),liveBefore=field&&await live(page,field);
      await remove();if(confirm)await confirmDelete(page);
      await page.waitForSelector('#undo-bar:not([hidden])');assert.match(await page.textContent('#undo-bar-text'),message);
      const deleted=await stored(page,pick);assert.notEqual(deleted,before,'먼저 저장본에서 지워진다');
      await undo(page);assert.equal(await stored(page,pick),before,'저장본이 지우기 전과 같다');
      if(field)assert.equal(await live(page,field),liveBefore,'화면 자료(사진 포함)도 같다');
      return {before:before.length,deleted:deleted.length};
    };
    await check('지출(사진 포함)을 지웠다가 원래 자리로 되돌린다',async()=>{await page.evaluate(()=>switchTab('expenses'));
      const out=await roundTrip('expenses',()=>page.locator('[data-on-click="expenses.remove"][data-index="1"]').click(),{message:/가상 지출 2/,field:'expenses'});
      assert.equal(await page.textContent('#exp-count-badge'),'3');return out;});
    await check('환전',()=>roundTrip('exchanges',()=>page.evaluate(()=>SulsulTravel.ExpensesTab.removeExchange(0)),{message:/환전/,field:'exchanges'}));
    await check('준비물',()=>roundTrip('checklist',()=>act(page,'checklist.remove',{index:'1'}),{message:/가상 충전기/,field:'checklist'}));
    await check('하루 회고 사진(표지 사진·사진 번호 포함)',async()=>{await page.evaluate(()=>switchTab('journal'));return [await roundTrip('journals',()=>act(page,'journal.removePhoto',{day:'0',photo:'1'}),{message:/사진/,field:'journals'}),await roundTrip('journals',()=>act(page,'journal.removePhoto',{day:'0',photo:'0'}),{message:/사진/,field:'journals'}),await roundTrip('journals',()=>act(page,'journal.removePhoto',{day:'0',photo:'2'}),{message:/사진/,field:'journals'})];});
    await check('일정 기록(일정과의 연결 포함)',async()=>{await page.evaluate(()=>SulsulTravel.ActivityJournal.open(0,0));await page.waitForFunction(()=>State.activityRecordEditor&&!State.activityRecordEditor.loading);
      return roundTrip('activity',()=>page.locator('#activity-record-delete').first().click(),{message:/일정 기록/,confirm:false,field:'activityRecords'});});
    await check('순간 기록',async()=>{await page.evaluate(()=>SulsulTravel.MomentJournal.open(0,'m2'));await page.waitForFunction(()=>State.momentRecordEditor&&!State.momentRecordEditor.loading);
      return roundTrip('moments',()=>page.locator('#moment-record-delete').click(),{message:/순간 기록/,confirm:false,field:'momentEntries'});});
    await check('방문 기록과 에세이',async()=>{
      const id=(pick,n)=>page.evaluate(({pick,n})=>pick==='visits'?SulsulTravel.PlaceStore.getState().visits[n].id:SulsulTravel.EssayStore.getState().essays[n].id,{pick,n});
      const visitId=await id('visits',1),essayId=await id('essays',1);
      return [await roundTrip('visits',()=>act(page,'visitMap.deleteVisit',{visitId}),{message:/방문 기록/,confirm:false}),await roundTrip('essays',()=>act(page,'essay.delete',{essayId}),{message:/에세이/,confirm:false})];});

    await check('되돌리기 저장이 실패하면 알리고, 버튼으로 다시 되돌린다',async()=>{
      const before=await stored(page,'expenses');await page.evaluate(()=>requestDeleteExpense(0));await confirmDelete(page);
      await page.evaluate(()=>{window.__commit=TripRepository.commit;TripRepository.commit=()=>Promise.reject(Object.assign(new Error('full'),{name:'QuotaExceededError'}));});
      await page.locator('#undo-bar-action').click();await page.waitForFunction(()=>!document.getElementById('undo-bar-action').disabled);
      assert.equal(await barOpen(page),true);assert.match(await page.textContent('#sulsul-global-toast-text'),/저장하지 못했습니다/);
      await page.evaluate(()=>{TripRepository.commit=window.__commit;});await undo(page);assert.equal(await stored(page,'expenses'),before);});

    await check('여행: 되돌릴 수 있는 동안 사진 보관본을 지우지 않고, 되돌리면 새로 고쳐도 같다',async()=>{
      const before=await page.evaluate(()=>JSON.stringify(State.trips.map(t=>({...t,revision:0,updatedAt:''})))),kept=await media(page);assert.ok(kept>=4);
      await page.evaluate(()=>{switchView('hub');requestDeleteTrip('undo-a');});await confirmDelete(page);
      assert.match(await page.textContent('#undo-bar-text'),/가상 되돌리기/);assert.deepEqual(await page.evaluate(()=>State.trips.map(t=>t.id)),['undo-b']);assert.equal(await media(page),kept);
      await undo(page);assert.equal(await page.evaluate(()=>State.activeTripId),'undo-a','보던 여행도 되돌린다');
      await start(page);
      assert.equal(await page.evaluate(()=>JSON.stringify(State.trips.map(t=>({...t,revision:0,updatedAt:''})))),before);
      assert.equal(await page.evaluate(()=>SulsulTravel.recordMediaStore.missingReferences().length),0);
      assert.equal(await page.evaluate(()=>localStorage.getItem('st_deleted_trip_cleanup_v1')),null);});

    await check('확정 전에 닫힌 여행은 바로 다음 실행이 건드리지 않고, 시간이 지난 실행이 정리한다',async()=>{const kept=await media(page);
      await page.evaluate(()=>{switchView('hub');requestDeleteTrip('undo-a');});await confirmDelete(page);
      await start(page);await page.waitForTimeout(300);assert.ok(kept>=4);assert.equal(await media(page),kept);
      await page.evaluate(()=>localStorage.setItem('st_deleted_trip_cleanup_v1',JSON.stringify({'undo-a':Date.now()-7*60*1000})));
      await start(page);await page.waitForFunction(()=>localStorage.getItem('st_deleted_trip_cleanup_v1')===null);assert.equal(await media(page),0);});

    const second=await open();
    await check('새로 지우면 앞의 삭제는 확정되고, 닫기를 누르면 여행의 사진 보관본을 지운다',async()=>{
      const p=second.page;await p.evaluate(()=>{switchView('hub');requestDeleteTrip('undo-a');});await confirmDelete(p);
      await p.evaluate(()=>{window.__pruned=0;const real=SulsulTravel.mediaRepository.prune.bind(SulsulTravel.mediaRepository);SulsulTravel.mediaRepository.prune=(...args)=>{window.__pruned++;return real(...args);};});
      await p.evaluate(()=>requestDeleteTrip('undo-b'));await confirmDelete(p);await p.waitForFunction(()=>window.__pruned===1);
      await p.waitForFunction(()=>!JSON.parse(localStorage.getItem('st_deleted_trip_cleanup_v1')||'{}')['undo-a']);assert.equal(await media(p),0);
      assert.match(await p.textContent('#undo-bar-text'),/가상 다른 여행/);await undo(p);assert.deepEqual(await p.evaluate(()=>State.trips.map(t=>t.id)),['undo-b']);
      await p.evaluate(()=>requestDeleteTrip('undo-b'));await confirmDelete(p);await p.locator('#undo-bar-close').click();assert.equal(await barOpen(p),false);await p.waitForFunction(()=>localStorage.getItem('st_deleted_trip_cleanup_v1')===null);});

    const timed=await open(true);
    await check('10초가 지나면 사라지고, 오래 멈췄다 돌아온 화면에서는 되돌리지 않는다',async()=>{
      const p=timed.page;await p.evaluate(()=>switchTab('expenses'));
      await p.evaluate(()=>requestDeleteExpense(0));await p.clock.runFor(500);await confirmDelete(p);assert.equal(await barOpen(p),true);
      await p.mouse.move(5,5);await p.clock.runFor(9000);assert.equal(await barOpen(p),true);await p.clock.runFor(1500);assert.equal(await barOpen(p),false);
      await p.evaluate(()=>requestDeleteExpense(0));await p.clock.runFor(500);await confirmDelete(p);
      await p.locator('#undo-bar-action').focus();await p.clock.runFor(60000);assert.equal(await barOpen(p),true,'초점이 있는 동안에는 남는다');
      await p.clock.runFor(200000);await p.locator('#undo-bar-action').click();assert.equal(await barOpen(p),false);assert.equal(await p.evaluate(()=>getActiveTrip().expenses.length),1);});

    await check('320px·테마 3종에서 넘치지 않고 메뉴와 겹치지 않는다',async()=>{
      const p=timed.page,out=[];await p.setViewportSize({width:320,height:640});
      for(const theme of ['modern','lightgray','deepblack']){
        await p.evaluate(theme=>{SulsulTravel.SettingsUI.setTheme(theme);SulsulTravel.UndoDelete.offer({message:'‘아주 긴 이름의 가상 준비물 이름이 두 줄을 넘어가는 경우를 보는 글’ 준비물을 삭제했습니다.',restore(){}});},theme);
        out.push(await p.evaluate(()=>{const box=e=>e.getBoundingClientRect(),bar=box(document.getElementById('undo-bar')),nav=box(document.getElementById('companion-main-nav')),buttons=[...document.querySelectorAll('#undo-bar button')].map(box);
          return {left:bar.left>=0,right:bar.right<=320,clearOfNav:bar.bottom<=nav.top||bar.top>=nav.bottom,size:buttons.every(b=>b.width>=44&&b.height>=44),scroll:document.documentElement.scrollWidth<=320};}));
      }
      for(const item of out)assert.deepEqual(item,{left:true,right:true,clearOfNav:true,size:true,scroll:true});});

    // 홈·오늘 탭의 아래 메뉴 위로 올리는 규칙이 창을 열었을 때의 자리와 겹쳐, 띠가 위아래로 늘어나 창을 통째로 덮은 적이 있다(v3.0.1).
    await check('홈·오늘·지출 어디서나 띠는 한 줄 높이이고, 창을 열면 위로 올라가 창의 단추를 덮지 않는다',async()=>{
      const p=timed.page,out={};
      for(const [width,height] of [[320,568],[390,844],[768,1024],[1280,720]])for(const [place,modal] of [['hub','modal-hub-trip-menu'],['today','modal-settings'],['expenses','modal-expense']]){
        await p.setViewportSize({width,height});
        await p.evaluate(place=>{if(place==='hub')switchView('hub');else{openTripWorkspace('undo-a');switchTab(place);}SulsulTravel.UndoDelete.offer({message:'가상 지출을 삭제했습니다.',restore(){}});},place);
        const bar=()=>p.evaluate(()=>{const r=document.getElementById('undo-bar').getBoundingClientRect();return {top:r.top,bottom:r.bottom,height:r.height,screen:innerHeight};});
        const free=await bar();assert.ok(free.height<90&&free.bottom<=free.screen,`${width} ${place} ${JSON.stringify(free)}`);
        await p.evaluate(([place,modal])=>{if(place==='hub')document.querySelector('[data-on-click="hub.openMenu"]').click();else openModal(modal);},[place,modal]);await p.clock.runFor(500);
        const open=await bar(),covered=await p.evaluate(modal=>{const b=document.getElementById('undo-bar').getBoundingClientRect();return [...document.querySelectorAll(`#${modal} .sheet-box :is(button,input,h2,h3)`)].filter(e=>{const r=e.getBoundingClientRect();return r.width&&r.height&&r.left<b.right&&r.right>b.left&&r.top<b.bottom&&r.bottom>b.top;}).map(e=>e.getAttribute('aria-label')||e.textContent.trim().slice(0,20));},modal);
        assert.ok(open.height<90&&open.top<40,`${width} ${place} 창 위 ${JSON.stringify(open)}`);assert.deepEqual(covered,[],`${width} ${place}`);
        await p.evaluate(modal=>{closeModal(modal,true);SulsulTravel.UndoDelete.dismiss();},modal);out[`${width}/${place}`]=Math.round(open.height);
      }
      return out;});
    assert.deepEqual(errors,[]);
  }catch(error){results.push({name:'실행',passed:false,error:String(error.stack||error).slice(0,900)});}
  finally{await browser.close();server.close();}
  const passed=results.every(item=>item.passed);console.log(JSON.stringify({passed,results},null,1));process.exitCode=passed?0:1;
})();
