/* 여행 사본 공유 창(SulsulTravel.TripShare, v2.3.9)을 실제 버튼으로 검사한다. 배포 주소처럼 보이는 가상 주소(travel.test)에서
 * 앱 파일만 내려주고 다른 외부 요청은 막는다. 사용자 데이터를 쓰지 않는다.
 * - 모듈은 고정되어 있고 공유 창에는 인라인 처리기가 없다(share.* 동작). 예전 전역 이름은 그대로 불린다.
 * - 받은 링크는 붙여 넣어 연다(v2.8.8). 링크가 아니면 이유를 알린다. 메신저 안에서 열린 링크는 저장하기 전에 먼저 알린다.
 * - 링크로 가져온 사본을 같은 링크로 다시 열면 주소의 링크를 지우고 그 여행을 연다. v2.3.8은 링크가 주소에 남아
 *   새로 고칠 때마다 '이미 가져온 여행 사본입니다'가 반복됐고 여행 목록에 머물렀다.
 * - 클립보드 쓰기가 거절되면 링크를 직접 복사할 창을 띄운다. v2.3.8은 링크를 받을 길이 없었다.
 * - 기록은 '보내지 않음 / 공유 표시한 순간만 / 모든 기록' 중에 고른다. 처음은 늘 '보내지 않음'이고, 공유 표시한 순간이 없으면 고를 수 없다.
 *   고른 대로 파일에 담기고, 창을 닫은 뒤 설정 창의 링크 복사는 지난번에 고른 기록을 보내지 않는다(v2.8.3, 실록 188호).
 * - 여행 파일 가져오기는 실제 파일 선택(share.importFile)으로 동작하고, ?room= 주소는 정리하고 안내한다. */
const {chromium}=require('./helpers/playwright.cjs');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const types={'.html':'text/html','.js':'application/javascript','.mjs':'application/javascript','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.png':'image/png','.svg':'image/svg+xml'};
const fixture=()=>({id:'share-src',title:'가상 공유 원본',startDate:'2030-05-01',endDate:'2030-05-01',countries:['대한민국'],cities:['서울'],currency:'KRW',revision:0,
  days:[{id:'share-day',date:'2030-05-01',dayNum:1,city:'서울',title:'첫날',spots:[{id:'share-spot',title:'가상 장소',time:'10:00'}]}],expenses:[],journals:{},checklist:[]});
