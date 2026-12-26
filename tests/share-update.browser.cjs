/* 고친 계획을 다시 받았을 때 바뀐 곳만 반영하기(SulsulTravel.ShareUpdate)를 실제 링크·파일·버튼으로 검사한다 (v2.8.7).
 * 가상 주소(travel.test)에서 앱 파일만 내려주고 다른 외부 요청은 막는다. 보내는 기기와 받는 기기는 저장 공간이 다른 두 브라우저다. 사용자 데이터를 쓰지 않는다.
 * - 같은 여행의 새 판을 열면 여행을 하나 더 만들지 않고 바뀐 곳을 보여 준다. 누르기 전에는 아무것도 바뀌지 않는다.
 * - 내 기록·완료 표시·내가 고친 곳은 지킨다. 반영한 직후에는 통째로 되돌리고, 그 사이 고쳤으면 되돌리지 않는다.
 * - 돌려받은 판에서는 동행이 고친 곳만 보인다. 저장하지 못하면 내 여행은 그대로다. */
const {chromium}=require('./helpers/playwright.cjs');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const types={'.html':'text/html','.js':'application/javascript','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml','.woff2':'font/woff2'};
const spot=(id,time,title,memo='')=>({id,time,title,memo,cat:'tour',completed:false,fixed:false});
const source=()=>({id:'trip_a',title:'가상 오사카',startDate:'2030-08-01',endDate:'2030-08-02',durationDays:2,countries:['일본'],cities:['오사카'],currency:'JPY',status:'upcoming',revision:0,
  days:[1,2].map(n=>({id:'d'+n,dayNum:n,date:'2030-08-0'+n,city:'오사카',title:`${n}일차`,spots:[spot(`s${n}1`,'09:00',`가상 성 ${n}`,`메모 ${n}`),spot(`s${n}2`,'12:00',`가상 식당 ${n}`),spot(`s${n}3`,'15:00',`가상 공원 ${n}`)]})),
  checklist:[{id:'c1',text:'여권'}],expenses:[],journals:{},momentEntries:[]});
