/* 창의 키보드 초점과 화면 읽기 이름(v2.8.0). 합성 여행만 쓰고 실제 키 입력으로 확인한다.
 * 1) 모든 창: 열면 초점이 안으로 들어가고, 대화상자 역할과 이름이 있고, Tab·Shift+Tab이 밖으로 나가지 않는다.
 * 2) 닫으면 연 버튼으로 돌아간다. 목록을 다시 그려도 같은 버튼을 찾는다. 겹친 창은 나중에 연 것부터 Esc로 닫힌다.
 * 3) 창을 열어도 입력칸에 초점이 가지 않아 휴대폰 키보드가 뜨지 않는다(전부터 입력칸을 고르던 창은 그대로).
 * 4) 키보드로 지우면 되돌리기 버튼으로 가고, 5) 큰 계획 상세도 같은 규칙을 따른다. 6) 보이는 버튼·입력칸에 이름이 있다. */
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
  const origin=`http://127.0.0.1:${server.address().port}`,browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH});
  const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block',timezoneId:'Asia/Seoul'}),page=await context.newPage(),errors=[];
  page.setDefaultTimeout(8000);page.on('pageerror',error=>errors.push(error.message));page.on('dialog',dialog=>dialog.accept());
  await context.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
  try{
    await page.goto(origin+'/',{waitUntil:'networkidle'});await page.waitForFunction(()=>window.SulsulShell?.started);
    await page.addStyleTag({content:'*,*::before,*::after{animation:none!important;transition:none!important;scroll-behavior:auto!important}'});
    await page.evaluate(async()=>{
      const make=(id,title,month,count,spots)=>({id,title,startDate:`2030-0${month}-01`,durationDays:3,timeZone:'Asia/Seoul',countries:['일본'],cities:['가상시'],revision:0,currency:'JPY',activeCurrencies:['KRW','JPY'],budget:1000000,
        days:[1,2,3].map(d=>({id:id+'-d'+d,dayNum:d,date:`2030-0${month}-0${d}`,city:'가상시',title:'하루 '+d,spots:(spots[d]||[]).map((spot,n)=>({id:`${id}-s${d}${n}`,time:`1${n}:00`,...spot}))})),journals:{},activityRecords:{},momentEntries:[],checklist:[],exchanges:[],
        expenses:Array.from({length:count},(_,i)=>({id:id+'-e'+i,title:i%2?'가상 버스 '+i:'가상 라멘 '+i,amount:1000+i,curr:'JPY',krw:10000,date:`2030-0${month}-0${i%3+1}`,cat:i%2?'transport':'food',payMethod:'card',type:'expense'}))});
      State.trips=await TripRepository.saveAll([make('many','가상 많은 여행',8,200,{3:[{title:'일반 장소'},...Array.from({length:8},(_,n)=>({title:'사이 장소 '+n})),{title:'파란고래 <img src=x onerror="window.__xss=1"> 식당'}]}),
        make('few','가상 적은 여행',7,10,{2:[{title:'파란고래 카페',completed:true},{title:'파란고래 취소',cancelled:true}]})]);
      SulsulTravel.HubView.updateFilterDropdowns();SulsulTravel.HubView.render();
    });
    const focusIn=id=>page.evaluate(id=>document.getElementById(id).contains(document.activeElement),id);
    const active=()=>page.evaluate(()=>{const e=document.activeElement;return e.id||e.dataset?.onClick||e.tagName;});
    // 창은 연 지 350ms 안의 닫기를 무시한다(연타 방지).
    const escape=async()=>{await page.waitForTimeout(400);await page.keyboard.press('Escape');};
    const isOpen=id=>page.evaluate(id=>{const e=document.getElementById(id);return !!e&&!e.classList.contains('sheet-closed');},id);
    await page.evaluate(()=>{openTripWorkspace('many');switchTab('expenses');});
    await check('모든 창이 초점을 받고, 이름 있는 대화상자이며, Tab이 밖으로 나가지 않는다',async()=>{
      const ids=await page.evaluate(()=>[...document.querySelectorAll('.sheet-container')].map(e=>e.id)),bad=[];assert.ok(ids.length>=30);
      for(const id of ids){
        await page.evaluate(id=>id==='modal-activity-record'?SulsulTravel.ActivityJournal.open(2,0):openModal(id),id);await page.waitForTimeout(30);
        const info=await page.evaluate(id=>{const modal=document.getElementById(id),dialog=modal.matches('[role=dialog],[role=alertdialog]')?modal:modal.querySelector('[role=dialog],[role=alertdialog]');
          const name=dialog?.getAttribute('aria-label')||document.getElementById(dialog?.getAttribute('aria-labelledby')||'')?.textContent.trim();return {open:!modal.classList.contains('sheet-closed'),dialog:!!dialog,modal:dialog?.getAttribute('aria-modal'),name};},id);
        if(!info.open){bad.push(id+' 열리지 않음');continue;}
        if(!info.dialog||info.modal!=='true'||!info.name)bad.push(id+' 역할·이름 '+JSON.stringify(info));
        if(!await focusIn(id))bad.push(id+' 초점이 밖: '+await active());
        for(const key of ['Shift+Tab','Tab','Tab','Tab']){await page.keyboard.press(key);if(!await focusIn(id)){bad.push(id+' '+key+' 뒤 밖: '+await active());break;}}
        await page.evaluate(id=>closeModal(id,true),id);if(await isOpen(id))await page.evaluate(id=>{document.getElementById(id).classList.add('sheet-closed');SulsulTravel.MobileNavigation.closed(id);},id);
      }
      assert.deepEqual(bad,[]);return ids.length;});
    await check('한 바퀴를 돌면 창의 첫 버튼으로 돌아온다',async()=>{
      await page.evaluate(()=>openModal('modal-expense'));await page.keyboard.press('Tab');const first=await page.evaluateHandle(()=>document.activeElement);let steps=0;
      do{await page.keyboard.press('Tab');steps++;assert.equal(await focusIn('modal-expense'),true);}while(steps<80&&!await first.evaluate(e=>e===document.activeElement));
      assert.ok(steps>5&&steps<80,'steps '+steps);await page.evaluate(()=>closeModal('modal-expense',true));return steps;});
    await check('닫으면 연 버튼으로 돌아가고, 목록을 다시 그려도 같은 버튼을 찾는다',async()=>{
      const row=page.locator('.expense-entry-open').nth(3);await row.focus();await page.keyboard.press('Enter');assert.equal(await isOpen('modal-expense'),true);
      assert.equal(await page.evaluate(()=>/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)),false);
      await escape();assert.equal(await isOpen('modal-expense'),false);assert.equal(await page.evaluate(()=>document.activeElement.dataset.index),'3');
      await page.keyboard.press('Enter');await page.evaluate(()=>{SulsulTravel.ExpensesTab.render();closeModal('modal-expense',true);});assert.equal(await page.evaluate(()=>document.activeElement.dataset.index),'3');});
    await check('겹친 창은 나중에 연 것부터 닫히고 초점은 아래 창으로 간다',async()=>{
      await page.evaluate(()=>{openModal('modal-expense');openModal('modal-confirm-delete');});assert.equal(await focusIn('modal-confirm-delete'),true);
      await escape();assert.equal(await isOpen('modal-confirm-delete'),false);assert.equal(await isOpen('modal-expense'),true);assert.equal(await focusIn('modal-expense'),true);
      await escape();assert.equal(await isOpen('modal-expense'),false);});
    await check('키보드로 지우면 되돌리기 버튼으로 가고 Enter로 되돌린다',async()=>{
      const before=await page.evaluate(()=>getActiveTrip().expenses.length);await page.locator('[data-on-click="expenses.remove"]').first().focus();await page.keyboard.press('Enter');assert.equal(await isOpen('modal-confirm-delete'),true);
      await page.waitForTimeout(400);await page.locator('#confirm-delete-btn').focus();await page.keyboard.press('Enter');await page.waitForFunction(()=>document.activeElement?.id==='undo-bar-action');
      assert.equal(await page.evaluate(()=>getActiveTrip().expenses.length),before-1);await page.keyboard.press('Enter');await page.waitForFunction(n=>getActiveTrip().expenses.length===n&&document.getElementById('undo-bar').hidden,before);
      assert.equal(await active(),'expenses.remove');assert.equal(await page.evaluate(()=>document.activeElement.dataset.index),'0');});
    await check('큰 계획 상세도 초점을 받고 안에서만 돌며, 닫으면 연 버튼으로 돌아간다',async()=>{
      await page.evaluate(()=>switchTab('plan'));const opener=page.locator('[data-on-click="planBlocks.open"]').first();await opener.focus();await page.keyboard.press('Enter');
      const id='plan-block-detail-page';assert.equal(await focusIn(id),true);for(const key of ['Shift+Tab','Tab','Tab']){await page.keyboard.press(key);assert.equal(await focusIn(id),true,key);}
      await page.locator('#btn-closePlanBlock').click();assert.equal(await active(),'planBlocks.open');});
    await check('보이는 버튼·링크·입력칸에 모두 이름이 있다',async()=>{
      const scan=where=>page.evaluate(where=>[...document.querySelectorAll('button,a[href],summary,input:not([type=hidden]),select,textarea')].filter(e=>e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden').filter(e=>{
        const by=(e.getAttribute('aria-labelledby')||'').split(/\s+/).map(id=>document.getElementById(id)?.textContent||'').join('');
        const name=[e.getAttribute('aria-label'),by,e.title,e.placeholder,...[...(e.labels||[])].map(l=>l.textContent),/^(INPUT|SELECT|TEXTAREA)$/.test(e.tagName)?'':e.textContent,...[...e.querySelectorAll('img')].map(i=>i.alt)].join('').trim();return !name;}).map(e=>where+' '+(e.id||e.dataset.onClick||e.outerHTML.slice(0,90))),where);
      const bad=[];for(const tab of ['plan','today','expenses','journal','checklist']){await page.evaluate(tab=>switchTab(tab),tab);await page.waitForTimeout(60);bad.push(...await scan(tab));}
      for(const id of await page.evaluate(()=>[...document.querySelectorAll('.sheet-container')].map(e=>e.id))){await page.evaluate(id=>openModal(id),id);bad.push(...(await scan(id)).filter(x=>!bad.some(y=>y.split(' ').slice(1).join(' ')===x.split(' ').slice(1).join(' '))));await page.evaluate(id=>closeModal(id,true),id);}
      assert.deepEqual(bad,[]);});
    assert.deepEqual(errors,[]);
  }catch(error){results.push({name:'실행',passed:false,error:String(error.stack||error).slice(0,900)});}
  finally{await browser.close();server.close();}
  const passed=results.every(item=>item.passed);console.log(JSON.stringify({passed,results},null,1));process.exitCode=passed?0:1;
})();