(async()=>{const browser=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{})});const result={};
try{
  const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'}),page=await context.newPage(),errors=[],prompts=[];
  await context.route('**/*',route=>{const u=new URL(route.request().url());if(u.hostname!=='travel.test')return route.abort();
    const file=path.resolve(root,'.'+u.pathname.replace(/\/$/,'/index.html'));if(!file.startsWith(root+path.sep))return route.fulfill({status:403,body:''});
    fs.readFile(file,(e,b)=>e?route.fulfill({status:404,body:''}):route.fulfill({status:200,contentType:types[path.extname(file)]||'application/octet-stream',body:b}));});
  page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&!/Failed to load resource/.test(m.text()))errors.push(m.text());});
  page.on('dialog',d=>{if(d.type()==='prompt')prompts.push(d.defaultValue());d.accept();});
  const boot=async url=>{await page.goto('about:blank');await page.goto(url,{waitUntil:'networkidle'});await page.waitForFunction(()=>window.SulsulShell?.started);await page.waitForTimeout(300);};
  await boot('https://travel.test/');
  await page.addStyleTag({content:'*,*::before,*::after{transition:none!important;animation:none!important}'});
  const feedback=()=>page.textContent('#share-feedback');
  const openShare=async()=>{await page.evaluate(()=>{State.activeTripId='share-src';switchView('workspace');openShareModal();});await page.waitForTimeout(400);};

  // 1) 모양: 고정 모듈, 인라인 처리기 없음, 예전 전역 이름
  await page.evaluate(async t=>{State.trips=await TripRepository.saveAll([t]);State.activeTripId=t.id;},fixture());
  result.shape=await page.evaluate(()=>({frozen:Object.isFrozen(SulsulTravel.TripShare),
    inline:document.querySelectorAll('#modal-share-room [onclick],#modal-share-room [onchange],[onclick*="openShareModal"],[onclick*="ShareLink"]').length,
    actions:document.querySelectorAll('#modal-share-room [data-on-click^="share."],#modal-share-room [data-on-change^="share."]').length,
    globals:['downloadTravelFile','acceptTravelSnapshot','importTravelSnapshotFile','copyTravelSnapshotLink','sendTripSnapshotFile','tripShareOptions','buildTripShareUrl','importTravelSnapshotHash'].every(n=>typeof window[n]==='function'),
    oldJoin:typeof window.joinTripByRoomCode}));
  assert.deepEqual(result.shape,{frozen:true,inline:0,actions:5,globals:true,oldJoin:'undefined'});

  // 1-B) 화면보다 긴 창도 끝까지 넘겨 볼 수 있다. v2.8.6까지는 낮은 화면에서 아래쪽 버튼을 누를 수 없었다.
  result.reach=[];for(const [width,height] of [[320,568],[390,740],[1280,640]]){await page.setViewportSize({width,height});for(const id of ['modal-share-room','modal-install-guide']){await page.evaluate(id=>openModal(id),id);await page.waitForTimeout(150);
    result.reach.push(await page.evaluate(id=>{const box=document.querySelector('#'+id+' .sheet-box'),all=[...box.querySelectorAll('button,summary')].filter(e=>e.offsetParent),last=all.at(-1),close=box.querySelector('[data-on-click="shell.closeModal"]');last.scrollIntoView({block:'nearest'});
      const inside=e=>{const r=e.getBoundingClientRect();return r.top>=-0.5&&r.bottom<=innerHeight+0.5&&e.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));};return inside(last)&&inside(close);},id));await page.evaluate(id=>closeModal(id,true),id);}}
  assert.deepEqual(result.reach,Array(6).fill(true));await page.setViewportSize({width:390,height:844});

  // 2) 받은 링크 창은 링크가 아닌 글에 이유를 알린다.
  await openShare();
  await page.locator('#modal-share-room [data-on-click="receivedLink.open"]').click();await page.waitForTimeout(200);
  const received=async text=>{await page.fill('#received-link-text',text);await page.click('#modal-received-link [data-on-click="receivedLink.submit"]');await page.waitForTimeout(120);return page.textContent('#received-link-feedback');};
  assert.match(await received(''),/먼저 붙여 넣어/);assert.match(await received('https://travel.test/'),/여행 사본 링크가 아닙니다/);
  assert.match(await received('https://travel.test/#invite=abc'),/초대 링크입니다/);assert.match(await received('https://travel.test/#share=abc'),/손상되었습니다/);
  await page.evaluate(()=>closeModal('modal-received-link',true));

  // 3) 링크 복사: 클립보드가 받으면 복사, 거절하면 링크를 직접 복사할 창
  await page.evaluate(()=>{window.__copied=null;Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:v=>{window.__copied=v;return Promise.resolve();}}});});
  await page.locator('#modal-share-room [data-on-click="share.copyLink"]').click();
  await page.waitForFunction(()=>!!window.__copied);
  const link=await page.evaluate(()=>window.__copied);assert.ok(link.startsWith('https://travel.test/#share='));
  assert.match(await feedback(),/링크를 복사했습니다/);
  await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:()=>Promise.reject(new DOMException('Document is not focused.','NotAllowedError'))}}));
  await page.locator('#modal-share-room [data-on-click="share.copyLink"]').click();
  await page.waitForFunction(()=>/자동 복사가 막혀/.test(document.getElementById('share-feedback').textContent));
  result.clipboardRefused={prompted:String(prompts.at(-1)).startsWith('https://travel.test/#share=')};assert.deepEqual(result.clipboardRefused,{prompted:true});

  // 4) 링크로 가져오기 → 같은 링크로 다시 열기: 주소를 정리하고 가져온 여행을 연다. 다시 새로 고쳐도 안내가 반복되지 않는다.
  // 같은 기기에서 열면 이미 가진 여행이므로 바뀐 곳부터 보인다(v2.8.7). 여기서는 새 여행으로 따로 더한다.
  const asNew=async()=>{await page.waitForSelector('#modal-share-update:not(.sheet-closed)');await page.waitForTimeout(100);await page.click('#share-update-copy');await page.waitForFunction(()=>document.getElementById('modal-share-update').classList.contains('sheet-closed'));};
  await boot(link);assert.equal(await page.evaluate(()=>State.trips.length),1);await asNew();
  result.imported=await page.evaluate(()=>({count:State.trips.length,hash:location.hash,active:getActiveTrip()?.title,view:State.currentView}));
  assert.deepEqual(result.imported,{count:2,hash:'',active:'가상 공유 원본 (공유받음)',view:'workspace'});
  const importedId=await page.evaluate(()=>State.activeTripId);
  await page.evaluate(()=>{State.activeTripId='share-src';switchView('hub');});
  await boot(link);
  result.reopened=await page.evaluate(id=>({count:State.trips.length,hash:location.hash,active:State.activeTripId===id,view:State.currentView,feedback:document.getElementById('share-feedback').textContent}),importedId);
  assert.deepEqual({...result.reopened,feedback:/이미 가져온 여행 사본입니다/.test(result.reopened.feedback)},{count:2,hash:'',active:true,view:'workspace',feedback:true});
  await page.reload({waitUntil:'networkidle'});await page.waitForFunction(()=>window.SulsulShell?.started);await page.waitForTimeout(300);
  result.afterReload=await page.evaluate(()=>({hash:location.hash,feedback:document.getElementById('share-feedback').textContent}));
  assert.deepEqual(result.afterReload,{hash:'',feedback:''});

  // 4-B) 보낼 기록 고르기: 고른 대로 파일에 담긴다.
  const scopeState=()=>page.evaluate(()=>({none:document.getElementById('share-include-none').checked,sharedOff:document.getElementById('share-include-shared').disabled,count:document.getElementById('share-shared-count').textContent,options:tripShareOptions()}));
  await openShare();
  assert.deepEqual(await scopeState(),{none:true,sharedOff:true,count:'아직 없습니다. 순간 기록에서 ‘공유 표시’를 고르면 보낼 수 있어요.',options:{journals:false,finances:false}});
  await page.evaluate(()=>closeModal('modal-share-room',true));
  await page.evaluate(()=>commitTrip('share-src',t=>{const px='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2dIAAAAASUVORK5CYII=';
    const moment=(id,visibility,photos=[])=>({id,source:'manual',date:'2030-05-01',time:'11:00',dayIndex:0,text:'가상 순간 '+id,originalText:'다듬기 전 '+id,photos,photoThumbnails:[],mediaIds:[],coverIndex:0,visibility,createdAt:'2030-05-01T02:00:00Z',updatedAt:'2030-05-01T02:00:00Z'});
    t.momentEntries=[moment('나만','private'),moment('함께','shared',[px])];t.journals={0:{text:'나만 보는 하루 회고',photos:[],date:'2030-05-01'}};t.expenses=[{id:'share-exp',title:'가상 지출',curr:'KRW',amount:1000,krw:1000,type:'expense',category:'meal',date:'2030-05-01'},{id:'split-exp',title:'가상 함께 저녁',curr:'KRW',amount:9000,krw:9000,type:'expense',cat:'meal',date:'2030-05-01',time:'19:00',paidBy:'p1',sharedWith:['p1','p2']}];t.splitPeople=[{id:'p1',name:'나'},{id:'p2',name:'가상 민지'}];t.splitSelfId='p1';}));
  const sentFile=async()=>{const [download]=await Promise.all([page.waitForEvent('download'),page.locator('#modal-share-room [data-on-click="share.sendFile"]').click()]);return fs.readFileSync(await download.path(),'utf8');};
  await page.evaluate(()=>{Object.defineProperty(navigator,'canShare',{configurable:true,value:()=>false});});
  await openShare();assert.deepEqual(await scopeState(),{none:true,sharedOff:false,count:'순간 기록 1개 · 사진 1장',options:{journals:false,finances:false}});
  const plain=await sentFile();assert.doesNotMatch(plain,/가상 순간|나만 보는|가상 지출/);assert.match(await feedback(),/일정만 담았습니다/);
  await page.locator('#modal-share-room label',{hasText:'공유 표시한 순간만'}).click();assert.deepEqual((await scopeState()).options,{journals:'shared',finances:false});
  const sharedOnly=await sentFile();assert.match(sharedOnly,/가상 순간 함께/);assert.match(sharedOnly,/data:image\/png/);assert.doesNotMatch(sharedOnly,/가상 순간 나만|다듬기 전|나만 보는|가상 지출/);assert.match(await feedback(),/담은 내용: 일정, 공유 표시한 순간 1개/);
  await page.locator('#modal-share-room label',{hasText:'모든 기록'}).click();const all=await sentFile();assert.match(all,/가상 순간 나만/);assert.match(all,/나만 보는 하루 회고/);assert.doesNotMatch(all,/가상 지출/);
  // 함께 쓴 지출만 고르면 나누지 않은 지출과 누가 나인지는 빠지고, 이름을 적지 않은 나는 보낸 사람으로 적힌다(v2.8.7).
  await page.locator('#modal-share-room label',{hasText:'보내지 않음'}).click();assert.match(await page.textContent('#share-split-count'),/지출 1건/);await page.locator('#modal-share-room label',{hasText:'함께 쓴 지출만'}).click();assert.deepEqual((await scopeState()).options,{journals:false,finances:'shared'});
  const splitOnly=await sentFile();assert.match(splitOnly,/가상 함께 저녁/);assert.match(splitOnly,/계획을 보낸 사람/);assert.doesNotMatch(splitOnly,/가상 지출|splitSelfId|가상 순간/);assert.match(await feedback(),/함께 쓴 지출 1건/);
  await page.locator('#modal-share-room .sheet-box button[data-on-click="shell.closeModal"]').first().click();await page.waitForFunction(()=>document.getElementById('modal-share-room').classList.contains('sheet-closed'));
  result.scopeReset=(await scopeState()).options;assert.deepEqual(result.scopeReset,{journals:false,finances:false});
  await page.evaluate(()=>{window.__copied=null;Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:v=>{window.__copied=v;return Promise.resolve();}}});SulsulTravel.SettingsUI.open('data');});await page.waitForTimeout(400);
  await page.locator('#modal-settings [data-on-click="share.copyLink"]').click();await page.waitForFunction(()=>!!window.__copied);
  const settingsLink=await page.evaluate(()=>LZString.decompressFromEncodedURIComponent(window.__copied.split('#share=')[1]));assert.match(settingsLink,/가상 공유 원본/);assert.doesNotMatch(settingsLink,/가상 순간|나만 보는|가상 지출/);
  await page.evaluate(()=>closeModal('modal-settings',true));
  // 받은 쪽에서 표시한 순간이 그날 기록으로 보인다.
  await openShare();const beforeImport=await page.evaluate(()=>State.trips.length);
  await page.locator('#trip-share-file').setInputFiles({name:'shared.json',mimeType:'application/json',buffer:Buffer.from(sharedOnly)});await asNew();await page.waitForFunction(n=>State.trips.length===n+1,beforeImport);
  result.sharedImport=await page.evaluate(()=>{switchTab('journal');const t=getActiveTrip();return {moments:t.momentEntries.map(m=>m.text),journals:Object.keys(t.journals).length,feed:document.querySelectorAll('#journal-moments-feed .moment-feed-list [data-moment-id]').length};});
  assert.deepEqual(result.sharedImport,{moments:['가상 순간 함께'],journals:0,feed:1});
  await page.evaluate(async()=>{State.trips=await TripRepository.saveAll(State.trips.filter(t=>t.id!==State.activeTripId));await commitTrip('share-src',t=>{t.momentEntries=[];t.journals={};t.expenses=[];delete t.splitPeople;delete t.splitSelfId;});});

  // 5) 여행 파일 가져오기: 실제 파일 선택이 share.importFile로 이어진다.
  const fileJson=await page.evaluate(()=>{const t=structuredClone(State.trips.find(x=>x.id==='share-src'));t.title='가상 파일 여행';return JSON.stringify(SulsulTravel.TripTransfer.create(t,{},APP_VER));});
  await openShare();
  await page.locator('#trip-share-file').setInputFiles({name:'trip.json',mimeType:'application/json',buffer:Buffer.from(fileJson)});await asNew();
  await page.waitForFunction(()=>State.trips.length===3);
  result.file=await page.evaluate(()=>({title:getActiveTrip().title,value:document.getElementById('trip-share-file').value}));
  assert.deepEqual(result.file,{title:'가상 파일 여행 (공유받음)',value:''});

  // 5-B) 사진이 많은 공유 사본 파일 가져오기: 기록 사진·지출 사진 모두 IDB 보관소를 거쳐 저장 문서에서 분리되고,
  // 송신 기기의 옛 mediaIds와 충돌 없이 새 여행 ID로 보관되어 새로고침과 전체 백업에서도 복원된다(v2.5.6).
  const photoFileJson=await page.evaluate(()=>{
    const px='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2dIAAAAASUVORK5CYII=';
    const t=structuredClone(State.trips.find(x=>x.id==='share-src'));
    t.title='가상 사진 공유 여행';
    t.journals={'2030-05-01':{text:'사진 포함 회고',photos:[px],mediaIds:['stale-sender-media-id']}};
    t.momentEntries=[{id:'m-photo-1',date:'2030-05-01',time:'12:30',text:'순간 사진',photos:[px],coverIndex:0,mediaIds:['stale-sender-moment-id']}];
    t.expenses=[{id:'exp-photo-1',cat:'meal',curr:'KRW',amount:15000,krw:15000,memo:'영수증',photos:[px],primaryPhotoIndex:0}];
    return JSON.stringify(SulsulTravel.TripTransfer.create(t,{journals:true,finances:true},APP_VER));
  });
  await openShare();
  await page.locator('#trip-share-file').setInputFiles({name:'trip-photos.json',mimeType:'application/json',buffer:Buffer.from(photoFileJson)});await asNew();
  await page.waitForFunction(()=>State.trips.length===4);
  const photoTripId=await page.evaluate(()=>State.activeTripId);
  result.photoImportRaw=await page.evaluate(async id=>{
    const rawTrips=JSON.parse(await TripRepository.readRaw());
    const stored=rawTrips.find(t=>t.id===id);
    const j=Object.values(stored.journals||{})[0], m=stored.momentEntries?.[0], e=stored.expenses?.[0];
    const jMedia=j?.mediaIds?.[0] ? await SulsulTravel.mediaRepository.get(j.mediaIds[0]) : null;
    const backup=await SulsulTravel.TravelBackupUI.collect();
    const backedTrip=backup.payload.trips.find(t=>t.id===id);
    const backedJ=Object.values(backedTrip?.journals||{})[0];
    return {
      journalProjected:j?.photos?.[0]==='' && !!j?.mediaIds?.[0] && j.mediaIds[0]!=='stale-sender-media-id',
      momentProjected:m?.photos?.[0]==='' && !!m?.mediaIds?.[0] && m.mediaIds[0]!=='stale-sender-moment-id',
      expenseProjected:Array.isArray(e?.photos) && e.photos.length===0 && !!e.expensePhotoArchive?.id,
      mediaOwnedByImportedTrip:jMedia?.tripId===id,
      backupHydrated:backedJ?.photos?.[0]?.startsWith('data:image/png;base64,') && backedTrip?.expenses?.[0]?.photos?.[0]?.startsWith('data:image/png;base64,')
    };
  },photoTripId);
  assert.deepEqual(result.photoImportRaw,{journalProjected:true,momentProjected:true,expenseProjected:true,mediaOwnedByImportedTrip:true,backupHydrated:true});
  await page.reload({waitUntil:'networkidle'});await page.waitForFunction(()=>window.SulsulShell?.started);await page.waitForTimeout(300);
  result.photoImportAfterReload=await page.evaluate(id=>{
    const t=State.trips.find(x=>x.id===id);
    const j=Object.values(t?.journals||{})[0];
    return {
      journalPhoto:j?.photos?.[0]?.startsWith('data:image/png;base64,'),
      momentPhoto:t?.momentEntries?.[0]?.photos?.[0]?.startsWith('data:image/png;base64,'),
      expensePhoto:t?.expenses?.[0]?.photos?.[0]?.startsWith('data:image/png;base64,')
    };
  },photoTripId);
  assert.deepEqual(result.photoImportAfterReload,{journalPhoto:true,momentPhoto:true,expensePhoto:true});

  // 6) ?room= 주소는 정리하고 안내한다.
  await boot('https://travel.test/?room=abc123');
  result.room=await page.evaluate(()=>({search:location.search,toast:document.body.textContent.includes('룸코드 ABC123만으로는')}));
  assert.deepEqual(result.room,{search:'',toast:true});

  // 7) 여행이 없는 새 기기: 첫 화면에서 받은 링크를 붙여 넣어 연다. 메신저 안이면 저장하기 전에 먼저 알린다(v2.8.8).
  const fresh=async(userAgent,url)=>{const other=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block',...(userAgent?{userAgent}:{})}),tab=await other.newPage();
    await other.route('**/*',route=>{const u=new URL(route.request().url());if(u.hostname!=='travel.test')return route.abort();const file=path.resolve(root,'.'+u.pathname.replace(/\/$/,'/index.html'));fs.readFile(file,(e,b)=>e?route.fulfill({status:404,body:''}):route.fulfill({status:200,contentType:types[path.extname(file)]||'application/octet-stream',body:b}));});
    tab.on('pageerror',e=>errors.push(e.message));tab.on('dialog',d=>d.accept());await tab.goto(url);await tab.waitForFunction(()=>window.SulsulShell?.started);await tab.addStyleTag({content:'*,*::before,*::after{transition:none!important;animation:none!important}'});return tab;};
  const count=tab=>tab.evaluate(()=>({trips:State.trips.length,title:getActiveTrip()?.title||''})),closed=tab=>tab.evaluate(()=>document.getElementById('modal-received-link').classList.contains('sheet-closed'));
  {const tab=await fresh('','https://travel.test/');await tab.click('#demo-onboarding-offer [data-on-click="receivedLink.open"]');
    assert.deepEqual(await tab.evaluate(()=>['보내요 https://travel.test/#share=Z.a-b_c.e 확인해 주세요','(https://travel.test/#share=Z.a-b_c.e)','https://travel.test/'].map(SulsulTravel.ReceivedLink.packedIn)),['Z.a-b_c.e','Z.a-b_c.e',''],'앞뒤의 글을 링크로 읽지 않는다');
    await tab.fill('#received-link-text','여행 일정 보내요~ '+link+' 확인해 주세요');await tab.click('#modal-received-link [data-on-click="receivedLink.submit"]');
    await tab.waitForFunction(()=>State.trips.length===1);assert.deepEqual(await count(tab),{trips:1,title:'가상 공유 원본 (공유받음)'});assert.equal(await closed(tab),true);
    await tab.evaluate(()=>{dismissDemoOffer();});await tab.context().close();}
  {const tab=await fresh('Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/120.0 Mobile Safari/537.36 KAKAOTALK 10.8.0',link);
    await tab.waitForSelector('#modal-received-link:not(.sheet-closed)');assert.equal((await count(tab)).trips,0,'알리기 전에 저장하지 않는다');
    assert.match(await tab.textContent('#modal-received-link'),/카카오톡 안에서 열렸어요[\s\S]*카카오톡 안에만[\s\S]*기본 브라우저로 열기/);
    await tab.click('[data-on-click="receivedLink.here"]');await tab.waitForFunction(()=>State.trips.length===1);assert.equal(await closed(tab),true);assert.equal(await tab.evaluate(()=>location.hash),'');await tab.context().close();}

  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({passed:true,checks:'고정 모듈·인라인 없음·예전 전역, 링크 없을 때 다시 가져오기 안내, 복사·클립보드 거절 시 직접 복사, 링크 가져오기·같은 링크 재열기·새로 고침, 파일 가져오기, ?room= 정리',...result}));
}catch(error){console.error(error);console.log(JSON.stringify({passed:false,error:String(error.message||error).slice(0,600)}));process.exitCode=1;}
finally{await browser.close();}})();
