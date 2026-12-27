/* 일정을 글로 보내기(SulsulTravel.TripTextUI)와 길이를 줄인 여행 사본 링크(SulsulTravel.ShareLink)를 실제 버튼으로 검사한다 (v2.8.4).
 * 가상 주소(travel.test)에서 앱 파일만 내려주고 다른 외부 요청은 막는다. 사용자 데이터를 쓰지 않는다.
 * - 오늘 화면에서 열면 보고 있는 하루, 공유 창에서 열면 전체 일정이 글로 나온다. 메모와 비용은 창을 열 때마다 꺼져 있다.
 * - 공유 창이 있으면 '보내기', 복사가 막히면 글을 골라 두어 손으로 복사할 수 있다.
 * - v2.8.3에서 5일×4곳 여행은 링크가 2,000자를 넘어 파일로만 보낼 수 있었다. 이제 링크로 보내고 받는 쪽에서 그대로 열린다.
 * - 줄여도 긴 여행은 설명·메모·팁을 뺀 링크를 권한다. 잘린 링크는 여행을 만들지 않고 이유를 알린다.
 * - 메신저에 보일 앱 소개(og)에는 여행 내용이 없고 그림 파일이 배포 목록에 있다. */
const {chromium}=require('./helpers/playwright.cjs');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const types={'.html':'text/html','.js':'application/javascript','.mjs':'application/javascript','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml'};
const NOTES=['오전 일찍 가면 줄이 짧고 사진 찍기 좋은 시간대입니다.','현지인이 많이 찾는 식당으로 대표 메뉴를 나눠 먹기 좋습니다.','해 질 무렵에 도착하면 야경까지 이어서 볼 수 있습니다.','실내라서 비가 와도 일정에 지장이 없습니다.'];
const word=(d,s)=>['오사카성','구로몬','도톤보리','신세카이','우메다','난바','덴노지','나카노시마'][(d*3+s)%8]+['천수각','시장','산책','전망대','서점','공원'][(d+s*5)%6]+(d*8+s);
const trip=(id,days,perDay,long=false)=>({id,title:'가상 오사카 '+id,startDate:'2030-08-01',endDate:`2030-08-0${days}`,durationDays:days,countries:['일본'],cities:['오사카'],currency:'JPY',timeZone:'Asia/Bangkok',revision:0,
  days:Array.from({length:days},(_,d)=>({id:`${id}-d${d}`,dayNum:d+1,date:`2030-08-0${d+1}`,city:'오사카',title:`오사카 · Day ${d+1}`,planBlockId:'b1',
    spots:Array.from({length:perDay},(_,s)=>({id:`${id}-s${d}-${s}`,time:`${String(9+s).padStart(2,'0')}:00`,title:word(d,s),cat:'tour',completed:false,fixed:false,
      desc:long?`${NOTES[(d+s)%4]} ${NOTES[(d*3+s*5+1)%4]} ${word(s,d)} 쪽 입구 ${(d*97+s*131)%900+100}번`:NOTES[(d+s)%4],...(long?{tip:`${word(d+3,s+1)} 근처 ${(d*61+s*47)%80+10}분 거리`}:{})}))})),
  planBlockMeta:{b1:{title:'난바',lodging:'가상 호텔 1203호'}},checklist:[],expenses:[],journals:{}});
