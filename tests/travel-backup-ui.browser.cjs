/* 여행 백업·불러오기 창(SulsulTravel.TravelBackupUI, v2.4.2)을 실제 버튼으로 검사한다. 가상 주소(travel.test)에서
 * 앱 파일만 내려주고 다른 외부 요청은 막는다. 합성 여행만 쓰고 사용자 데이터를 쓰지 않는다.
 * - 모듈은 고정되어 있고 창에는 인라인 처리기가 없다(travelBackup.* 동작). 다른 화면이 부르는 전역 이름은 그대로다.
 * - 깨진 Gist 내용을 검토하면 앞서 읽은 파일의 요약을 지우고 이유를 보여 준다. v2.4.1은 이전 요약과 '복원을 적용하세요'가 남았다.
 * - '휴대폰 저장·공유'를 두 번 눌러도 공유는 한 번만 요청한다. v2.4.1은 두 번 요청했다.
 * - '백업 다시 만들기'를 두 번 눌러도 사진·기록은 한 번만 모은다. v2.4.1은 두 번 모았다.
 * - 창을 닫으면 준비한 백업 파일 주소를 해제한다. v2.4.1은 닫은 뒤에도 주소가 살아 있었다.
 * - 실제 파일 선택(change)으로 백업을 읽고 복원 버튼으로 적용한다. */
