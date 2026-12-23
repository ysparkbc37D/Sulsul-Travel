/* 앱이 꺼져도 쓰던 글 되살리기(v2.8.2). 합성 여행만 쓰고, 저장하지 않은 채 창을 강제로 닫은 뒤 새로 연다.
 * 1) 일곱 화면의 글이 돌아오고 여행에는 저장되지 않는다. 2) 저장하거나 창을 닫으면 남지 않는다. 3) 고치지 않은 기록은 묻지 않는다.
 * 네 묶음을 따로 된 브라우저 저장소에서 함께 돌린다. 한 묶음의 실패가 다른 묶음의 보관분에 남지 않는다.
 * 4) 버리기는 되돌릴 수 있고 나중에는 다음에 다시 묻는다. 5) 다른 창에서 쓰는 글은 가져오지 않는다. 6) 여행이 없으면 글을 잃지 않는다. */
const {chromium}=require('./helpers/playwright.cjs');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const root=path.resolve(process.env.SULSUL_TEST_ROOT||path.join(__dirname,'..'));
const types={'.html':'text/html; charset=utf-8','.js':'application/javascript','.mjs':'application/javascript','.css':'text/css','.png':'image/png','.json':'application/json','.woff2':'font/woff2','.ico':'image/x-icon'};
const server=http.createServer((req,res)=>{
  const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname),file=path.resolve(root,'.'+(pathname==='/'?'/index.html':pathname));
  if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}
  fs.readFile(file,(error,content)=>{if(error){res.writeHead(404).end();return;}res.setHeader('Cache-Control','no-store');res.setHeader('Content-Type',types[path.extname(file)]||'application/octet-stream');res.end(content);});
});
const KEY='st_unsaved_drafts_v1',results=[];
async function check(name,run){try{results.push({name,passed:true,details:await run()});}catch(error){results.push({name,passed:false,error:String(error.stack||error).slice(0,900)});}}
(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin=`http://127.0.0.1:${server.address().port}`,browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH});
  async function group(name,body){
  const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block',timezoneId:'Asia/Seoul',acceptDownloads:true}),errors=[];
  await context.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
  let page;
  const start=async()=>{
    const next=await context.newPage();next.setDefaultTimeout(8000);next.on('pageerror',error=>errors.push(error.message));next.on('dialog',dialog=>dialog.accept());
    await next.goto(origin+'/',{waitUntil:'networkidle'});await next.waitForFunction(()=>window.SulsulShell?.started);
    await next.addStyleTag({content:'*,*::before,*::after{animation:none!important;transition:none!important;scroll-behavior:auto!important}'});await next.waitForTimeout(150);return next;
  };
  // 저장·종료 처리 없이 창을 없애고 새로 연다(휴대폰이 앱을 끈 것과 같다).
  const kill=async()=>{await page.waitForTimeout(600);await page.close({runBeforeUnload:false});page=await start();return page;};
  const bar=()=>page.evaluate(()=>{const e=document.getElementById('draft-bar');return e&&!e.hidden&&getComputedStyle(e).display!=='none'?document.getElementById('draft-bar-text').innerText:'';});
  const restart=async()=>{page=await start();return page;};
  // 물음이 떠야 하는 곳에서는 뜰 때까지 기다린다(꺼진 창의 표시가 늦게 풀릴 수 있다).
  const asked=async()=>{await page.waitForFunction(()=>{const e=document.getElementById('draft-bar');return e&&!e.hidden;});return bar();};
  const slots=()=>page.evaluate(key=>Object.values(JSON.parse(localStorage.getItem(key)||'{}')).map(slot=>slot.kind),KEY);
  const shut=()=>page.evaluate(()=>{for(const e of document.querySelectorAll('.sheet-container:not(.sheet-closed)'))closeModal(e.id,true);});
  const trips=()=>page.evaluate(()=>JSON.stringify(State.trips.map(trip=>[trip.id,trip.revision,trip.expenses.length,Object.keys(trip.journals||{}).length,(trip.momentEntries||[]).length,Object.keys(trip.activityRecords||{}).length]).sort()));
  const value=id=>page.evaluate(id=>document.getElementById(id)?.value,id);
  try{
    page=await start();
    await page.evaluate(async()=>{
      const make=(id,month)=>({id,title:'가상 여행 '+id,startDate:`2030-0${month}-01`,durationDays:2,timeZone:'Asia/Seoul',countries:['일본'],cities:['가상시'],revision:0,currency:'JPY',activeCurrencies:['KRW','JPY'],
        days:[1,2].map(d=>({id:id+'-d'+d,dayNum:d,date:`2030-0${month}-0${d}`,city:'가상시',title:'하루 '+d,spots:[{id:`${id}-s${d}`,time:'10:00',title:'가상 장소 '+d}]})),journals:{},activityRecords:{},momentEntries:[],
        expenses:[{id:id+'-e0',title:'가상 라멘',amount:1000,curr:'JPY',krw:10000,date:`2030-0${month}-01`,time:'12:00',cat:'meal',payMethod:'cash',paymentSource:'wallet_curr',type:'expense',memo:'',photos:[]}]});
      State.trips=await TripRepository.saveAll([make('a',8),make('b',9)]);SulsulTravel.HubView.render();
    });
    await body({kill,restart,start,bar,asked,slots,shut,trips,value,getPage:()=>page});
    await check(name+': 페이지 오류가 없다',async()=>assert.deepEqual(errors,[]));
  }catch(error){results.push({name:name+' 준비',passed:false,error:String(error.stack||error).slice(0,900)});}
  finally{await context.close();}
  }
  const cases=[
      {kind:'journal',label:'하루 회고',open:()=>{openTripWorkspace('b');switchTab('journal');SulsulTravel.JournalTab.selectDay(1);},field:'journal-text-input'},
      {kind:'moment',label:'순간 기록',open:()=>{openTripWorkspace('b');switchTab('journal');document.querySelector('[data-moment-add]').click();},field:'moment-record-text'},
      {kind:'activity',label:'일정 기록',open:()=>{openTripWorkspace('b');SulsulTravel.ActivityJournal.open(1,0);},field:'activity-record-text'},
      {kind:'expense',label:'지출·수입',open:()=>{openTripWorkspace('b');switchTab('expenses');SulsulTravel.ExpenseEditor.openAdd();SulsulTravel.ExpenseEditor.setMode('detailed');SulsulTravel.ExpenseEditor.setPayMethod('cash');},field:'exp-form-memo'},
      {kind:'essay',label:'여행 에세이',open:()=>SulsulTravel.EssayUI.openEditor(),field:'essay-body-input'},
      {kind:'visit',label:'방문 기록',open:()=>SulsulTravel.VisitMapUI.openQuickVisit(),field:'qv-one-line'},
      {kind:'capsule',label:'퀵 캡슐',open:()=>{openTripWorkspace('b');SulsulTravel.QuickCapsule.open();},field:'capsule-text-input'}];
  const recover=items=>async({kill,bar,asked,slots,trips,value,getPage})=>{
    let page=getPage();
    for(const item of items)await check(`${item.label}: 꺼진 뒤 이어 쓴다`,async()=>{
      const before=await trips(),text=`파란고래 ${item.kind} <b>&"`;
      await page.evaluate(item.open);await page.locator('#'+item.field).fill(text);
      if(item.kind==='expense')await page.locator('#exp-form-amount').fill('1234');
      page=await kill();const question=await asked();assert.ok(question.includes(item.label)&&question.includes(text),'물음: '+question);assert.equal(await trips(),before);
      await page.click('#draft-bar-resume');await page.waitForTimeout(100);assert.equal(await value(item.field),text);assert.equal(await bar(),'');
      if(item.kind==='expense')assert.deepEqual(await page.evaluate(()=>[document.getElementById('exp-form-amount').value,SulsulTravel.ExpenseEditor.state.payMethod,State.activeTripId]),['1234','cash','b']);
      if(item.kind==='journal')assert.deepEqual(await page.evaluate(()=>[State.activeTripId,State.activeJournalDay]),['b',1]);
      assert.equal(await trips(),before,'묻지 않고 저장하지 않는다');assert.deepEqual(await slots(),[item.kind]);
      // 이어 쓰다가 또 꺼져도 남는다.
      page=await kill();assert.ok((await asked()).includes(text));await page.click('#draft-bar-discard');assert.deepEqual(await slots(),[]);
      await page.click('#undo-bar-close').catch(()=>{});return question;});
  };
  const saving=async({kill,bar,slots,getPage})=>{
    let page=getPage();
    await check('저장하면 남지 않는다',async()=>{
      await page.evaluate(()=>{openTripWorkspace('a');switchTab('journal');});await page.locator('#journal-text-input').fill('저장할 회고');await page.waitForTimeout(600);assert.deepEqual(await slots(),['journal']);
      await page.evaluate(()=>SulsulTravel.JournalTab.saveText());assert.deepEqual(await slots(),[]);
      await page.evaluate(()=>document.querySelector('[data-moment-add]').click());await page.locator('#moment-record-text').fill('저장할 순간');await page.waitForTimeout(600);assert.deepEqual(await slots(),['moment']);
      // 이 창은 저장한 뒤에도 열려 있다. 저장한 글은 쓰던 글이 아니고, 이어서 고치면 다시 쓰던 글이다.
      await page.click('#moment-record-save');await page.waitForFunction(()=>State.trips.find(trip=>trip.id==='a').momentEntries?.length);await page.waitForTimeout(600);assert.deepEqual(await slots(),[]);
      await page.locator('#moment-record-text').fill('저장 뒤 고친 순간');await page.waitForTimeout(600);assert.deepEqual(await slots(),['moment']);await page.click('#moment-record-save');await page.waitForFunction(()=>State.trips.find(trip=>trip.id==='a').momentEntries[0].text==='저장 뒤 고친 순간');await page.evaluate(()=>closeModal('modal-moment-record',true));assert.deepEqual(await slots(),[]);
      await page.evaluate(()=>SulsulTravel.ActivityJournal.open(0,0));await page.locator('#activity-record-text').fill('저장할 일정 기록');await page.waitForTimeout(600);assert.deepEqual(await slots(),['activity']);
      await page.click('#activity-record-save');await page.waitForFunction(()=>Object.keys(State.trips.find(trip=>trip.id==='a').activityRecords||{}).length);await page.waitForTimeout(600);assert.deepEqual(await slots(),[]);await page.evaluate(()=>closeModal('modal-activity-record',true));
      await page.evaluate(()=>SulsulTravel.ExpenseEditor.openAdd());await page.locator('#exp-form-title').fill('저장할 지출');await page.locator('#exp-form-amount').fill('10');await page.waitForTimeout(600);assert.deepEqual(await slots(),['expense']);
      await page.click('#exp-form-submit-btn');await page.waitForFunction(()=>document.getElementById('modal-expense').classList.contains('sheet-closed'));assert.deepEqual(await slots(),[]);
      page=await kill();assert.equal(await bar(),'');});
    await check('저장하지 않고 닫으면 남지 않는다',async()=>{
      await page.evaluate(()=>{openTripWorkspace('a');SulsulTravel.QuickCapsule.open();});await page.locator('#capsule-text-input').fill('닫을 글');await page.waitForTimeout(600);assert.deepEqual(await slots(),['capsule']);
      await page.evaluate(()=>closeModal('modal-quick-capsule'));assert.deepEqual(await slots(),[]);page=await kill();assert.equal(await bar(),'');});
    await check('고치지 않고 연 기록은 묻지 않는다',async()=>{
      await page.evaluate(()=>{openTripWorkspace('a');switchTab('expenses');SulsulTravel.ExpenseEditor.openEdit(0);});await page.waitForTimeout(500);await page.click('#exp-modal-tab-detailed');page=await kill();assert.equal(await bar(),'');
      await page.evaluate(()=>{openTripWorkspace('a');switchTab('journal');document.querySelector('[data-moment-id]').click();});await page.click('#moment-record-title');page=await kill();assert.equal(await bar(),'');});
    await check('고치던 지출은 새 내역이 아니라 그 내역으로 연다',async()=>{
      await page.evaluate(()=>{openTripWorkspace('b');switchTab('expenses');SulsulTravel.ExpenseEditor.openEdit(0);});await page.locator('#exp-form-memo').fill('고친 메모');page=await kill();
      await page.click('#draft-bar-resume');assert.equal(await page.evaluate(()=>SulsulTravel.ExpenseEditor.state.edit.id),'b-e0');assert.equal(await page.locator('#exp-form-submit-btn').innerText(),'수정 저장');
      await page.click('#exp-form-submit-btn');await page.waitForFunction(()=>document.getElementById('modal-expense').classList.contains('sheet-closed'));
      assert.deepEqual(await page.evaluate(()=>{const e=State.trips.find(trip=>trip.id==='b').expenses;return [e.length,e[0].memo,e[0].paymentSource];}),[1,'고친 메모','wallet_curr']);assert.deepEqual(await slots(),[]);});
  };
  const asking=async({kill,restart,start,bar,asked,slots,shut,value,getPage})=>{
    let page=getPage();
    await check('저장된 사진은 그대로 열리고, 새로 고른 사진이 사라졌을 때만 알린다',async()=>{
      const dot='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',toast=()=>page.evaluate(()=>document.getElementById('sulsul-global-toast').innerText);
      await page.evaluate(async dot=>{State.trips.find(trip=>trip.id==='a').expenses[0].photos=[dot];State.trips=await TripRepository.saveAll(State.trips);openTripWorkspace('a');switchTab('expenses');SulsulTravel.ExpenseEditor.openEdit(0);},dot);
      await page.locator('#exp-form-memo').fill('사진 있는 지출');page=await kill();await page.click('#draft-bar-resume');assert.equal(await page.evaluate(()=>SulsulTravel.ExpenseEditor.state.photos.length),1);assert.ok(!(await toast()).includes('사진'),await toast());
      await page.evaluate(dot=>{SulsulTravel.ExpenseEditor.state.photos.push(dot);SulsulTravel.DraftRecovery.touch();},dot);page=await kill();await page.click('#draft-bar-resume');assert.ok((await toast()).includes('다시 골라'),await toast());
      await page.evaluate(()=>closeModal('modal-expense',true));assert.deepEqual(await slots(),[]);});
    await check('버린 글을 되돌리고, 나중에는 다음에 다시 묻는다',async()=>{
      await page.evaluate(()=>{openTripWorkspace('a');switchTab('journal');SulsulTravel.JournalTab.selectDay(1);});await page.locator('#journal-text-input').fill('되돌릴 글');page=await kill();
      await page.click('#draft-bar-discard');assert.deepEqual(await slots(),[]);assert.equal(await bar(),'');await page.click('#undo-bar-action');await page.waitForTimeout(150);assert.ok((await bar()).includes('되돌릴 글'));
      await page.click('#draft-bar-later');assert.equal(await bar(),'');assert.deepEqual(await slots(),['journal']);page=await kill();assert.ok((await asked()).includes('되돌릴 글'));});
    await check('다른 창에서 쓰는 글은 가져오지 않는다',async()=>{
      await page.click('#draft-bar-resume');await page.waitForTimeout(600);const other=await start();
      const shown=()=>other.evaluate(()=>{const e=document.getElementById('draft-bar');return !!e&&!e.hidden;});assert.equal(await shown(),false);
      // 쓰던 창이 꺼지면 열려 있던 창이 이어받아 묻는다. 그사이 같은 날에 쓴 글은 덮지 않는다.
      await other.evaluate(()=>{openTripWorkspace('a');switchTab('journal');SulsulTravel.JournalTab.selectDay(1);});await other.locator('#journal-text-input').fill('새 창에서 쓴 글');
      await page.close({runBeforeUnload:false});await other.waitForFunction(()=>{const e=document.getElementById('draft-bar');return e&&!e.hidden;});
      await other.click('#draft-bar-resume');assert.equal(await other.evaluate(()=>document.getElementById('journal-text-input').value),'새 창에서 쓴 글\n\n되돌릴 글');await other.waitForTimeout(600);await other.close({runBeforeUnload:false});page=await restart();
      assert.ok((await asked()).includes('되돌릴 글'));});
    await check('막대가 320px에 들어오고 버튼이 44px이며 창이 열리면 가린다',async()=>{
      await page.setViewportSize({width:320,height:640});
      const box=await page.evaluate(()=>{const r=document.getElementById('draft-bar').getBoundingClientRect(),nav=[...document.querySelectorAll('nav')].map(e=>e.getBoundingClientRect()).filter(e=>e.height&&e.top>400)[0];return {left:r.left,right:r.right,bottom:r.bottom,nav:nav?.top??null,small:[...document.querySelectorAll('#draft-bar button')].filter(b=>b.offsetHeight<44||b.offsetWidth<44).length};});
      assert.ok(box.left>=0&&box.right<=320&&box.small===0&&(box.nav===null||box.bottom<=box.nav),JSON.stringify(box));
      await page.evaluate(()=>openModal('modal-settings'));assert.equal(await bar(),'');await page.evaluate(()=>closeModal('modal-settings',true));assert.ok(await bar());await page.setViewportSize({width:390,height:844});return box;});
    await check('여행이 사라졌으면 글 파일로 내려받고 지우지 않는다',async()=>{
      await page.evaluate(async key=>{const s=JSON.parse(localStorage.getItem(key)),id=Object.keys(s)[0];s[id].data.texts={'gone:day':'갈 곳 없는 글'};s[id].data.text='갈 곳 없는 글';localStorage.setItem(key,JSON.stringify(s));},KEY);page=await kill();
      const [file]=await Promise.all([page.waitForEvent('download'),page.click('#draft-bar-resume')]);assert.equal(fs.readFileSync(await file.path(),'utf8'),'갈 곳 없는 글');assert.deepEqual(await slots(),['journal']);assert.ok(await bar());});
    await check('30일이 지난 글은 지우고, 깨진 보관분에도 앱이 열린다',async()=>{
      await page.evaluate(key=>{const s=JSON.parse(localStorage.getItem(key));Object.values(s)[0].at=Date.now()-31*864e5;localStorage.setItem(key,JSON.stringify(s));},KEY);page=await kill();assert.equal(await bar(),'');assert.deepEqual(await slots(),[]);
      await page.evaluate(key=>localStorage.setItem(key,'{깨짐'),KEY);page=await kill();assert.equal(await bar(),'');
      await page.evaluate(key=>localStorage.setItem(key,JSON.stringify({x:{kind:'moment',owner:'z',at:Date.now(),data:{tripId:'a',text:'모양이 다른 글'}},y:{kind:'journal',owner:'z',at:Date.now()-1,data:{text:'날짜 없는 글'}}})),KEY);page=await kill();
      await page.click('#draft-bar-resume');await page.waitForTimeout(100);assert.equal(await value('moment-record-text'),'모양이 다른 글');await shut();await page.waitForTimeout(100);
      const [file]=await Promise.all([page.waitForEvent('download'),page.click('#draft-bar-resume')]);assert.equal(fs.readFileSync(await file.path(),'utf8'),'날짜 없는 글');});
  };
  try{await Promise.all([group('기록',recover(cases.slice(0,4))),group('에세이·방문·캡슐',recover(cases.slice(4))),group('저장',saving),group('묻기',asking)]);}
  finally{await browser.close();server.close();}
  const passed=results.every(result=>result.passed);console.log(JSON.stringify({passed,results},null,2));process.exitCode=passed?0:1;
})();
