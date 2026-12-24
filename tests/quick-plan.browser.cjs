/* 계획을 빨리 채우는 길을 실제 버튼으로 검사한다 (v2.8.6): 여러 줄 붙여넣기, 저장하고 계속 추가, 시간이 겹친다는 표시.
 * 가상 주소(travel.test)에서 앱 파일만 내려주고 다른 외부 요청은 막는다. 사용자 데이터를 쓰지 않는다.
 * - 붙여넣은 글은 확인 화면에서 고친 뒤에만 넣고, 한 번에 되돌린다. 여행에 없는 날은 고르기 전에 넣지 않는다.
 * - v2.8.5에서 09:00~11:00 옆에 09:30을 넣어도 아무 말이 없었다. 이제 알리되 저장은 막지 않는다.
 * - v2.8.5에서 일정을 저장할 때마다 창이 닫히고 펼쳐 둔 날이 접혔다. */
const {chromium}=require('./helpers/playwright.cjs');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const types={'.html':'text/html','.js':'application/javascript','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml','.woff2':'font/woff2'};
const trip=(id,days,spots)=>({id,title:'가상 오사카 '+id,startDate:'2030-08-01',endDate:`2030-08-0${days}`,durationDays:days,countries:['일본'],cities:['오사카'],currency:'JPY',timeZone:'Asia/Tokyo',status:'upcoming',
  days:Array.from({length:days},(_,d)=>({id:`${id}-d${d}`,dayNum:d+1,date:`2030-08-0${d+1}`,city:'오사카',title:`오사카 · Day ${d+1}`,spots:(spots[d]||[]).map(([time,title],s)=>({id:`${id}-s${d}-${s}`,time,title,cat:'tour',completed:false,fixed:false}))})),
  checklist:[],expenses:[],journals:{}});