const {chromium}=require('./helpers/playwright.cjs');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const types={'.html':'text/html','.js':'application/javascript','.mjs':'application/javascript','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.png':'image/png','.svg':'image/svg+xml'};
(async()=>{const browser=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{})});const result={};
try{
  const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block',hasTouch:true}),page=await context.newPage(),errors=[];
  await context.route('**/*',route=>{const u=new URL(route.request().url());if(u.hostname!=='travel.test')return route.abort();
    const file=path.resolve(root,'.'+u.pathname.replace(/\/$/,'/index.html'));if(!file.startsWith(root+path.sep))return route.fulfill({status:403,body:''});
    fs.readFile(file,(e,b)=>e?route.fulfill({status:404,body:''}):route.fulfill({status:200,contentType:types[path.extname(file)]||'application/octet-stream',body:b}));});
  page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&!/Failed to load resource/.test(m.text()))errors.push(m.text());});
  page.on('dialog',d=>d.accept());
  await page.goto('https://travel.test/',{waitUntil:'networkidle'});await page.waitForFunction(()=>window.SulsulShell?.started);
  await page.addStyleTag({content:'*,*::before,*::after{transition:none!important;animation:none!important}'});
  await page.evaluate(async()=>{
    const trip=(id,title)=>({id,title,startDate:'2030-05-01',endDate:'2030-05-01',countries:['대한민국'],cities:['서울'],currency:'KRW',revision:0,days:[{id:id+'-d1',date:'2030-05-01',dayNum:1,city:'서울',title:'첫날',spots:[]}],journals:{},activityRecords:{},momentEntries:[],expenses:[],checklist:[]});
    State.trips=await TripRepository.saveAll([trip('backup-a','가상 여행 A')]);State.activeTripId='backup-a';
    window.__backupB=SulsulTravel.TravelBackup.create([trip('backup-b','가상 여행 B'),trip('backup-c','가상 여행 C')],[],APP_VER).json;
  });
  const text=id=>page.evaluate(id=>document.getElementById(id).textContent,id);
  const closeBackup=async()=>{await page.waitForTimeout(400);await page.locator('#modal-travel-backup').getByRole('button',{name:'백업 창 닫기'}).click();
    assert.equal(await page.evaluate(()=>document.getElementById('modal-travel-backup').classList.contains('sheet-closed')),true);};

  // 1) 모양: 고정 모듈, 인라인 처리기 없음, 전역 이름
  await page.evaluate(()=>{window.__share=0;navigator.canShare=()=>true;navigator.share=async()=>{window.__share++;await new Promise(r=>setTimeout(r,300));};});
  await page.evaluate(()=>prepareTravelBackup());await page.waitForFunction(()=>!document.getElementById('backup-file-save').hidden);
  result.shape=await page.evaluate(()=>({frozen:Object.isFrozen(SulsulTravel.TravelBackupUI),
    inline:document.querySelectorAll('#modal-travel-backup [onclick],#modal-travel-backup [onchange]').length,
    actions:document.querySelectorAll('#modal-travel-backup [data-on-click^="travelBackup."],#modal-travel-backup [data-on-change^="travelBackup."]').length,
    globals:['prepareTravelBackup','closeTravelBackupModal','openTravelBackupFilePicker','readTravelBackupFile','collectTravelBackup','previewTravelBackupText'].every(n=>typeof window[n]==='function'),
    oldInternals:['TravelBackupUI','ensureTravelBackupModal','applyTravelBackupRestore','sharePreparedTravelBackup','travelBackupFeedback','travelBackupDownloadRequested','hydrateTravelBackupPhotos'].filter(n=>n in window)}));
  assert.deepEqual(result.shape,{frozen:true,inline:0,actions:8,globals:true,oldInternals:[]});

  // 2) 공유를 두 번 눌러도 한 번만 요청한다.
  await page.locator('#backup-file-share').dblclick();
  assert.equal(await page.evaluate(()=>document.getElementById('backup-file-share').disabled),true);
  await page.waitForFunction(()=>!SulsulTravel.TravelBackupUI.state.sharing);
  result.share={calls:await page.evaluate(()=>window.__share),feedback:await text('backup-file-feedback'),enabled:await page.evaluate(()=>!document.getElementById('backup-file-share').disabled)};
  assert.deepEqual({...result.share,feedback:/저장·공유 창으로 백업을 전달했습니다/.test(result.share.feedback)},{calls:1,feedback:true,enabled:true});

  // 3) 다시 만들기를 두 번 눌러도 한 번만 모은다.
  await page.evaluate(()=>{window.__collect=0;const B=SulsulTravel.TravelBackup,create=B.create;SulsulTravel.TravelBackup={...B,create:(...a)=>{window.__collect++;return create(...a);}};window.__restoreBackup=B;});
  await page.locator('#backup-file-rebuild').dblclick();
  await page.waitForFunction(()=>!document.getElementById('backup-file-save').hidden&&!SulsulTravel.TravelBackupUI.state.preparing);await page.waitForTimeout(200);
  result.rebuild={collects:await page.evaluate(()=>window.__collect),enabled:await page.evaluate(()=>!document.getElementById('backup-file-rebuild').disabled),summary:/여행 1개/.test(await text('backup-file-summary'))};
  assert.deepEqual(result.rebuild,{collects:1,enabled:true,summary:true});
  await page.evaluate(()=>{SulsulTravel.TravelBackup=window.__restoreBackup;});

  // 4) 창을 닫으면 준비한 파일 주소를 해제한다(내려받기를 위해 잠시 뒤).
  const url=await page.evaluate(()=>SulsulTravel.TravelBackupUI.state.url);assert.ok(url);
  await closeBackup();
  result.closed=await page.evaluate(()=>({file:SulsulTravel.TravelBackupUI.state.file,url:SulsulTravel.TravelBackupUI.state.url,save:document.getElementById('backup-file-save').hidden,share:document.getElementById('backup-file-share').hidden}));
  assert.deepEqual(result.closed,{file:null,url:null,save:true,share:true});
  await page.waitForTimeout(5500);
  result.revoked=await page.evaluate(async url=>{try{await fetch(url);return false;}catch(_){return true;}},url);
  assert.equal(result.revoked,true);

  // 5) 실제 파일 선택으로 읽은 뒤 깨진 Gist 내용을 검토하면 이전 요약을 지우고 이유를 보여 준다.
  await page.locator('#backup-json-input').setInputFiles({name:'backup-b.json',mimeType:'application/json',buffer:Buffer.from(await page.evaluate(()=>window.__backupB))});
  await page.waitForFunction(()=>!document.getElementById('backup-restore-apply').disabled);
  assert.match(await text('backup-restore-summary'),/여행 2개/);
  result.broken=await page.evaluate(()=>{let thrown='';try{previewTravelBackupText('{bad',{filename:'GitHub Gist 백업',source:'gist'});}catch(e){thrown=e.message;}
    return {thrown:!!thrown,summary:document.getElementById('backup-restore-summary').textContent,feedback:document.getElementById('backup-restore-feedback').textContent,apply:document.getElementById('backup-restore-apply').disabled,pending:SulsulTravel.TravelBackupUI.state.pending};});
  assert.deepEqual({...result.broken,feedback:/^불러오지 못했습니다\. 기존 여행은 유지됩니다\./.test(result.broken.feedback)},{thrown:true,summary:'',feedback:true,apply:true,pending:null});

  // 6) 다시 파일을 골라 복원 버튼으로 적용한다.
  await page.locator('#backup-json-input').setInputFiles({name:'backup-b.json',mimeType:'application/json',buffer:Buffer.from(await page.evaluate(()=>window.__backupB))});
  await page.waitForFunction(()=>!document.getElementById('backup-restore-apply').disabled);
  await page.locator('#backup-restore-apply').click();await page.waitForFunction(()=>!SulsulTravel.TravelBackupUI.state.busy&&State.trips.length===2);
  result.restored=await page.evaluate(()=>({ids:State.trips.map(t=>t.id).sort(),feedback:document.getElementById('backup-restore-feedback').textContent}));
  assert.deepEqual(result.restored,{ids:['backup-b','backup-c'],feedback:'백업을 이 기기에 복원했습니다. 내 여행 목록에서 확인하세요.'});
  await closeBackup();

  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({passed:true,checks:'고정 모듈·인라인 없음·전역 이름, 공유 두 번 누름 1회, 다시 만들기 두 번 누름 1회, 닫으면 파일 해제, 깨진 Gist 뒤 이전 요약 지움, 파일 선택과 복원 적용',...result}));
}catch(error){console.error(error);console.log(JSON.stringify({passed:false,error:String(error.message||error).slice(0,600)}));process.exitCode=1;}
finally{await browser.close();}})();
