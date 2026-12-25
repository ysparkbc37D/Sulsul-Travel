/* 여행 기간과 하루 날짜 맞추기(SulsulTravel.TripDatesUI, v2.8.3)를 실제 버튼으로 검사한다. 가상 여행만 쓰고 외부 호출은 막는다.
 * v2.8.2까지는 '초안 편집'이 기간만, '큰 계획 편집'이 하루 날짜만 바꿔 여행 2일째에 오늘 탭이 4일째를 보이거나 여행 중에 '완료'로 표시됐다(실록 188호).
 * - 기간 길이가 같고 남긴 기록이 없으면 하루 날짜도 함께 옮기고 되돌리기를 보인다.
 * - 기록이나 지출이 있으면 먼저 묻는다. 닫으면 아무것도 저장하지 않는다. 기록과 지출의 날짜는 바꾸지 않는다.
 * - 일정에 없는 날짜의 기록은 기록 탭에서 따로 보인다.
 * - 이미 어긋난 여행은 저절로 고치지 않고 계획·오늘 탭에서 어느 쪽에 맞출지 묻는다. '그대로 두기'는 다시 묻지 않는다.
 * - 거점에서 날짜를 고치면 여행 기간이 따라가고, 버킷리스트에 날짜를 넣으면 예정 여행이 된다. */
const {chromium}=require('./helpers/playwright.cjs');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),shots=process.env.TRIP_DATES_SHOTS||'';
const server=http.createServer((req,res)=>{const file=path.resolve(root,'.'+new URL(req.url,'http://localhost').pathname.replace(/\/$/,'/index.html'));if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}fs.readFile(file,(err,data)=>{if(err){res.writeHead(404).end();return;}res.setHeader('Content-Type',{'.html':'text/html','.js':'application/javascript','.mjs':'application/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.svg':'image/svg+xml'}[path.extname(file)]||'application/octet-stream');res.end(data);});});
const fixture=(id,extra={})=>({id,title:`가상 여행 ${id}`,startDate:'2030-08-01',endDate:'2030-08-04',durationDays:4,timeZone:'Asia/Tokyo',countries:['일본'],cities:['오사카'],currency:'JPY',activeCurrencies:['KRW','JPY'],revision:0,
  days:[1,2,3,4].map(n=>({id:`${id}-d${n}`,dayNum:n,date:`2030-08-0${n}`,city:'오사카',title:`${n}일차`,spots:[{id:`${id}-s${n}`,title:`${n}일차 장소`,time:'10:00',category:'sight'}]})),journals:{},activityRecords:{},momentEntries:[],expenses:[],exchanges:[],checklist:[],...extra});
const recorded=()=>({momentEntries:[{id:'m1',source:'manual',date:'2030-08-01',dayIndex:0,time:'10:00',text:'옮기기 전 순간',photos:[],photoThumbnails:[],mediaIds:[],coverIndex:0,visibility:'private',createdAt:'2030-08-01T01:00:00Z',updatedAt:'2030-08-01T01:00:00Z'}],
  expenses:[{id:'e1',title:'가상 점심',curr:'KRW',amount:12000,krw:12000,type:'expense',category:'meal',date:'2030-08-01'}]});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin=`http://127.0.0.1:${server.address().port}`;const browser=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{})});const results=[],errors=[];
