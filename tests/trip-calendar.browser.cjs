/* 일정을 달력 파일로 받기(SulsulTravel.TripCalendarUI)를 실제 버튼으로 검사한다 (v2.8.6).
 * 가상 주소(travel.test)에서 앱 파일만 내려주고 다른 외부 요청은 막는다. 사용자 데이터를 쓰지 않는다.
 * - 여행 도구 메뉴와 공유 창에서 연다. 어느 시각으로 넣는지, 무엇을 넣는지 보여 준 뒤 파일을 만든다.
 * - 메모는 고를 때만 넣고 창을 다시 열면 꺼져 있다. 시간대를 모르는 일정과 날짜가 없는 일정은 수를 알린다. */
const {chromium}=require('./helpers/playwright.cjs');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const types={'.html':'text/html','.js':'application/javascript','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml','.woff2':'font/woff2'};
const trip=(id,countries,days)=>({id,title:'가상/여행 '+id,startDate:'2030-08-01',endDate:`2030-08-0${days.length}`,durationDays:days.length,countries,cities:[],currency:'EUR',status:'upcoming',
  days:days.map(([city,...spots],d)=>({id:`${id}-d${d}`,dayNum:d+1,date:`2030-08-0${d+1}`,city,title:`${city} · Day ${d+1}`,spots:spots.map(([time,title,desc],s)=>({id:`${id}-s${d}-${s}`,time,title,desc,cat:'tour',completed:false,fixed:false}))})),
  checklist:[],expenses:[],journals:{}});
