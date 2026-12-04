/* 사진 용량 최적화 창(SulsulTravel.PhotoOptimizationUI, v2.4.1)을 실제 버튼으로 검사한다. 가상 주소(travel.test)에서
 * 앱 파일만 내려주고 다른 외부 요청은 막는다. 합성 사진만 쓰고 사용자 데이터를 쓰지 않는다.
 * - 모듈은 고정되어 있고 최적화·확대 비교 창에는 인라인 처리기가 없다(photoOptimization.* 동작). 예전 전역 이름은 그대로 불린다.
 * - 적용을 마치면 요약 줄도 지운다. v2.4.0은 목록이 비었는데 '1장 선택 · … 절감'이 남았다.
 * - '이전 보관본 정리 다시 시도'를 두 번 눌러도 정리는 한 번만 돌고, 성공하면 성공 안내를 보여 준다.
 *   v2.4.0은 정리를 두 번 돌렸고 성공한 뒤에도 '정리를 마치지 못했습니다'가 남았다.
 * - 정리가 남은 채 창을 다시 열면 남은 정리를 알려 준다. v2.4.0은 버튼만 보이고 설명이 없었다. */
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
  // 글자 없는 잡음 사진 한 장(1000×1500, JPEG 97%)은 확실히 줄어든다.
  await page.evaluate(async()=>{
    const canvas=document.createElement('canvas');canvas.width=1000;canvas.height=1500;const ctx=canvas.getContext('2d'),image=ctx.createImageData(1000,1500);let random=123;
    for(let i=0;i<image.data.length;i+=4){random=(Math.imul(random,1664525)+1013904223)|0;const noise=(random>>>24)%15;image.data[i]=246-noise;image.data[i+1]=245-noise;image.data[i+2]=241-noise;image.data[i+3]=255;}ctx.putImageData(image,0,0);
    const source=canvas.toDataURL('image/jpeg',.97);
    const trip={id:'photo-ui',title:'가상 사진 여행',startDate:'2030-05-01',endDate:'2030-05-01',countries:['대한민국'],cities:['서울'],currency:'KRW',revision:0,days:[{id:'photo-day',date:'2030-05-01',dayNum:1,city:'서울',title:'첫날',spots:[]}],journals:{0:{id:'photo-journal',dayId:'photo-day',date:'2030-05-01',text:'가상 회고',photos:[source],coverIndex:0}},activityRecords:{},momentEntries:[],expenses:[],checklist:[]};
    State.trips=await TripRepository.saveAll([trip]);State.activeTripId=trip.id;window.__source=source;
  });
  const text=id=>page.evaluate(id=>document.getElementById(id).textContent,id);
  const openPreview=async()=>{await page.evaluate(()=>openPhotoOptimization());await page.waitForTimeout(400);
    await page.locator('#photo-opt-preview').click();await page.waitForFunction(()=>['ready','idle'].includes(SulsulTravel.PhotoOptimizationUI.state.phase));
    assert.equal(await page.evaluate(()=>SulsulTravel.PhotoOptimizationUI.state.phase),'ready',await text('photo-opt-feedback'));};

  // 1) 모양: 고정 모듈, 인라인 처리기 없음, 예전 전역 이름
  await openPreview();
  await page.locator('#photo-opt-list .photo-opt-row').first().getByRole('button',{name:'확대 비교'}).click();await page.waitForTimeout(400);
  result.shape=await page.evaluate(()=>({frozen:Object.isFrozen(SulsulTravel.PhotoOptimizationUI),
    inline:document.querySelectorAll('#modal-photo-optimization [onclick],#modal-photo-optimization [onchange],#modal-photo-comparison [onclick]').length,
    actions:document.querySelectorAll('#modal-photo-optimization [data-on-click^="photoOptimization."],#modal-photo-optimization [data-on-change^="photoOptimization."],#modal-photo-comparison [data-on-click^="photoOptimization."]').length,
    globals:['openPhotoOptimization','closePhotoOptimization'].every(n=>typeof window[n]==='function'),
    oldInternals:['PhotoOptimizeUI','previewPhotoOptimization','applyPhotoOptimization','retryPhotoOptimizationCleanup','invalidatePhotoOptimizationPreview','showPhotoOptimizationComparison','photoOptimizeBusy'].filter(n=>n in window)}));
  assert.deepEqual(result.shape,{frozen:true,inline:0,actions:10,globals:true,oldInternals:[]});
  await page.locator('#modal-photo-comparison').getByRole('button',{name:'닫기',exact:true}).click();
  assert.equal(await page.evaluate(()=>document.getElementById('modal-photo-comparison').classList.contains('sheet-closed')),true);
  // 읽기 기준을 바꾸면(실제 change) 후보와 요약을 지운다.
  await page.locator('#photo-opt-policy').selectOption('document');
  result.invalidated=await page.evaluate(()=>({items:SulsulTravel.PhotoOptimizationUI.state.items.length,summary:document.getElementById('photo-opt-summary').textContent,apply:document.getElementById('photo-opt-apply').disabled}));
  assert.deepEqual(result.invalidated,{items:0,summary:'',apply:true});
  await page.locator('#photo-opt-close').click();
  assert.equal(await page.evaluate(()=>document.getElementById('modal-photo-optimization').classList.contains('sheet-closed')),true);

  // 2) 적용을 마치면 요약 줄이 남지 않는다. 정리 실패는 다시 시도 버튼과 안내로 알린다.
  await openPreview();
  assert.match(await text('photo-opt-summary'),/1장 선택/);
  await page.evaluate(()=>{window.__cleanup={calls:0,fail:true,original:SulsulTravel.PhotoCleanup};
    SulsulTravel.PhotoCleanup={...window.__cleanup.original,cleanup:async()=>{window.__cleanup.calls++;await new Promise(r=>setTimeout(r,200));if(window.__cleanup.fail)throw new Error('합성 정리 실패');}};});
  await page.locator('#photo-opt-apply').click();await page.waitForFunction(()=>SulsulTravel.PhotoOptimizationUI.state.phase==='done');
  result.done=await page.evaluate(()=>({summary:document.getElementById('photo-opt-summary').textContent,list:document.getElementById('photo-opt-list').children.length,
    feedback:document.getElementById('photo-opt-feedback').textContent,cleanupShown:!document.getElementById('photo-opt-cleanup').hidden,
    saved:getActiveTrip().journals[0].photos[0]!==window.__source}));
  assert.deepEqual({...result.done,feedback:/정리를 마치지 못했습니다/.test(result.done.feedback)},{summary:'',list:0,feedback:true,cleanupShown:true,saved:true});

  // 3) 정리가 남은 채 창을 다시 열면 남은 정리를 알린다.
  await page.waitForTimeout(400);await page.locator('#photo-opt-close').click();
  await page.evaluate(()=>openPhotoOptimization());await page.waitForTimeout(400);
  result.reopen=await page.evaluate(()=>({feedback:document.getElementById('photo-opt-feedback').textContent,cleanupShown:!document.getElementById('photo-opt-cleanup').hidden}));
  assert.deepEqual({...result.reopen,feedback:/정리가 남았습니다/.test(result.reopen.feedback)},{feedback:true,cleanupShown:true});

  // 4) 다시 시도를 두 번 눌러도 정리는 한 번만 돌고, 성공하면 성공 안내로 바꾼다.
  await page.evaluate(()=>{window.__cleanup.fail=false;window.__cleanup.calls=0;});
  await page.locator('#photo-opt-cleanup').dblclick();
  assert.equal(await page.evaluate(()=>document.getElementById('photo-opt-cleanup').disabled),true);
  await page.waitForFunction(()=>!SulsulTravel.PhotoOptimizationUI.state.cleaning);
  result.retry=await page.evaluate(()=>({calls:window.__cleanup.calls,feedback:document.getElementById('photo-opt-feedback').textContent,cleanupShown:!document.getElementById('photo-opt-cleanup').hidden,pending:SulsulTravel.PhotoOptimizationUI.state.cleanup}));
  assert.deepEqual(result.retry,{calls:1,feedback:'이전 보관본 정리를 마쳤습니다.',cleanupShown:false,pending:null});
  await page.evaluate(()=>{SulsulTravel.PhotoCleanup=window.__cleanup.original;});
  // 다시 열면 남은 정리가 없으므로 기본 안내로 돌아간다.
  await page.waitForTimeout(400);await page.locator('#photo-opt-close').click();await page.evaluate(()=>openPhotoOptimization());await page.waitForTimeout(400);
  assert.equal(await text('photo-opt-feedback'),'미리보기에서 예상 용량과 확대 이미지를 확인하세요.');

  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({passed:true,checks:'고정 모듈·인라인 없음·예전 전역, 확대 비교·닫기·기준 변경, 적용 후 요약 정리, 정리 실패 안내와 다시 열기 안내, 두 번 누른 정리 다시 시도 1회와 성공 안내',...result}));
}catch(error){console.error(error);console.log(JSON.stringify({passed:false,error:String(error.message||error).slice(0,600)}));process.exitCode=1;}
finally{await browser.close();}})();