(async()=>{const browser=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{})});const result={};
try{
  const errors=[];
  const device=async width=>{const context=await browser.newContext({viewport:{width,height:844},serviceWorkers:'block'}),page=await context.newPage();page.dialogs=[];
    await context.route('**/*',route=>{const u=new URL(route.request().url());if(u.hostname!=='travel.test')return route.abort();
      const file=path.resolve(root,'.'+u.pathname.replace(/\/$/,'/index.html'));if(!file.startsWith(root+path.sep))return route.fulfill({status:403,body:''});
      fs.readFile(file,(e,b)=>e?route.fulfill({status:404,body:''}):route.fulfill({status:200,contentType:types[path.extname(file)]||'application/octet-stream',body:b}));});
    page.setDefaultTimeout(8000);page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&!/Failed to load resource/.test(m.text()))errors.push(m.text());});
    page.on('dialog',d=>{page.dialogs.push(d.message());return d.accept();});
    await page.addInitScript(()=>{Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async v=>{window.__copied=v;}}});});
    await boot(page);return page;};
  const boot=async(page,url='https://travel.test/')=>{await page.goto('about:blank');await page.goto(url,{waitUntil:'networkidle'});await page.waitForFunction(()=>window.SulsulShell?.started);await page.addStyleTag({content:'*,*::before,*::after{transition:none!important;animation:none!important}'});await page.waitForTimeout(150);};
  const closed=(page,id)=>page.waitForFunction(id=>!document.getElementById(id)||document.getElementById(id).classList.contains('sheet-closed'),id);
  const a=await device(390),b=await device(390);
  // 실제 공유 창에서 링크를 복사한다.
  const link=async(page,{split=false}={})=>{await page.evaluate(()=>{window.__copied=null;SulsulTravel.TripShare.open();});await page.waitForTimeout(400);if(split)await page.click('#share-include-split');
    await page.click('#modal-share-room [data-on-click="share.copyLink"]');await page.waitForFunction(()=>!!window.__copied);const url=await page.evaluate(()=>window.__copied);await page.evaluate(()=>closeModal('modal-share-room',true));return url.replace(/^https?:\/\/[^/]+/,'https://travel.test');};
  const edit=(page,change)=>page.evaluate(([id,code])=>commitTrip(id||State.activeTripId,new Function('t','const find=id=>t.days.flatMap(d=>d.spots).find(s=>s.id===id);'+code)),['',change]);
  const saved=page=>page.evaluate(async()=>JSON.parse(await TripRepository.readRaw()));
  const sheet=page=>page.evaluate(()=>{const m=document.getElementById('modal-share-update');return !m||m.classList.contains('sheet-closed')?null:{title:document.getElementById('share-update-title').textContent,
    rows:[...m.querySelectorAll('[data-change]')].map(i=>i.dataset.change+(i.checked?'':'(off)')),groups:[...m.querySelectorAll('h4')].map(h=>h.textContent),apply:document.getElementById('share-update-apply')?.textContent};});
  await a.evaluate(async t=>{State.trips=await TripRepository.saveAll([t]);State.activeTripId='trip_a';switchView('workspace');switchTab('plan');},source());

  // 1) 처음 받을 때는 예전과 같다. 한 번 묻고 여행으로 더한다.
  const v1=await link(a);await boot(b,v1);await b.waitForFunction(()=>State.trips.length===1);
  assert.equal(b.dialogs.length,1);assert.match(b.dialogs[0],/가상 오사카/);const mineId=await b.evaluate(()=>State.trips[0].id);assert.notEqual(mineId,'trip_a');
  assert.equal((await saved(b))[0].shareSource.originId,'trip_a');

  // 2) 받은 뒤 기록과 메모를 남겼고, 보낸 쪽은 계획을 고쳤다. 새 링크를 열면 바뀐 곳만 보인다.
  await edit(b,"find('s12').memo='내 메모';find('s13').completed=true;t.momentEntries=[{id:'m1',source:'manual',date:'2030-08-01',time:'15:10',dayIndex:0,text:'내 가상 순간',photos:[],coverIndex:0,visibility:'private'}];");
  await edit(a,"find('s11').time='08:30';find('s12').memo='보낸 쪽 메모';find('s13').time='16:00';find('s22').removed=true;t.days[1].spots.splice(1,0,{id:'n1',time:'10:30',title:'새 <3 가상 &amp; 전시',cat:'tour'});t.checklist.push({id:'c2',text:'우산'});");
  const v2=await link(a);await boot(b,v2);const before=await saved(b);
  result.first=await sheet(b);
  assert.deepEqual(result.first,{title:'바뀐 계획 확인',rows:['checklist','spot:s11','spot:s12(off)','spot:s13(off)','spot-add:n1','spot:s22'],groups:['여행 전체','1일차 · 8.1 · 오사카','2일차 · 8.2 · 오사카'],apply:'고른 4곳 반영하기'});
  assert.equal(b.dialogs.length,1);assert.equal(await b.evaluate(()=>State.trips.length),1);
  const text=await b.textContent('#modal-share-update');assert.match(text,/시각 09:00 →에서 08:30/);assert.match(text,/나도 고친 곳/);assert.match(text,/다녀온 곳/);assert.match(text,/새 <3 가상 &amp; 전시/);
  assert.equal(await b.evaluate(()=>document.getElementById('modal-share-update').contains(document.activeElement)),true);
  // 고르기를 바꾸면 버튼이 따라온다. 닫으면 아무것도 바뀌지 않고, 다시 열면 또 보인다.
  await b.click('[data-on-click="shareUpdate.none"]');assert.deepEqual([await b.isDisabled('#share-update-apply'),await b.textContent('#share-update-apply')],[true,'반영할 곳을 골라 주세요']);
  await b.click('[data-on-click="shareUpdate.all"]');assert.equal(await b.textContent('#share-update-apply'),'고른 6곳 반영하기');await b.uncheck('[data-change="checklist"]');assert.equal(await b.textContent('#share-update-apply'),'고른 5곳 반영하기');
  await b.waitForTimeout(350);await b.click('#modal-share-update .sheet-x');await closed(b,'modal-share-update');assert.deepEqual(await saved(b),before);
  await boot(b,v2);assert.deepEqual((await sheet(b)).rows,result.first.rows);

  // 3) 저장하는 동안에는 창 안의 단추와 체크를 모두 잠근다. 저장하지 못하면 내 여행은 그대로이고 창이 남는다. 다시 누르면 된다.
  await b.evaluate(()=>{window.__save=TripRepository.saveAll;TripRepository.saveAll=()=>new Promise((_,reject)=>{window.__fail=()=>reject(new DOMException('가득 참','QuotaExceededError'));});});
  await b.click('#share-update-apply');await b.waitForFunction(()=>typeof window.__fail==='function');
  assert.deepEqual(await b.evaluate(()=>[...document.querySelectorAll('#modal-share-update :is(.sheet-scroll-body,.sheet-sticky-actions) :is(button,input)')].filter(e=>!e.disabled).map(e=>e.id||e.dataset.change||e.textContent)),[],'저장 중에는 모두 잠근다');
  await b.evaluate(()=>window.__fail());await b.waitForFunction(()=>/내 여행은 그대로/.test(document.getElementById('share-update-feedback').textContent));
  assert.deepEqual(await b.evaluate(()=>[...document.querySelectorAll('#modal-share-update :is(button,input)')].filter(e=>e.disabled).length),0,'실패하면 다시 풀린다');await b.evaluate(()=>{document.getElementById('share-update-feedback').textContent='';TripRepository.saveAll=window.__save;});
  await b.evaluate(()=>{window.__save=TripRepository.saveAll;TripRepository.saveAll=async()=>{throw new DOMException('가득 참','QuotaExceededError');};});
  await b.click('#share-update-apply');await b.waitForFunction(()=>/내 여행은 그대로/.test(document.getElementById('share-update-feedback').textContent));
  assert.deepEqual(await saved(b),before);assert.equal(await b.isDisabled('#share-update-apply'),false);await b.evaluate(()=>{TripRepository.saveAll=window.__save;});
  await b.click('#share-update-apply');await closed(b,'modal-share-update');
  const applied=(await saved(b))[0],at=(trip,id)=>trip.days.flatMap(d=>d.spots).find(s=>s.id===id);
  assert.deepEqual([applied.id,at(applied,'s11').time,at(applied,'s12').memo,at(applied,'s13').time,at(applied,'s13').completed,at(applied,'s22').removed,applied.momentEntries[0].text,applied.checklist.length],[mineId,'08:30','내 메모','15:00',true,true,'내 가상 순간',2]);
  assert.deepEqual(applied.days[1].spots.map(s=>s.id),['s21','n1','s22','s23']);assert.deepEqual(await b.evaluate(()=>[State.trips.length,location.hash,State.currentView,document.querySelector('#timeline-list, #modal-share-update')!==null]),[1,'','workspace',true]);

  // 4) 되돌리기는 받기 전으로 돌린다. 되돌린 뒤에는 같은 링크를 다시 볼 수 있다.
  await b.click('#undo-bar button:has-text("되돌리기")');await b.waitForFunction(()=>State.trips[0].days[0].spots[0].time==='09:00');
  const back=(await saved(b))[0];for(const trip of [back,before[0]]){delete trip.revision;delete trip.updatedAt;}assert.deepEqual(back,before[0]);
  await boot(b,v2);await b.click('#share-update-apply');await closed(b,'modal-share-update');
  // 반영한 뒤 고쳤으면 통째로 되돌리지 않는다.
  await edit(b,"find('s21').memo='그 사이 고침';");await b.click('#undo-bar button:has-text("되돌리기")');await b.waitForFunction(()=>/되돌리지 못|고쳐서/.test(document.body.innerText));
  assert.deepEqual(await b.evaluate(()=>[State.trips[0].days[0].spots[0].time,State.trips[0].days[1].spots[0].memo]),['08:30','그 사이 고침']);

  // 5) 이미 반영한 링크는 새로 받지 않는다. 고친 것 없이 다시 보내면 바뀐 곳이 없다고 알린다.
  await boot(b,v2);assert.deepEqual([await sheet(b),await b.evaluate(()=>State.trips.length)],[null,1]);
  await boot(b,await link(a));result.same=await sheet(b);assert.deepEqual(result.same,{title:'바뀐 곳이 없습니다',rows:[],groups:[],apply:undefined});await b.click('#share-update-open');await closed(b,'modal-share-update');
  assert.deepEqual(await b.evaluate(()=>[State.trips.length,State.currentView,location.hash]),[1,'workspace','']);

  // 6) 받은 쪽이 고쳐 돌려보내면, 처음 만든 쪽은 동행이 고친 곳만 본다. 파일로 받아도 같다.
  await edit(a,"find('s23').time='17:00';");await edit(b,"find('s21').title='동행이 바꾼 가상 성';");
  const [download]=await Promise.all([b.waitForEvent('download'),(async()=>{await b.evaluate(()=>{Object.defineProperty(navigator,'canShare',{configurable:true,value:()=>false});SulsulTravel.TripShare.open();});await b.waitForTimeout(400);await b.click('#modal-share-room [data-on-click="share.sendFile"]');})()]);
  await a.evaluate(()=>SulsulTravel.TripShare.open());await a.waitForTimeout(400);await a.locator('#trip-share-file').setInputFiles({name:'back.json',mimeType:'application/json',buffer:fs.readFileSync(await download.path())});
  await a.waitForSelector('#modal-share-update:not(.sheet-closed)');result.back=await sheet(a);assert.deepEqual(result.back.rows,['spot:s12','spot:s13(off)','spot:s21']); // 동행이 적은 메모(s12)는 동행의 수정이고, 반영하지 않고 둔 시각(s13)은 골라 두지 않는다. 내가 고친 s23은 묻지 않는다.
  assert.match(await a.textContent('#modal-share-update'),/보낸 쪽이 반영하지 않은 곳/);
  // 비교하는 사이 여행이 바뀌면 덮어쓰지 않는다.
  await edit(a,"find('s11').memo='보는 사이 고침';");await a.click('#share-update-apply');await a.waitForFunction(()=>/여행이 바뀌었습니다/.test(document.getElementById('share-update-feedback').textContent));
  assert.equal(await a.evaluate(()=>State.trips[0].days[0].spots[0].memo),'보는 사이 고침');await a.waitForTimeout(350);await a.keyboard.press('Escape');await closed(a,'modal-share-update');
  await a.locator('#trip-share-file').setInputFiles({name:'back.json',mimeType:'application/json',buffer:fs.readFileSync(await download.path())});await a.waitForSelector('#modal-share-update:not(.sheet-closed)');
  await a.click('#share-update-apply');await closed(a,'modal-share-update');
  assert.deepEqual(await a.evaluate(()=>[State.trips.length,State.trips[0].id,State.trips[0].title,State.trips[0].days[1].spots[0].title,State.trips[0].days[1].spots.at(-1).time,document.getElementById('modal-share-room').classList.contains('sheet-closed')]),[1,'trip_a','가상 오사카','동행이 바꾼 가상 성','17:00',true]);

  // 7) 원하면 예전처럼 새 여행으로 따로 더한다. 가진 여행은 그대로다.
  await edit(a,"find('s11').time='07:00';");await boot(b,await link(a));const kept=JSON.stringify((await saved(b))[0]);
  // 8) 좁은 화면에서도 넘치지 않고 누를 만한 크기다.
  result.narrow=[];for(const width of [320,390]){await b.setViewportSize({width,height:740});await b.waitForTimeout(100);
    result.narrow.push(await b.evaluate(()=>[...document.querySelectorAll('#modal-share-update :is(button,label)')].filter(e=>{const r=e.getBoundingClientRect();return e.offsetParent&&(r.height<43.5||r.right>innerWidth+0.5||r.left<-0.5);}).map(e=>e.id||e.className)));}
  assert.deepEqual(result.narrow,[[],[]]);
  const asked=b.dialogs.length;await b.click('#share-update-copy');await closed(b,'modal-share-update');
  assert.deepEqual([await b.evaluate(()=>State.trips.length),b.dialogs.length,await b.evaluate(id=>JSON.stringify(State.trips.find(t=>t.id===id).days),mineId)],[2,asked,JSON.stringify(JSON.parse(kept).days)]);
  assert.deepEqual(errors,[]);console.log(JSON.stringify(result));
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exit(1);});