(async()=>{const browser=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{})});const result={};
try{
  // 휴대폰 시간대가 달라도 파일은 여행지 시각이어야 한다.
  const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block',timezoneId:'America/New_York',acceptDownloads:true}),page=await context.newPage(),errors=[],dialogs=[];
  await context.route('**/*',route=>{const u=new URL(route.request().url());if(u.hostname!=='travel.test')return route.abort();
    const file=path.resolve(root,'.'+u.pathname.replace(/\/$/,'/index.html'));if(!file.startsWith(root+path.sep))return route.fulfill({status:403,body:''});
    fs.readFile(file,(e,b)=>e?route.fulfill({status:404,body:''}):route.fulfill({status:200,contentType:types[path.extname(file)]||'application/octet-stream',body:b}));});
  page.setDefaultTimeout(8000);
  page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&!/Failed to load resource/.test(m.text()))errors.push(m.text());});
  page.on('dialog',d=>{dialogs.push(d.message());return d.accept();});
  await page.addInitScript(()=>{window.__shared=[];window.__files=true;
    Object.defineProperty(navigator,'canShare',{configurable:true,value:data=>window.__files&&!!data.files});
    Object.defineProperty(navigator,'share',{configurable:true,writable:true,value:async data=>{if(window.__shareError)throw new DOMException('x',window.__shareError);window.__shared.push([data.files[0].name,data.files[0].type,await data.files[0].text()]);}});});
  await page.goto('https://travel.test/',{waitUntil:'networkidle'});await page.waitForFunction(()=>window.SulsulShell?.started);
  await page.addStyleTag({content:'*,*::before,*::after{transition:none!important;animation:none!important}'});
  await page.evaluate(async list=>{State.trips=await TripRepository.saveAll(list);State.activeTripId='a';switchView('workspace');switchTab('plan');},
    [trip('a',['스페인'],[['바르셀로나',['09:00~11:00','성당','예약 A1'],['','<i>산책</i>'],['12:00','취소한 곳']],['이름 모를 마을',['10:00','장터']]]),trip('b',['미국'],[['이름 모를 마을',['10:00','장터']]]),trip('c',['스페인'],[['바르셀로나']])]);
  await page.evaluate(()=>{const s=State.trips.find(t=>t.id==='a').days[0].spots[2];s.cancelled=true;});
  const modal=page.locator('#modal-trip-calendar'),zones=()=>page.evaluate(()=>[...document.querySelectorAll('#calendar-zones li')].map(e=>e.textContent)),count=()=>page.textContent('#calendar-count');
  const close=async()=>{await page.waitForTimeout(400);await modal.locator('header button').click();await page.waitForFunction(()=>document.getElementById('modal-trip-calendar').classList.contains('sheet-closed'));};
  const save=async()=>{const [file]=await Promise.all([page.waitForEvent('download'),page.click('#calendar-download')]);return [file.suggestedFilename(),fs.readFileSync(await file.path(),'utf8').replace(/\r\n /g,'').split('\r\n')];};

  // 1) 여행 도구 메뉴에서 연다. 시각 기준과 넣을 일정을 보여 준다.
  await page.click('details.travel-tools > summary');await page.locator('[data-on-click="tripCalendar.open"]:visible').first().click();
  assert.deepEqual(await zones(),['중부유럽 하계 표준시 · 한국보다 7시간 느림 · 일정 2개']);assert.equal(await count(),'넣을 일정 3개 보기');
  await page.click('#calendar-count');result.list=await page.evaluate(()=>[...document.querySelectorAll('#calendar-list li')].map(e=>e.textContent));
  assert.deepEqual(result.list,['8월 1일(목) 09:00~11:00 성당','8월 1일(목) 하루 종일 <i>산책</i>','8월 2일(금) 10:00 장터']);

  // 2) 내려받기: 여행지 시각을 UTC로 적고 메모는 뺀다. 파일 이름에 쓸 수 없는 글자는 뺀다.
  const [name,rows]=await save();assert.equal(name,'가상 여행 a.ics');
  assert.ok(rows.includes('DTSTART:20300801T070000Z')&&rows.includes('DTEND:20300801T090000Z')&&rows.includes('DTSTART;VALUE=DATE:20300801'),rows.join('\n'));
  assert.ok(!rows.join().includes('예약 A1')&&!rows.join().includes('취소한 곳'));assert.match(await page.textContent('#calendar-feedback'),/일정 3개를 담은 달력 파일/);
  await page.check('#calendar-notes');await page.uncheck('#calendar-untimed');assert.equal(await count(),'넣을 일정 2개 보기');assert.ok((await save())[1].includes('DESCRIPTION:예약 A1'));
  await page.selectOption('#calendar-zone','plain');assert.match((await zones())[0],/시간대를 적지 않습니다/);assert.ok((await save())[1].includes('DTSTART:20300801T090000'));

  // 3) 다른 앱으로 보내기. 닫으면 조용히 끝나고, 막히면 내려받는다.
  await page.click('#calendar-send');await page.waitForFunction(()=>window.__shared.length===1);
  assert.deepEqual(await page.evaluate(()=>[window.__shared[0][0],window.__shared[0][1],window.__shared[0][2].startsWith('BEGIN:VCALENDAR')]),['가상 여행 a.ics','text/calendar',true]);
  await page.evaluate(()=>{window.__shareError='AbortError';});await page.click('#calendar-send');await page.waitForTimeout(150);assert.match(await page.textContent('#calendar-feedback'),/보냈습니다/);
  await page.evaluate(()=>{window.__shareError='NotAllowedError';});await Promise.all([page.waitForEvent('download'),page.click('#calendar-send')]);
  await close();

  // 4) 공유 창에서도 연다. 고른 것은 기억하지 않는다. 파일을 보낼 수 없는 브라우저면 보내기 버튼이 없다.
  await page.evaluate(()=>{window.__files=false;SulsulTravel.TripShare.open();});
  if(await page.locator('[data-on-click="tripCalendar.open"]:visible').count())await page.locator('[data-on-click="tripCalendar.open"]:visible').first().click();else throw new Error('공유 창에 달력 버튼이 없다');
  assert.deepEqual(await page.evaluate(()=>['calendar-untimed','calendar-notes'].map(id=>document.getElementById(id).checked)),[true,false]);assert.equal(await page.inputValue('#calendar-zone'),'place');
  assert.equal(await page.locator('#calendar-send').isVisible(),false);await close();

  // 5) 시간대를 모르는 여행과 빈 여행은 이유를 알린다.
  await page.evaluate(()=>{State.activeTripId='b';switchView('workspace');SulsulTravel.TripCalendarUI.open();});assert.deepEqual(await zones(),['여행지의 시간대를 몰라 적힌 시각 그대로 넣는 일정 1개']);await close();
  await page.evaluate(()=>{State.activeTripId='c';switchView('workspace');SulsulTravel.TripCalendarUI.open();});assert.match(await page.textContent('#calendar-feedback'),/넣을 일정이 없습니다/);assert.equal(await page.isDisabled('#calendar-download'),true);await close();
  await page.evaluate(()=>{const t=State.trips.find(t=>t.id==='a');t.days[1].date='';State.activeTripId='a';switchView('workspace');SulsulTravel.TripCalendarUI.open();});assert.match(await page.textContent('#calendar-feedback'),/날짜가 없는 일정 1개는 뺐습니다/);

  // 6) 좁은 화면
  result.narrow=[];await page.click('#calendar-count');
  for(const width of [320,390]){await page.setViewportSize({width,height:740});await page.waitForTimeout(100);
    result.narrow.push(await page.evaluate(()=>[...document.querySelectorAll('#modal-trip-calendar :is(button,select,summary,label.trip-text-check)')].filter(e=>{const r=e.getBoundingClientRect();return e.offsetParent&&(r.height<43.5||r.right>innerWidth+0.5||r.left<-0.5);}).map(e=>e.id||e.className)));}
  assert.deepEqual(result.narrow,[[],[]]);
  assert.deepEqual(dialogs,[]);assert.deepEqual(errors,[]);console.log(JSON.stringify(result));
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exit(1);});