try{
  const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block',timezoneId:'Asia/Seoul'}),page=await context.newPage();
  page.setDefaultTimeout(10000);page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&!/Failed to load resource/.test(m.text()))errors.push(m.text());});page.on('dialog',d=>d.accept());
  await context.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
  const boot=async()=>{await page.goto(origin+'/',{waitUntil:'networkidle'});await page.waitForFunction(()=>window.SulsulShell?.started);await page.addStyleTag({content:'*,*::before,*::after{transition:none!important;animation:none!important}'});};
  await boot();
  const shot=async name=>{if(shots)await page.screenshot({path:path.join(shots,`${name}.png`)});};
  const open=async(trip,tab='plan')=>{await page.evaluate(async([trip,tab])=>{SulsulTravel.UndoDelete.dismiss();for(const m of document.querySelectorAll('.sheet-container:not(.sheet-closed)'))closeModal(m.id,true);State.trips=await TripRepository.saveAll([trip]);openTripWorkspace(trip.id);switchTab(tab);},[trip,tab]);await page.waitForTimeout(60);};
  const read=()=>page.evaluate(()=>{const t=getActiveTrip();return {period:[t.startDate,t.endDate],days:t.days.map(d=>d.date),revision:t.revision};});
  const openStudio=async(start,end)=>{await page.locator('#tab-content-plan button:visible').filter({hasText:'초안 편집'}).first().click();await page.waitForTimeout(400);await page.fill('#draft-studio-start-date',start);await page.fill('#draft-studio-end-date',end);};
  const isOpen=id=>page.evaluate(id=>{const e=document.getElementById(id);return !!e&&!e.classList.contains('sheet-closed');},id);
  const asked=()=>page.waitForFunction(()=>!!document.querySelector('#modal-trip-dates:not(.sheet-closed)'));
  const check=async(name,run)=>{await run();results.push(name);};
  const moved=['2030-09-10','2030-09-11','2030-09-12','2030-09-13'],original=['2030-08-01','2030-08-02','2030-08-03','2030-08-04'];

  await check('기간 길이가 같고 기록이 없으면 하루 날짜도 함께 옮기고 되돌릴 수 있다',async()=>{
    await open(fixture('same'));await openStudio('2030-09-10','2030-09-13');await page.click('#btn-save-draft-settings');
    await page.waitForFunction(()=>getActiveTrip().startDate==='2030-09-10');
    assert.equal(await isOpen('modal-trip-dates'),false);assert.deepEqual((await read()).days,moved);
    assert.deepEqual(await page.evaluate(()=>{const A=SulsulTravel.TripAdapter,t=getActiveTrip(),now=new Date('2030-09-11T03:00:00Z');return [A.resolveTripStage(t,now),A.resolveTodayDayIndex(t,now)];}),['ongoing',1]);
    assert.match(await page.textContent('#undo-bar-text'),/하루 일정 4일도 함께 옮겼습니다 \(9\.10–9\.13\)/);await shot('undo');
    await page.click('#undo-bar-action');await page.waitForFunction(()=>getActiveTrip().startDate==='2030-08-01');assert.deepEqual(await read().then(v=>[v.period,v.days]),[['2030-08-01','2030-08-04'],original]);
    assert.equal(await page.locator('#tab-content-plan .trip-dates-notice').count(),0);
  });

  await check('출발일만 종료일 뒤로 바꿔도 여행 길이를 지켜 종료일이 따라간다',async()=>{
    await open(fixture('start'));await page.locator('#tab-content-plan button:visible').filter({hasText:'초안 편집'}).first().click();await page.waitForTimeout(400);
    await page.fill('#draft-studio-start-date','2030-12-30');await page.dispatchEvent('#draft-studio-start-date','change');assert.equal(await page.inputValue('#draft-studio-end-date'),'2031-01-02');
    assert.equal(await page.textContent('#draft-studio-total-days-badge'),'총 4일간');
    await page.fill('#draft-studio-end-date','2030-12-01');await page.dispatchEvent('#draft-studio-end-date','change');assert.equal(await page.inputValue('#draft-studio-end-date'),'2030-12-01','종료일을 잘못 고르면 고치지 않고 알린다');
    assert.match(await page.textContent('#sulsul-global-toast'),/종료일은 출발일보다/);await page.evaluate(()=>closeModal('modal-ai-trip',true));
  });

  await check('기록이 있으면 먼저 묻고, 닫으면 저장하지 않으며, 그대로 두기와 옮기기를 지킨다',async()=>{
    await open(fixture('ask',recorded()));const before=await read();await openStudio('2030-09-10','2030-09-13');await page.click('#btn-save-draft-settings');
    await asked();
    const text=await page.textContent('#modal-trip-dates');assert.match(text,/8\.1–8\.4 → 9\.10–9\.13/);assert.match(text,/기록 1개와 지출·환전 1건의 날짜는 바꾸지 않습니다/);await shot('ask');
    assert.equal(await page.evaluate(()=>{const b=document.getElementById('trip-dates-move').getBoundingClientRect();return document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)?.id;}),'trip-dates-move','묻는 창이 초안 편집 창 위에 있다');
    await page.waitForTimeout(400);await page.keyboard.press('Escape');await page.waitForFunction(()=>document.getElementById('modal-trip-dates').classList.contains('sheet-closed'));
    assert.equal(await isOpen('modal-ai-trip'),true,'초안 편집 창은 남는다');assert.deepEqual(await read(),before);assert.equal(await page.inputValue('#draft-studio-start-date'),'2030-09-10','고른 날짜가 남는다');
    assert.equal(await page.isDisabled('#btn-save-draft-settings'),false);
    await page.click('#btn-save-draft-settings');await asked();await page.click('#trip-dates-keep');
    await page.waitForFunction(()=>getActiveTrip().startDate==='2030-09-10');assert.deepEqual((await read()).days,original);
    assert.equal(await page.locator('.trip-dates-notice').count(),0,'방금 그대로 두기로 했으면 다시 묻지 않는다');
    await openStudio('2030-10-01','2030-10-04');await page.click('#btn-save-draft-settings');await asked();await page.click('#trip-dates-move');
    await page.waitForFunction(()=>getActiveTrip().startDate==='2030-10-01');
    const after=await page.evaluate(()=>{const t=getActiveTrip();return {days:t.days.map(d=>d.date),moment:t.momentEntries[0].date,expense:t.expenses[0].date,kept:t.dateMismatchKept};});
    assert.deepEqual(after,{days:['2030-10-01','2030-10-02','2030-10-03','2030-10-04'],moment:'2030-08-01',expense:'2030-08-01',kept:undefined});
  });

  await check('날짜를 옮긴 뒤에도 지난 순간을 기록 탭에서 찾아 연다',async()=>{
    await page.evaluate(()=>{SulsulTravel.UndoDelete.dismiss();switchTab('journal');});
    const stray=page.locator('#journal-moments-feed .moment-stray');assert.match(await stray.locator('summary').textContent(),/일정에 없는 날짜의 기록 1개/);
    await stray.locator('summary').click();assert.match(await stray.textContent(),/2030-08-01/);await shot('stray');
    await stray.locator('[data-moment-id="m1"]').click();await page.waitForFunction(()=>!document.getElementById('modal-moment-record')?.classList.contains('sheet-closed'));
    assert.equal(await page.inputValue('#moment-record-text'),'옮기기 전 순간');assert.equal(await page.inputValue('#moment-record-date'),'2030-08-01');
    await page.click('#moment-record-summary');await page.fill('#moment-record-date','2030-10-02');await page.click('#moment-record-save');await page.waitForFunction(()=>getActiveTrip().momentEntries[0].date==='2030-10-02');
    assert.equal(await stray.count(),0,'날짜를 고치면 그날로 간다');
    await page.evaluate(()=>closeModal('modal-moment-record',true));
  });

  await check('기간이 겹치며 길이가 달라지면 묻고, 줄어든 기간을 넘는 날도 지우지 않는다',async()=>{
    await open(fixture('long'));await openStudio('2030-07-31','2030-08-04');await page.click('#btn-save-draft-settings');await asked();
    assert.equal(await page.locator('#modal-trip-dates .companion-muted').count(),0,'그대로 두어도 맞는 기간이면 겁주지 않는다');await page.click('#trip-dates-keep');
    await page.waitForFunction(()=>getActiveTrip().startDate==='2030-07-31');assert.deepEqual((await read()).days,original);assert.equal(await page.locator('.trip-dates-notice').count(),0);
    await open(fixture('short'));await openStudio('2030-09-10','2030-09-11');await page.click('#btn-save-draft-settings');await page.waitForFunction(()=>getActiveTrip().startDate==='2030-09-10');
    const value=await read();assert.deepEqual([value.period,value.days],[['2030-09-10','2030-09-11'],moved]);
  });

  await check('이미 어긋난 여행은 저절로 고치지 않고 어느 쪽에 맞출지 묻는다',async()=>{
    const broken=id=>fixture(id,{...recorded(),startDate:'2030-09-10',endDate:'2030-09-13'});
    await open(broken('fix'));const before=await read();const notice=page.locator('#tab-content-plan .trip-dates-notice');
    assert.match(await notice.textContent(),/여행 기간은 9\.10–9\.13, 하루 일정은 8\.1–8\.4/);assert.deepEqual(before.days,original);await shot('notice');
    await notice.getByRole('button',{name:'하루 일정을 9.10에 맞추기'}).click();await page.waitForFunction(()=>getActiveTrip().days[0].date==='2030-09-10');assert.deepEqual((await read()).days,moved);assert.equal(await notice.count(),0);
    assert.equal(await page.evaluate(()=>getActiveTrip().momentEntries[0].date),'2030-08-01');
    await page.click('#undo-bar-action');await page.waitForFunction(()=>getActiveTrip().days[0].date==='2030-08-01');assert.equal(await notice.count(),1);
    await page.evaluate(()=>switchTab('today'));const today=page.locator('#tab-content-today .trip-dates-notice');await today.getByRole('button',{name:'여행 기간을 8.1–8.4에 맞추기'}).click();
    await page.waitForFunction(()=>getActiveTrip().startDate==='2030-08-01');assert.deepEqual((await read()).period,['2030-08-01','2030-08-04']);assert.equal(await today.count(),0);
    await open(broken('keep'));await page.locator('#tab-content-plan .trip-dates-notice').getByRole('button',{name:'그대로 두기'}).click();await page.waitForFunction(()=>!!getActiveTrip().dateMismatchKept);
    assert.equal(await notice.count(),0);await boot();await page.evaluate(()=>{openTripWorkspace('keep');switchTab('plan');});await page.waitForTimeout(60);assert.equal(await notice.count(),0,'다시 열어도 묻지 않는다');
    await page.evaluate(()=>commitTrip('keep',t=>{t.endDate='2030-09-14';}));await page.evaluate(()=>renderActiveTripWorkspace());assert.equal(await notice.count(),1,'날짜가 또 바뀌면 다시 묻는다');
  });

  await check('저장에 실패하면 날짜도 안내도 그대로 둔다',async()=>{
    await open(fixture('fail',{startDate:'2030-09-10',endDate:'2030-09-13'}));const before=await read();
    await page.evaluate(()=>{window.__set=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k==='st_trips_v2')throw new DOMException('가상 용량 부족','QuotaExceededError');return window.__set.call(this,k,v);};});
    await page.locator('#tab-content-plan .trip-dates-notice button').first().click();await page.waitForTimeout(200);assert.deepEqual(await read(),before);assert.equal(await page.locator('#tab-content-plan .trip-dates-notice').count(),1);
    await page.evaluate(()=>{Storage.prototype.setItem=window.__set;});
  });

  await check('거점에서 날짜를 고치면 여행 기간이 따라간다',async()=>{
    await open(fixture('block'));await page.locator('#tab-content-plan button:visible').filter({hasText:'큰 계획 편집'}).first().click();await page.waitForTimeout(400);
    await page.fill('#plan-block-edit-start-date','2030-09-10');await page.fill('#plan-block-edit-end-date','2030-09-13');await page.locator('#modal-plan-block-edit button:visible').filter({hasText:/저장/}).first().click();
    await page.waitForFunction(()=>getActiveTrip().days[0].date==='2030-09-10');const value=await read();assert.deepEqual([value.period,value.days],[['2030-09-10','2030-09-13'],moved]);
    assert.equal(await page.evaluate(()=>SulsulTravel.TripAdapter.resolveTripStage(getActiveTrip(),new Date('2030-09-11T03:00:00Z'))),'ongoing');assert.equal(await page.locator('.trip-dates-notice').count(),0);
  });

  await check('버킷리스트에 날짜를 넣으면 예정 여행이 된다',async()=>{
    const wish=fixture('wish',{startDate:'',endDate:'',isBucketlist:true});wish.days.forEach((d,i)=>{d.date=`Day ${i+1}`;});await open(wish);await openStudio('2030-09-10','2030-09-13');await page.click('#btn-save-draft-settings');
    await page.waitForFunction(()=>getActiveTrip().startDate==='2030-09-10');assert.deepEqual((await read()).days,moved);
    assert.equal(await page.evaluate(()=>SulsulTravel.TripAdapter.resolveTripStage(getActiveTrip(),new Date('2030-01-01T00:00:00Z'))),'planned');
    assert.doesNotMatch(await page.innerText('#ws-trip-sub-dday'),/버킷/);
  });

  await check('초안을 새로 만들 때도 하루 날짜를 옮기고, 묻는 창을 닫으면 만들지 않는다',async()=>{
    await open(fixture('draft',recorded()));await openStudio('2030-09-10','2030-09-13');await page.evaluate(()=>{const r=document.querySelector('input[name="draft-studio-engine"][value="smart_local"]');r.checked=true;});
    await page.click('#btn-generate-ai-itinerary');await asked();await page.waitForTimeout(400);
    await page.locator('#modal-trip-dates .activity-sheet-header button').click();await page.waitForFunction(()=>!document.getElementById('btn-generate-ai-itinerary').disabled);assert.deepEqual((await read()).period,['2030-08-01','2030-08-04']);
    await page.click('#btn-generate-ai-itinerary');await asked();await page.click('#trip-dates-move');
    await page.waitForFunction(()=>document.getElementById('modal-ai-trip').classList.contains('sheet-closed'));assert.deepEqual((await read()).days,moved);
    assert.equal(await page.evaluate(()=>document.getElementById('undo-bar')?.hidden!==false),true,'초안을 만드는 중에는 되돌리기를 보이지 않는다');
    await page.evaluate(()=>{for(const m of document.querySelectorAll('.sheet-container:not(.sheet-closed)'))closeModal(m.id,true);});
  });

  await check('예제 여행에는 안내가 없고, 좁은 화면에서 안내와 창이 넘치지 않는다',async()=>{
    await page.evaluate(async()=>{State.trips=await TripRepository.saveAll([]);await addDemoTrip();openTripWorkspace(State.trips[0].id);switchTab('plan');});assert.equal(await page.locator('.trip-dates-notice').count(),0);
    await page.setViewportSize({width:320,height:640});
    for(const theme of ['modern','deepblack']){
      await page.evaluate(t=>SulsulTravel.SettingsUI.setTheme(t),theme);await open(fixture('small',{...recorded(),startDate:'2030-12-30',endDate:'2031-01-02'}));
      const notice=await page.evaluate(()=>{const n=document.querySelector('#tab-content-plan .trip-dates-notice');return {overflow:document.documentElement.scrollWidth>innerWidth,inside:n.scrollWidth<=n.clientWidth,small:[...n.querySelectorAll('button')].filter(b=>b.getBoundingClientRect().height<44).length,text:n.innerText};});
      assert.deepEqual({...notice,text:/2030\.12\.30–2031\.1\.2/.test(notice.text)},{overflow:false,inside:true,small:0,text:true});await shot(`notice-320-${theme}`);
      await openStudio('2031-02-01','2031-02-04');await page.click('#btn-save-draft-settings');await asked();
      const box=await page.evaluate(()=>{const s=document.querySelector('#modal-trip-dates .sheet-box'),r=s.getBoundingClientRect();return {inside:r.left>=0&&r.right<=innerWidth&&r.bottom<=innerHeight&&s.scrollWidth<=s.clientWidth,small:[...s.querySelectorAll('button')].filter(b=>b.getBoundingClientRect().height<44).length};});
      assert.deepEqual(box,{inside:true,small:0});await shot(`ask-320-${theme}`);await page.waitForTimeout(400);await page.keyboard.press('Escape');
    }
  });

  assert.deepEqual(errors,[]);console.log(JSON.stringify({passed:true,checks:results}));
}catch(error){console.error(error);console.log(JSON.stringify({passed:false,done:results,errors,error:String(error.message||error).slice(0,600)}));process.exitCode=1;}
finally{await browser.close();server.close();}})();