(async()=>{const browser=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{})});const result={};
try{
  const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'}),page=await context.newPage(),errors=[],dialogs=[];
  await context.route('**/*',route=>{const u=new URL(route.request().url());if(u.hostname!=='travel.test')return route.abort();
    const file=path.resolve(root,'.'+u.pathname.replace(/\/$/,'/index.html'));if(!file.startsWith(root+path.sep))return route.fulfill({status:403,body:''});
    fs.readFile(file,(e,b)=>e?route.fulfill({status:404,body:''}):route.fulfill({status:200,contentType:types[path.extname(file)]||'application/octet-stream',body:b}));});
  page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&!/Failed to load resource/.test(m.text()))errors.push(m.text());});
  page.on('dialog',d=>{dialogs.push(d.message());d.accept();});
  // 공유 창과 클립보드는 가짜로 바꿔 무엇이 나가는지 본다.
  await page.addInitScript(()=>{window.__shared=[];window.__copied=[];window.__clip='ok';
    Object.defineProperty(navigator,'share',{configurable:true,writable:true,value:async data=>{if(window.__shareError)throw new DOMException('x',window.__shareError);window.__shared.push(data);}});
    Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async v=>{if(window.__clip!=='ok')throw new DOMException('x','NotAllowedError');window.__copied.push(v);}}});});
  const boot=async url=>{await page.goto('about:blank');await page.goto(url,{waitUntil:'networkidle'});await page.waitForFunction(()=>window.SulsulShell?.started);
    await page.addStyleTag({content:'*,*::before,*::after{transition:none!important;animation:none!important}'});await page.waitForTimeout(200);};
  await boot('https://travel.test/');
  await page.evaluate(async list=>{list[0].days[1].spots[1].cancelled=true;list[0].days[1].spots[0].cost='약 1,500엔';State.trips=await TripRepository.saveAll(list);State.activeTripId='a';switchView('workspace');},[trip('a',3,3),trip('b',5,4),trip('c',7,8,true)]);
  const modal=page.locator('#modal-trip-text'),preview=()=>page.inputValue('#trip-text-preview'),note=()=>page.textContent('#trip-text-feedback');
  const act=name=>modal.locator(`[data-on-click="tripText.${name}"]`);
  const closeText=async()=>{await page.waitForTimeout(400);await modal.locator('.sheet-x').click();await page.waitForFunction(()=>document.getElementById('modal-trip-text').classList.contains('sheet-closed'));};

  // 1) 오늘 화면: 보고 있는 하루가 글로 나온다.
  await page.evaluate(()=>switchTab('today'));await page.locator('#today-overview-container .companion-day-picker button, #today-overview-container [data-on-click*="ay"]',{hasText:'DAY 2'}).first().click();
  await page.locator('#today-overview-container [data-on-click="tripText.open"]').click();await page.waitForFunction(()=>!document.getElementById('modal-trip-text').classList.contains('sheet-closed'));
  const [first,,third]=[0,1,2].map(s=>word(1,s));
  assert.equal(await preview(),`[가상 오사카 a]\n2일차 8월 2일(금) 오사카\n09:00 ${first}\n11:00 ${third}\n\n시각은 현지 기준입니다.`);
  result.today={range:await page.inputValue('#trip-text-range'),count:await page.textContent('#trip-text-count'),memo:await page.isChecked('#trip-text-memo'),cost:await page.isChecked('#trip-text-cost')};
  assert.equal(result.today.range,'1');assert.match(result.today.count,/일정 2개, \d+자입니다\. 취소하거나 보류한 일정 1개는 뺐습니다/);assert.deepEqual([result.today.memo,result.today.cost],[false,false]);

  // 2) 메모·비용은 고를 때만. 넣을 것이 없으면 고를 수 없다.
  await modal.locator('label',{hasText:'메모·팁·숙소도 넣기'}).click();assert.match(await preview(),/ {2}- /);assert.match(await preview(),/숙소: 가상 호텔 1203호/);assert.doesNotMatch(await preview(),/1,500엔/);
  await modal.locator('label',{hasText:'예상 비용도 넣기'}).click();assert.match(await preview(),/예상 비용 약 1,500엔/);
  await page.selectOption('#trip-text-range','0');assert.equal(await page.isDisabled('#trip-text-cost'),true);assert.equal(await page.isChecked('#trip-text-cost'),false);assert.match(await page.textContent('#trip-text-cost-help'),/적어 둔 비용이 없습니다/);
  await page.selectOption('#trip-text-range','all');assert.match(await preview(),/2030년 8월 1일\(목\) ~ 8월 3일\(토\) · 3일 일정/);assert.match(await preview(),/3일차 8월 3일\(토\)/);

  // 3) 보내기: 보이는 글 그대로 공유 창으로. 취소하면 아무것도 하지 않고, 공유가 막히면 복사한다.
  await act('send').click();await page.waitForFunction(()=>window.__shared.length===1);
  assert.deepEqual(await page.evaluate(()=>window.__shared[0]),{text:await preview()});assert.match(await note(),/공유 창으로/);
  await page.evaluate(()=>{window.__shareError='AbortError';});await act('send').click();await page.waitForTimeout(100);assert.equal(await page.evaluate(()=>window.__copied.length),0);
  await page.evaluate(()=>{window.__shareError='NotAllowedError';});await act('send').click();await page.waitForFunction(()=>window.__copied.length===1);assert.equal(await page.evaluate(()=>window.__copied[0]),await preview());assert.match(await note(),/글을 복사했습니다/);
  // 복사까지 막히면 글을 골라 둔다.
  await page.evaluate(()=>{window.__clip='blocked';});await act('copy').click();await page.waitForFunction(()=>/자동 복사가 막혔습니다/.test(document.getElementById('trip-text-feedback').textContent));
  result.manual=await page.evaluate(()=>{const t=document.getElementById('trip-text-preview');return document.activeElement===t&&t.selectionStart===0&&t.selectionEnd===t.value.length;});assert.equal(result.manual,true);
  await page.evaluate(()=>{window.__clip='ok';window.__shareError='';window.__copied=[];});await closeText();

  // 4) 공유 창에서 열면 전체 일정. 닫으면 공유 창으로 돌아온다. 메모 선택은 남지 않는다.
  await page.evaluate(()=>openShareModal());await page.waitForTimeout(400);await page.locator('#modal-share-room [data-on-click="tripText.open"]').click();await page.waitForTimeout(100);
  assert.deepEqual([await page.inputValue('#trip-text-range'),await page.isChecked('#trip-text-memo')],['all',false]);assert.doesNotMatch(await preview(),/1203호|1,500엔/);
  await closeText();assert.equal(await page.evaluate(()=>document.getElementById('modal-share-room').classList.contains('sheet-closed')),false);
  await page.evaluate(()=>closeModal('modal-share-room',true));
  // 공유 창이 없는 브라우저는 복사가 주된 버튼이다.
  await page.evaluate(()=>{navigator.share=undefined;SulsulTravel.TripTextUI.open(0);});await page.waitForTimeout(100);
  result.noShare={send:await act('send').count(),primary:await act('copy').evaluate(e=>e.classList.contains('companion-primary'))};assert.deepEqual(result.noShare,{send:0,primary:true});await closeText();

  // 5) 하루가 비었으면 보낼 일정이 없으므로 버튼을 두지 않는다.
  await page.evaluate(async()=>{await commitTrip('a',t=>{t.days[2].spots=[];});SulsulTravel.TodayView.selectDay(2);});await page.waitForTimeout(100);
  assert.equal(await page.locator('#today-overview-container [data-on-click="tripText.open"]').count(),0);

  // 6) 링크: 예전에는 길어서 못 보내던 5일×4곳을 보내고, 받는 쪽에서 그대로 열린다.
  const copyLink=async id=>{await page.evaluate(id=>{State.activeTripId=id;switchView('workspace');window.__copied=[];openShareModal();},id);await page.waitForTimeout(500);await page.locator('#modal-share-room [data-on-click="share.copyLink"]').click();await page.waitForTimeout(200);return page.evaluate(()=>({link:window.__copied[0]||'',message:document.getElementById('share-feedback').textContent,short:document.getElementById('share-short-link').hidden?'':document.getElementById('share-short-link').textContent}));};
  const small=await copyLink('a');assert.ok(small.link&&!small.link.includes('#share=Z.'),'짧은 여행은 예전 형식');assert.equal(small.short,'');await page.evaluate(()=>closeModal('modal-share-room',true));
  const five=await copyLink('b');const old=await page.evaluate(()=>LZString.compressToEncodedURIComponent(JSON.stringify(SulsulTravel.TripTransfer.create(getActiveTrip(),{},APP_VER))).length);
  result.five={old,now:five.link.length};assert.ok(old>2000,`예전 길이 ${old}`);assert.match(five.link,/#share=Z\.[\w-]+\.e$/);assert.ok(five.link.length<=2000);assert.match(five.message,/링크를 복사했습니다/);
  const source=await page.evaluate(()=>getActiveTrip().days.map(d=>d.spots.map(s=>[s.time,s.title,s.desc])));await page.evaluate(()=>closeModal('modal-share-room',true));

  // 7) 줄여도 긴 여행은 창을 열자마자 이유를 알리고 '링크 복사'를 끄며, 설명·메모·팁을 뺀 링크를 권한다. 그 링크에는 시간과 장소가 남는다.
  await page.evaluate(()=>{State.activeTripId='c';switchView('workspace');window.__copied=[];openShareModal();});
  await page.waitForFunction(()=>document.getElementById('share-copy-link').disabled);
  const long=await page.evaluate(()=>({note:document.getElementById('share-link-note').hidden?'':document.getElementById('share-link-note').textContent,short:document.getElementById('share-short-link').hidden?'':document.getElementById('share-short-link').textContent}));
  assert.match(long.note,/링크에 담기에 길어요.*설명·메모·팁을 빼면/);assert.match(long.short,/설명·메모·팁을 뺀 링크 복사 \([\d,]+자\)/);
  await page.locator('#share-short-link').click();await page.waitForFunction(()=>window.__copied.length===1);const brief=await page.evaluate(()=>window.__copied[0]);
  result.long={note:long.note,short:brief.length};assert.ok(brief.length<=2000);assert.match(await page.textContent('#share-feedback'),/설명·메모·팁은 뺐습니다/);
  // 메모 빼기를 고르면 짧은 여행의 링크와 파일에서도 뺀다(v2.8.8). 다시 열면 풀려 있다.
  await page.evaluate(()=>closeModal('modal-share-room',true));await page.evaluate(()=>{State.activeTripId='a';window.__copied=[];openShareModal();});await page.waitForTimeout(300);await page.check('#share-without-notes');await page.waitForTimeout(150);
  await page.locator('#modal-share-room [data-on-click="share.copyLink"]').click();await page.waitForFunction(()=>window.__copied.length===1);assert.match(await page.textContent('#share-feedback'),/설명·메모·팁은 뺐습니다/);
  const noNotes=await page.evaluate(async()=>await SulsulTravel.ShareLink.unpack(window.__copied[0].split('#share=')[1]));assert.equal(JSON.parse(noNotes).brief,true);assert.equal(JSON.parse(noNotes).trip.days.some(d=>d.spots.some(s=>s.memo||s.desc||s.tip)),false);assert.match(noNotes,/가상 호텔/);
  await page.evaluate(()=>closeModal('modal-share-room',true));await page.evaluate(()=>openShareModal());await page.waitForTimeout(300);assert.equal(await page.isChecked('#share-without-notes'),false);await page.evaluate(()=>{State.activeTripId='c';});
  // 기록까지 고르면 링크로 권하지 않는다. 고친 여행은 새로 만든 링크로 나간다.
  await page.evaluate(()=>closeModal('modal-share-room',true));await page.evaluate(()=>commitTrip('b',t=>{t.days[0].spots[0].title='방금 고친 가상 장소';}));
  const edited=await copyLink('b');assert.notEqual(edited.link,five.link);
  await page.evaluate(()=>{getActiveTrip().days[0].spots[0].title='창을 연 뒤 고친 가상 장소';window.__copied=[];});await page.locator('#modal-share-room [data-on-click="share.copyLink"]').click();await page.waitForFunction(()=>window.__copied.length===1);
  const late=await page.evaluate(async()=>JSON.parse(await SulsulTravel.ShareLink.unpack(window.__copied[0].split('#share=')[1])).trip.days[0].spots[0].title);assert.equal(late,'창을 연 뒤 고친 가상 장소');

  // 8) 받는 쪽: 두 링크를 새로 열면 동의를 받은 뒤 들어온다. 잘린 링크는 여행을 만들지 않는다.
  // 같은 여행을 가진 기기에서는 바뀐 곳을 견주는 창이 열리므로(share-update 검사), 보낸 여행이 없는 기기로 만든다.
  await page.evaluate(async()=>{State.trips=await TripRepository.saveAll(State.trips.map(t=>t.id==='a'?t:{...t,id:'own-'+t.id}));State.activeTripId='a';});
  const count=()=>page.evaluate(()=>State.trips.length);dialogs.length=0;
  await boot(five.link);assert.equal(await count(),4);assert.match(dialogs[0],/공유 당시의 여행 사본/);
  result.received=await page.evaluate(()=>({title:getActiveTrip().title,spots:getActiveTrip().days.map(d=>d.spots.map(s=>[s.time,s.title,s.desc])),hash:location.hash}));
  assert.deepEqual(result.received,{title:'가상 오사카 b (공유받음)',spots:source,hash:''});
  await boot(brief);assert.equal(await count(),5);
  result.brief=await page.evaluate(()=>{const s=getActiveTrip().days.flatMap(d=>d.spots);return {days:getActiveTrip().days.length,spots:s.length,timed:s.every(x=>x.time&&x.title),notes:s.some(x=>x.desc||x.tip||x.memo)};});assert.deepEqual(result.brief,{days:7,spots:56,timed:true,notes:false});
  await page.evaluate(()=>switchTab('today'));assert.ok(await page.locator('#today-overview-container .companion-spot').count());
  await boot(five.link.slice(0,-30));assert.equal(await count(),5);assert.match(await page.textContent('#share-feedback'),/잘렸거나 손상되었습니다/);
  delete result.received.spots;

  // 9) 좁은 화면에서도 넘치지 않고 누를 곳이 44px 이상이다.
  await boot('https://travel.test/');result.narrow=[];
  for(const width of [320,390]){await page.setViewportSize({width,height:740});await page.evaluate(()=>{State.activeTripId='a';switchView('workspace');switchTab('today');SulsulTravel.TripTextUI.open(0);});await page.waitForTimeout(150);
    result.narrow.push(await page.evaluate(()=>{const m=document.getElementById('modal-trip-text'),box=m.querySelector('.sheet-box').getBoundingClientRect();
      const small=[...m.querySelectorAll('button,select,label.ui-check')].filter(e=>{const r=e.getBoundingClientRect();return r.height<44||r.right>innerWidth+0.5||r.left<-0.5;}).map(e=>e.textContent.trim().slice(0,20));
      const title=document.querySelector('#today-overview-container [data-on-click="tripText.open"]').closest('.companion-section-title');return {small,over:box.right>innerWidth+0.5,title:title.scrollWidth<=title.clientWidth+1,page:document.documentElement.scrollWidth<=innerWidth};}));
    await closeText();}
  assert.deepEqual(result.narrow,[{small:[],over:false,title:true,page:true},{small:[],over:false,title:true,page:true}]);

  // 10) 메신저에 보일 앱 소개
  const og=await page.evaluate(()=>Object.fromEntries([...document.querySelectorAll('meta[property^="og:"]')].map(m=>[m.getAttribute('property'),m.content])));
  assert.match(og['og:title'],/술술트래블/);assert.ok(og['og:description']);assert.match(og['og:image'],/^https:\/\/sulsul-travel\.vercel\.app\/[\w-]+\.jpg$/);
  const image=path.basename(og['og:image']);assert.ok(require('../tools/build-public.cjs').files.includes(image),'그림이 배포 목록에 있다');
  const bytes=fs.readFileSync(path.join(root,image));assert.ok(bytes.length<300000);
  result.og=await page.evaluate(async name=>{const i=new Image();i.src='/'+name;await i.decode();return [i.naturalWidth,i.naturalHeight];},image);assert.deepEqual(result.og,[Number(og['og:image:width']),Number(og['og:image:height'])]);
  assert.deepEqual(errors,[]);console.log(JSON.stringify(result));
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exit(1);});
