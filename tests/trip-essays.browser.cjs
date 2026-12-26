/* 여행 기록이 에세이가 되는 길(SulsulTravel.TripEssays·EssaySource)을 실제 버튼으로 검사한다 (v2.8.5).
 * 가상 주소(travel.test)에서 앱 파일만 내려주고 다른 외부 요청은 막는다. 사용자 데이터를 쓰지 않는다.
 * - v2.8.4까지는 순간 3개와 사진 3장을 남긴 날에 '에세이로 옮겨 쓰기'를 누르면 본문이 비고 사진이 0장이었다.
 * - 순간·일정 기록·하루 회고와 사진을 골라 옮기고 원래 기록은 그대로 둔다. 사진은 6장, 본문은 20,000자까지다.
 * - 쓰고 있는 에세이에 더 담을 수 있고, 기록 탭의 '이 여행의 에세이'와 홈 찾기에서 다시 찾는다.
 * - 여행 이야기(PDF·글 파일)에는 고른 에세이만 들어간다. 에세이 글을 공유 창이나 복사로 보낸다. */
const {chromium}=require('./helpers/playwright.cjs');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const types={'.html':'text/html','.js':'application/javascript','.mjs':'application/javascript','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.png':'image/png','.svg':'image/svg+xml'};
(async()=>{const browser=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{})});const result={};
try{
  const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block',acceptDownloads:true}),page=await context.newPage(),errors=[];page.setDefaultTimeout(6000);
  await context.route('**/*',route=>{const u=new URL(route.request().url());if(u.hostname!=='travel.test')return route.abort();
    const file=path.resolve(root,'.'+u.pathname.replace(/\/$/,'/index.html'));if(!file.startsWith(root+path.sep))return route.fulfill({status:403,body:''});
    fs.readFile(file,(e,b)=>e?route.fulfill({status:404,body:''}):route.fulfill({status:200,contentType:types[path.extname(file)]||'application/octet-stream',body:b}));});
  page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&!/Failed to load resource/.test(m.text()))errors.push(m.text());});page.on('dialog',d=>d.accept());
  await page.addInitScript(()=>{window.__shared=[];window.__copied=[];window.__clip='ok';
    Object.defineProperty(navigator,'share',{configurable:true,writable:true,value:async data=>{if(window.__shareError)throw new DOMException('x',window.__shareError);window.__shared.push(data);}});
    Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async v=>{if(window.__clip!=='ok')throw new DOMException('x','NotAllowedError');window.__copied.push(v);}}});});
  const ready=async()=>{await page.waitForFunction(()=>window.SulsulShell?.started&&SulsulTravel.EssayStore.isLoaded());await page.addStyleTag({content:'*,*::before,*::after{transition:none!important;animation:none!important}'});await page.waitForTimeout(150);};
  await page.goto('https://travel.test/',{waitUntil:'networkidle'});await ready();
  const isOpen=id=>page.evaluate(id=>{const m=document.getElementById(id);return !!m&&!m.classList.contains('sheet-closed');},id),until=(id,open)=>page.waitForFunction(([id,open])=>{const m=document.getElementById(id);return (!!m&&!m.classList.contains('sheet-closed'))===open;},[id,open]);
  const count=()=>page.textContent('#essay-source-count'),feedback=()=>page.textContent('#essay-source-feedback'),body=()=>page.inputValue('#essay-body-input'),photos=()=>page.locator('#modal-essay-editor .es-photo-cell').count();
  const day=n=>page.locator('.essay-source-day').nth(n),apply=async()=>{await page.click('#essay-source-apply');await until('modal-essay-source',false);await until('modal-essay-editor',true);};
  const save=async()=>{await page.click('#essay-save-btn');await until('modal-essay-editor',false);};

  await page.evaluate(async()=>{
    const pic=(w,h,color,noisy)=>{const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d');x.fillStyle=color;x.fillRect(0,0,w,h);if(noisy){const d=x.getImageData(0,0,w,h);let s=7;for(let i=0;i<d.data.length;i+=4){s=(s*16807)%2147483647;d.data[i]=s%256;d.data[i+1]=(s>>8)%256;d.data[i+2]=(s>>16)%256;}x.putImageData(d,0,0);}return c.toDataURL('image/jpeg',.9);};
    const moment=(id,date,dayIndex,time,text,photos=[],activityLink=null)=>({id,source:'manual',date,dayIndex,time,text,photos,photoThumbnails:photos.map(()=>null),mediaIds:photos.map(()=>null),coverIndex:0,visibility:'private',activityLink});
    const days=(id,n)=>Array.from({length:n},(_,d)=>({id:`${id}-d${d}`,dayNum:d+1,date:`2030-08-0${d+1}`,city:'오사카',title:`오사카 · Day ${d+1}`,spots:[{id:`${id}-s${d}`,time:'09:00',title:'가상 장소 '+d}]}));
    const trip=(id,title,n)=>({id,title,startDate:'2030-08-01',endDate:`2030-08-0${n}`,durationDays:n,countries:['일본'],cities:['오사카'],currency:'JPY',revision:0,days:days(id,n),checklist:[],expenses:[],journals:{},momentEntries:[],activityRecords:{}});
    const a=trip('a','가상 오사카',4),b=trip('b','가상 다른 여행',1);
    a.momentEntries=[moment('m2','2030-08-01',0,'13:20','강가에 앉아 쉬었다.',[pic(80,60,'#c86'),pic(60,80,'#68c')],{dayIndex:0,spotIndex:0,title:'도톤보리',date:'2030-08-01',time:'13:00'}),moment('m1','2030-08-01',0,'07:40','골목이 아직 <조용>하다.'),moment('m3','2030-08-01',0,'19:10','야경이 밝았다.',[pic(70,70,'#96c')]),
      moment('m4','2030-08-02',1,'10:00','둘째 날은 비가 왔다.',[pic(1280,1280,'#888',true),pic(80,60,'#aa8'),pic(80,60,'#a8a'),pic(80,60,'#8a8'),'https://example.com/a.jpg']),moment('m5','2030-08-03',2,'11:00','가'.repeat(19990))];
    window.__raw=a.momentEntries[3].photos[0].length;
    State.trips=await TripRepository.saveAll([a,b]);openTripWorkspace('a');State.activeJournalDay=0;switchTab('journal');
  });
  const original=()=>page.evaluate(()=>JSON.stringify(State.trips.find(t=>t.id==='a').momentEntries)),before=await original();

  // 1) 그날의 순간과 사진이 시각 순서로 옮겨진다. 저장하지 않은 하루 회고도 화면에 보이는 대로 담는다.
  assert.equal(await page.locator('#journal-trip-essays').isVisible(),false,'에세이가 없으면 목록을 두지 않는다');
  await page.fill('#journal-text-input','아직 저장하지 않은 회고');
  await page.click('#journal-promote-essay-btn');await until('modal-essay-source',true);
  assert.match(await count(),/^고른 글 4개 · 사진 3장 \/ 최대 6장 · \d+자$/);assert.equal(await page.locator('.essay-source-day').count(),3,'기록이 없는 날은 나오지 않는다');
  assert.equal(await day(0).locator('.essay-source-text').first().locator('span span').textContent(),'골목이 아직 <조용>하다.');
  assert.deepEqual(await day(0).locator('.essay-source-photos img').evaluateAll(async list=>{const shown=[];for(const i of list){i.loading='eager';await i.decode().catch(()=>{});shown.push(i.naturalWidth>0);}return shown;}),[true,true,true],'고를 사진이 보인다');
  await apply();
  assert.equal(await body(),'07:40\n골목이 아직 <조용>하다.\n\n13:20 도톤보리\n강가에 앉아 쉬었다.\n\n19:10\n야경이 밝았다.\n\n아직 저장하지 않은 회고');assert.equal(await photos(),3);
  assert.deepEqual(await page.evaluate(()=>['essay-title-input','essay-oneline-input','essay-date-input','essay-trip-select'].map(id=>document.getElementById(id).value)),['오사카에서 남긴 기록','골목이 아직 <조용>하다.','2030-08-01','a']);
  await page.fill('#essay-title-input','골목의 아침');await save();
  // 에세이를 저장해도 쓰던 회고와 원래 기록은 그대로다.
  assert.equal(await page.inputValue('#journal-text-input'),'아직 저장하지 않은 회고');assert.equal(await original(),before);

  // 2) 기록 탭의 목록에서 다시 연다. 읽는 화면은 글이 먼저다.
  assert.match(await page.textContent('#journal-trip-essays summary'),/이 여행의 에세이 1편/);await page.click('#journal-trip-essays summary');await page.click('#journal-trip-essays li button');await until('modal-essays',true);
  assert.equal(await page.evaluate(()=>!!(document.getElementById('es-detail-body').compareDocumentPosition(document.getElementById('es-send'))&4&&document.getElementById('es-send').compareDocumentPosition(document.getElementById('es-detail-vis-group'))&4)),true);

  // 3) 글 보내기: 제목·날짜·지역·본문만 나간다. 취소하면 아무것도 하지 않고, 막히면 복사, 복사도 막히면 골라 둔다.
  const send=name=>page.click(`#es-send [data-on-click="essay.${name}"]`),note=text=>page.waitForFunction(text=>document.getElementById('es-send-feedback').textContent.includes(text),text);
  await send('sendText');await note('공유 창으로');const sent=await page.evaluate(()=>window.__shared[0]);assert.deepEqual(Object.keys(sent),['text']);assert.match(sent.text,/^골목의 아침\n2030년 8월 1일 · 오사카\n\n07:40\n골목이/);assert.doesNotMatch(sent.text,/data:|비공개|http/);
  await page.evaluate(()=>{window.__shareError='AbortError';});await send('sendText');await page.waitForTimeout(100);assert.equal(await page.evaluate(()=>window.__copied.length),0);
  await page.evaluate(()=>{window.__shareError='NotAllowedError';});await send('sendText');await note('글을 복사했습니다');assert.equal(await page.evaluate(()=>window.__copied[0]),sent.text);
  await page.evaluate(()=>{window.__clip='blocked';});await send('copyText');await note('자동 복사가 막혔습니다');
  assert.equal(await page.evaluate(()=>{const t=document.getElementById('es-send-manual');return document.activeElement===t&&t.selectionEnd-t.selectionStart===t.value.length&&t.value.length>0;}),true);
  await page.evaluate(()=>{window.__clip='ok';window.__shareError='';});

  // 4) 쓰고 있는 에세이에 더 담기: 남은 사진 자리만큼만 고르고, 큰 사진은 줄이고, 다른 곳의 주소 사진은 뺀다.
  await page.click('#es-detail-edit-btn');await until('modal-essay-editor',true);await page.fill('#essay-body-input','먼저 고친 글');await page.fill('#essay-date-input','2030-08-02');await page.click('#essay-add-records-btn');await until('modal-essay-source',true);
  assert.match(await count(),/고른 글 0개 · 사진 0장 \(더 담을 수 있는 사진 3장\)/);assert.equal(await page.isDisabled('#essay-source-apply'),true);assert.equal(await page.locator('[data-on-click="tripEssays.blank"]').count(),0);
  assert.equal(await day(1).locator('.essay-source-photos input').count(),4);assert.match(await day(1).textContent(),/사진 1장은 이 기기에 원본이 없어/);
  await day(1).locator('[data-on-click="tripEssays.toggleAll"]').click();assert.match(await count(),/고른 글 1개 · 사진 3장/);assert.match(await feedback(),/이날 사진 1장은 고르지 않았습니다/);
  const fourth=day(1).locator('.essay-source-photos input').nth(3);await fourth.click();assert.equal(await fourth.isChecked(),false);assert.match(await feedback(),/6장까지라 더 담을 수 없습니다/);
  // 뒤로 가기는 고르는 창만 닫고 쓰던 글은 남는다.
  await page.goBack();await until('modal-essay-source',false);assert.equal(await isOpen('modal-essay-editor'),true);assert.equal(await body(),'먼저 고친 글');
  await page.click('#essay-add-records-btn');await until('modal-essay-source',true);await day(1).locator('[data-on-click="tripEssays.toggleAll"]').click();await page.click('#modal-essay-source .ui-check');await apply();
  assert.equal(await body(),'먼저 고친 글\n\n둘째 날은 비가 왔다.');assert.equal(await photos(),6);
  result.photo=await page.evaluate(()=>[window.__raw,SulsulTravel.EssayEditorUI.draft.photos[3].length]);assert.ok(result.photo[0]>240000&&result.photo[1]<result.photo[0],`큰 사진을 줄인다 ${result.photo}`);
  await save();assert.equal(await original(),before);await page.evaluate(()=>SulsulTravel.EssayUI.close());

  // 5) 본문 한도: 넘으면 담지 않고 이유를 알린다.
  await page.click('#journal-promote-essay-btn');await until('modal-essay-source',true);await day(2).locator('h4 button').click();await day(2).locator('[data-on-click="tripEssays.toggleAll"]').click();
  assert.match(await feedback(),/본문은 20,000자까지/);assert.equal(await page.isDisabled('#essay-source-apply'),true);
  await day(0).locator('[data-on-click="tripEssays.toggleAll"]').click();assert.equal(await day(0).locator('input:checked').count(),0);assert.equal(await page.isDisabled('#essay-source-apply'),false);
  // 빈 글로 시작
  await page.click('[data-on-click="tripEssays.blank"]');await until('modal-essay-editor',true);assert.deepEqual([await body(),await page.inputValue('#essay-oneline-input'),await photos()],['','',0]);await page.evaluate(()=>closeModal('modal-essay-editor',true));

  // 6) 여행과 잇지 않은 글을 나중에 이을 수 있다. 여행이 없으면 담기 버튼도 없다.
  await page.evaluate(()=>SulsulTravel.EssayEditorUI.open());await until('modal-essay-editor',true);assert.equal(await page.locator('#essay-add-records-btn').count(),0);
  await page.fill('#essay-title-input','따로 쓴 글');await page.fill('#essay-body-input','비 오는 날의 우산');await page.selectOption('#essay-trip-select','a');assert.equal(await body(),'비 오는 날의 우산');assert.equal(await page.locator('#essay-add-records-btn').count(),1);await save();
  assert.match(await page.textContent('#journal-trip-essays summary'),/이 여행의 에세이 2편/);assert.equal(await page.locator('#journal-trip-essays details').evaluate(e=>e.open),true,'펼친 목록은 저장해도 그대로');

  // 7) 다시 열어도 남아 있고 홈에서 찾는다. 낱말은 순서와 상관없이 모두 맞으면 된다.
  await page.reload({waitUntil:'networkidle'});await ready();
  // 저장한 에세이는 '쓰던 글'로 남지 않고, 저장하지 않은 회고만 남는다.
  assert.match(await page.textContent('#draft-bar-text'),/하루 회고\s*아직 저장하지 않은 회고$/);await page.click('#draft-bar [data-on-click="draftRecovery.discard"]');await page.waitForFunction(()=>document.getElementById('draft-bar').hidden);
  await page.evaluate(()=>switchView('hub'));await page.click('#hub-filter-toggle');await page.fill('#hub-search-input','우산 비');await page.waitForFunction(()=>!document.getElementById('hub-essay-results').hidden);
  assert.match(await page.textContent('#hub-essay-results'),/찾은 에세이 1편\s*따로 쓴 글/);await page.fill('#hub-search-input','없는낱말');await page.waitForFunction(()=>document.getElementById('hub-essay-results').hidden);
  await page.fill('#hub-search-input','따로 쓴');await page.click('#hub-essay-results li button');await until('modal-essays',true);
  await page.click('#es-detail-delete-btn');await page.waitForFunction(()=>document.getElementById('hub-essay-results').hidden);await page.evaluate(()=>SulsulTravel.EssayUI.close());
  await page.fill('#hub-search-input','');

  // 8) 여행 이야기: 고를 때만 들어가고 지출 부록 앞에 놓인다. 글 파일에도 같은 선택이 들어간다.
  await page.evaluate(()=>{openTripWorkspace('a');switchTab('journal');});// 지운 글의 되돌리기 띠가 아래쪽을 덮으므로 닫고 누른다.
  await page.evaluate(()=>SulsulTravel.UndoDelete.dismiss());await page.locator('.journal-story-export summary').evaluate(e=>e.scrollIntoView({block:'center'}));await page.click('.journal-story-export summary');
  const download=async(box,kind)=>{const wait=page.waitForEvent('download');await page.click(`${box} [data-story-download="${kind}"]`);return fs.readFileSync(await (await wait).path(),'utf8');};
  assert.doesNotMatch(await download('#journal-story-tools','text'),/여행 에세이/);await page.check('#journal-story-tools [data-story-essay]');assert.match(await page.textContent('#journal-story-tools [data-story-feedback]'),/에세이 1편을/);
  const text=await download('#journal-story-tools','text');assert.match(text,/여행 에세이\n\n골목의 아침\n\n2030-08-02\n\n먼저 고친 글/);
  await page.evaluate(()=>SulsulTravel.EssayUI.refreshLinkedViews());assert.equal(await page.isChecked('#journal-story-tools [data-story-essay]'),true,'목록을 다시 그려도 고른 것을 지킨다');
  await page.evaluate(()=>SulsulTravel.ReportUI.openModal('a'));await until('modal-pdf-report',true);assert.equal(await page.locator('.travel-story-essays').count(),0);
  await page.locator('#pdf-story-controls [data-story-essay]').focus();await page.keyboard.press('Space');
  assert.deepEqual(await page.evaluate(()=>[document.querySelector('.travel-story-essays h3').textContent,document.querySelectorAll('.travel-story-essays img').length,document.querySelector('.travel-story-essays').nextElementSibling.className,document.activeElement.dataset.storyEssay!==undefined]),['골목의 아침',6,'travel-story-expenses',true]);
  await page.evaluate(()=>SulsulTravel.ReportUI.openModal('b'));assert.equal(await page.locator('#pdf-story-controls [data-story-essay]').count(),0,'다른 여행의 에세이는 고를 수 없다');await page.evaluate(()=>closeModal('modal-pdf-report',true));

  // 9) 여행을 지워도 에세이는 남고, 고쳐 저장해도 이어 둔 값을 잃지 않는다.
  await page.evaluate(async()=>{State.trips=await TripRepository.saveAll(State.trips.filter(t=>t.id!=='a'));State.activeTripId='b';switchView('hub');const id=SulsulTravel.EssayStore.getState().essays[0].id;SulsulTravel.EssayEditorUI.open({essayId:id});});await until('modal-essay-editor',true);
  assert.equal(await page.locator('#essay-trip-select option:checked').textContent(),'지금은 없는 여행');await save();assert.equal(await page.evaluate(()=>SulsulTravel.EssayStore.getState().essays[0].tripId),'a');

  // 10) 좁은 화면에서도 넘치지 않고 누를 곳이 44px 이상이다.
  await page.evaluate(async()=>{const t=structuredClone(State.trips[0]);t.id='c';t.momentEntries=Array.from({length:3},(_,i)=>({id:'n'+i,source:'manual',date:'2030-08-01',dayIndex:0,time:'1'+i+':00',text:'아주긴낱말'.repeat(30),photos:[],photoThumbnails:[],mediaIds:[],coverIndex:0,visibility:'private'}));State.trips=await TripRepository.saveAll([...State.trips,t]);await SulsulTravel.EssayStore.mutate(d=>SulsulTravel.TravelEssays.createEssay(d,{title:'띄어쓰지않은제목'.repeat(10),body:'본문',tripId:'c'}).state);});
  result.narrow=[];
  for(const [width,theme] of [[320,'modern'],[320,'deepblack'],[390,'lightgray']]){await page.setViewportSize({width,height:640});await page.evaluate(theme=>{SulsulTravel.SettingsUI.setTheme(theme);openTripWorkspace('c');State.activeJournalDay=0;switchTab('journal');document.querySelector('#journal-trip-essays details').open=true;SulsulTravel.TripEssays.start();},theme);await until('modal-essay-source',true);
    result.narrow.push(await page.evaluate(()=>{const small=[...document.querySelectorAll('#modal-essay-source :is(button,label),#journal-trip-essays :is(button,summary)')].filter(e=>{const r=e.getBoundingClientRect();return r.height<44||r.right>innerWidth+.5||r.left<-.5;}).map(e=>e.textContent.trim().slice(0,20));
      return {small,list:document.querySelector('.essay-source-body').clientHeight>200,over:document.documentElement.scrollWidth>innerWidth||document.querySelector('.essay-source-body').scrollWidth>document.querySelector('.essay-source-body').clientWidth+1};}));
    await page.evaluate(()=>closeModal('modal-essay-source',true));}
  assert.deepEqual(result.narrow,Array(3).fill({small:[],list:true,over:false}));
  assert.deepEqual(errors,[]);console.log(JSON.stringify(result));
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exit(1);});