const TEXT='[오사카 메모]\n1일차\n14:00 간사이 공항 도착\n- 도톤보리 산책\n- 비 오면 실내\n1시 점심 스시\n8월 2일\n09:30 해유관\n   · 표는 앱에 있음\n8월 9일\n10:00 <b>귀국</b> 준비';
(async()=>{const browser=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{})});const result={};
try{
  const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'}),page=await context.newPage(),errors=[],dialogs=[],outside=[];
  await context.route('**/*',route=>{const u=new URL(route.request().url());if(u.hostname!=='travel.test'){outside.push(u.hostname);return route.abort();}
    const file=path.resolve(root,'.'+u.pathname.replace(/\/$/,'/index.html'));if(!file.startsWith(root+path.sep))return route.fulfill({status:403,body:''});
    fs.readFile(file,(e,b)=>e?route.fulfill({status:404,body:''}):route.fulfill({status:200,contentType:types[path.extname(file)]||'application/octet-stream',body:b}));});
  page.setDefaultTimeout(8000);
  page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&!/Failed to load resource/.test(m.text()))errors.push(m.text());});
  let answer=true;page.on('dialog',d=>{dialogs.push(d.message());return answer?d.accept():d.dismiss();});
  await page.goto('https://travel.test/',{waitUntil:'networkidle'});await page.waitForFunction(()=>window.SulsulShell?.started);
  await page.addStyleTag({content:'*,*::before,*::after{transition:none!important;animation:none!important}'});
  await page.evaluate(async list=>{State.trips=await TripRepository.saveAll(list);State.activeTripId='a';switchView('workspace');switchTab('plan');SulsulTravel.PlanBlocks.switchSubTab('timeline');},
    [trip('a',4,[[['10:00','성터'],['15:00','공원']],[['09:00~11:00','오사카성']]]),trip('empty',2,[])]);
  const day=index=>page.evaluate(i=>getActiveTrip().days[i].spots.filter(SulsulTravel.LiveItinerary.active).map(s=>`${s.time||'-'} ${s.title}`),index);
  const closed=id=>page.evaluate(i=>document.getElementById(i).classList.contains('sheet-closed'),id);
  const paste=page.locator('#modal-itinerary-paste'),act=name=>paste.locator(`[data-on-click="itineraryPaste.${name}"]`);
  const badges=()=>page.evaluate(()=>[...document.querySelectorAll('#days-accordion-container .timeline-day')].map(d=>!!d.querySelector('.schedule-overlap-badge')));
  assert.deepEqual(await badges(),[false,false,false,false]);

  // 1) 나누기: 빈 글은 막고, 날짜별로 나눠 확인 화면을 보인다. 아직 여행은 그대로다.
  await page.click('#btn-open-itinerary-paste');await act('split').click();assert.match(await page.textContent('#paste-feedback'),/붙여넣은 글이 없습니다/);
  assert.equal(await page.evaluate(()=>document.activeElement.id),'paste-text');
  await page.fill('#paste-text',TEXT);await act('split').click();
  const review=()=>page.evaluate(()=>[...document.querySelectorAll('.paste-group')].map(g=>[g.querySelector('select').value,...[...g.querySelectorAll('.paste-entry')].map(e=>`${e.querySelector('.paste-time').value||'-'} ${e.querySelector('.paste-title').value}`)]));
  assert.deepEqual(await review(),[['a-d0','14:00 간사이 공항 도착','- 도톤보리 산책','- 비 오면 실내','13:00 점심 스시'],['a-d1','09:30 해유관'],['','10:00 <b>귀국</b> 준비']]);
  assert.match(await page.textContent('#paste-summary'),/일정 6개를 찾았습니다/);assert.match(await paste.textContent(),/넣지 않는 줄 1개 보기/);assert.match(await paste.textContent(),/메모: 표는 앱에 있음/);
  assert.match(await paste.locator('.paste-hint').first().textContent(),/짐작한 시각/);
  assert.deepEqual(await day(0),['10:00 성터','15:00 공원'],'확인하기 전에는 넣지 않는다');

  // 2) 고치기: 앞 일정의 메모로 옮기고, 이름과 시각을 고친다. 고르지 않은 날과 틀린 시각은 이유를 알리고 막는다.
  await act('merge').nth(1).click();assert.deepEqual((await review())[0].slice(1),['14:00 간사이 공항 도착','- 도톤보리 산책','13:00 점심 스시']);
  await page.click('#paste-save');assert.match(await page.textContent('#paste-feedback'),/넣을 날을 고르지 않은/);assert.equal(await page.evaluate(()=>document.activeElement.id),'paste-group-2');
  await page.selectOption('#paste-group-2','a-d3');
  const first=paste.locator('.paste-time').first();await first.fill('두시');await page.click('#paste-save');assert.match(await page.textContent('#paste-feedback'),/09:30~10:00/);assert.equal(await first.getAttribute('aria-invalid'),'true');
  await first.fill('14:00~14:40');await paste.locator('.paste-title').nth(3).fill('');await page.click('#paste-save');assert.match(await page.textContent('#paste-feedback'),/이름이 빈/);await paste.locator('.paste-title').nth(3).fill('해유관');
  assert.equal((await day(0)).length,2);

  // 3) 넣기: 시간순 자리에 넣고 겹치는 수를 알린다. 넣은 날은 펼쳐 둔다.
  await page.click('#paste-save');await page.waitForFunction(()=>document.getElementById('modal-itinerary-paste').classList.contains('sheet-closed'));
  assert.deepEqual([await day(0),await day(1),await day(2),await day(3)],[['10:00 성터','13:00 점심 스시','14:00~14:40 간사이 공항 도착','- 도톤보리 산책','15:00 공원'],['09:00~11:00 오사카성','09:30 해유관'],[],['10:00 <b>귀국</b> 준비']]);
  assert.match(await page.textContent('#undo-bar'),/일정 5개를 넣었습니다\. 시간이 겹치는 일정이 1개 있습니다/);
  assert.equal(await page.evaluate(()=>getActiveTrip().days[0].spots.find(s=>s.title==='도톤보리 산책').desc),'비 오면 실내');
  assert.deepEqual(await badges(),[false,true,false,false]);
  result.overlap=await page.evaluate(()=>[...document.querySelectorAll('#day-body-1 .schedule-overlap')].map(e=>[e.textContent.trim(),e.offsetHeight>0]));
  assert.deepEqual(result.overlap,[['시간이 겹쳐요: 09:30 해유관',true],['시간이 겹쳐요: 09:00~11:00 오사카성',true]]);
  assert.equal(await page.evaluate(()=>document.querySelector('#days-accordion-container b')?.textContent==='귀국'),false,'붙여넣은 글은 글자로만 보인다');

  // 4) 한 번에 되돌린다. 저장소에도 남지 않는다.
  await page.locator('#undo-bar button',{hasText:'되돌리기'}).click();await page.waitForFunction(()=>getActiveTrip().days[0].spots.filter(SulsulTravel.LiveItinerary.active).length===2);
  assert.deepEqual([await day(0),await day(1),await day(3)],[['10:00 성터','15:00 공원'],['09:00~11:00 오사카성'],[]]);
  assert.equal(await page.evaluate(async()=>{const all=await TripRepository.loadAll();return (Array.isArray(all)?all:all.trips).find(t=>t.id==='a').days[3].spots.filter(SulsulTravel.LiveItinerary.active).length;}),0);

  // 5) 쓰던 글이 있으면 닫기 전에 묻는다.
  await page.click('#btn-open-itinerary-paste');await page.waitForTimeout(400);await page.fill('#paste-text','09:00 어딘가');answer=false;await paste.locator('header button').click();
  assert.equal(dialogs.length,1);assert.equal(await closed('modal-itinerary-paste'),false);assert.equal(await page.inputValue('#paste-text'),'09:00 어딘가');answer=true;await paste.locator('header button').click();assert.equal(await closed('modal-itinerary-paste'),true);

  // 6) 저장하고 계속 추가: 창이 닫히지 않고 적던 칸만 비운다. 날과 위치는 이어 간다.
  dialogs.length=0;await page.evaluate(()=>SulsulTravel.ScheduleTuning.openAddSpotToDay(2));await page.waitForTimeout(400);
  const add=async(time,title)=>{await page.fill('#spot-form-time',time);await page.fill('#spot-form-title',title);await page.click('#spot-form-next-btn');await page.waitForFunction(()=>document.getElementById('spot-form-title').value==='');};
  await add('11:00','둘째');await add('09:00','첫째');
  assert.equal(await closed('modal-spot'),false);assert.deepEqual(await page.evaluate(()=>[document.getElementById('spot-form-day').value,document.getElementById('spot-form-time').value,document.activeElement.id]),['2','','spot-form-title']);
  await page.selectOption('#spot-form-position','after');await page.selectOption('#spot-form-anchor',{index:0});await add('','하나 더');await add('','또 하나');
  assert.deepEqual(await day(2),['09:00 첫째','- 하나 더','- 또 하나','11:00 둘째'],'뒤에 넣던 중이면 방금 넣은 일정 뒤로 이어 간다');
  await page.click('#spot-form-next-btn');assert.equal((await day(2)).length,4,'빈 이름은 넣지 않는다');
  await page.selectOption('#spot-form-position','time');await page.fill('#spot-form-time','09:00');await page.fill('#spot-form-title','같은 시각');await page.click('#spot-form-submit-btn');await page.waitForFunction(()=>document.getElementById('modal-spot').classList.contains('sheet-closed'));
  assert.match(await page.textContent('#sulsul-global-toast'),/시간이 겹쳐요: 09:00 첫째/);assert.equal((await day(2)).length,5,'겹쳐도 저장한다');assert.equal((await badges())[2],true);
  assert.equal(await page.evaluate(()=>document.getElementById('day-body-2').classList.contains('hidden')),false,'넣은 날은 펼쳐 둔다');
  // 고칠 때는 이어서 추가하는 버튼이 없다.
  await page.evaluate(()=>SulsulTravel.ScheduleTuning.openEditSpotModal(2,0));await page.waitForTimeout(400);
  assert.deepEqual(await page.evaluate(()=>['spot-form-next-btn','spot-form-paste'].map(id=>document.getElementById(id).offsetHeight)),[0,0]);await page.evaluate(()=>closeModal('modal-spot',true));

  // 7) 빈 여행: 큰 계획에서 바로 붙여넣는다. '새 일정 추가' 창에서는 고른 날을 이어받는다.
  await page.evaluate(()=>{State.activeTripId='empty';switchView('workspace');switchTab('plan');});
  await page.getByRole('button',{name:'거점별 여정'}).click();
  await page.locator('.companion-intro-actions [data-on-click="itineraryPaste.open"]').click();await page.waitForTimeout(400);assert.equal(await page.inputValue('#paste-day'),'empty-d0');await paste.locator('header button').click();
  await page.evaluate(()=>SulsulTravel.ScheduleTuning.openAddSpotToDay(1));await page.waitForTimeout(400);await page.click('#spot-form-paste');await page.waitForTimeout(400);
  assert.deepEqual([await closed('modal-spot'),await closed('modal-itinerary-paste'),await page.inputValue('#paste-day')],[true,false,'empty-d1']);

  // 8) 좁은 화면에서도 넘치지 않고 누를 곳이 44px 이상이다.
  result.narrow=[];await page.fill('#paste-text',TEXT);await act('split').click();
  for(const width of [320,390]){await page.setViewportSize({width,height:740});await page.waitForTimeout(100);
    result.narrow.push(await page.evaluate(()=>[...document.querySelectorAll('#modal-itinerary-paste :is(button,select,input,summary)')].filter(e=>{const r=e.getBoundingClientRect();return r.height<43.5||r.right>innerWidth+0.5||r.left<-0.5;}).map(e=>e.className||e.id)));}
  assert.deepEqual(result.narrow,[[],[]]);
  await page.evaluate(()=>closeModal('modal-itinerary-paste',true));assert.deepEqual(dialogs,[]);
  assert.deepEqual(outside.filter(host=>!/fonts|cdn/.test(host)),[],'붙여넣은 글을 밖으로 보내지 않는다');
  assert.deepEqual(errors,[]);console.log(JSON.stringify(result));
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exit(1);});
