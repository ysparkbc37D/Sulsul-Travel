/* AI 초안 검토 창(SulsulTravel.AiDraft, v2.3.6)을 실제 버튼으로 검사한다. 사용자 데이터를 쓰지 않고 Gemini 호출은 가로챈다.
 * - 영수증 검토의 '제안' 칸은 입력창에 실제로 들어갈 값(품목, 분류 한글 이름)을 보인다. v2.3.5는 food·flight 그대로였고 품목이 없었다.
 * - '초안 버리기'·'검토 후 적용' 버튼은 aiDraft.* 동작이고 인라인 처리기가 없다. 버린 뒤에는 다음 초안을 바로 시작할 수 있다.
 * - ✕·Esc로 닫아도 초안을 버린다. v2.3.5는 초안이 남아 다음 AI 요청이 모두 '열려 있는 AI 초안을 먼저…'로 막혔다.
 * - 키가 없을 때 일정 초안은 기기 안 추천 코스로 검토 창에 오고, Esc로 닫으면 버린 것으로 처리된다.
 * - 셸 입구(startAiDraftJob·approveActiveAiDraft …)는 모듈을 부르고, 320px에서 검토 창이 가로로 넘치지 않는다. */
const {chromium}=require('./helpers/playwright.cjs');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const server=http.createServer((req,res)=>{const file=path.resolve(root,'.'+new URL(req.url,'http://localhost').pathname.replace(/\/$/,'/index.html'));if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}fs.readFile(file,(err,data)=>{if(err){res.writeHead(404).end();return;}res.setHeader('Content-Type',({'.html':'text/html','.js':'application/javascript','.mjs':'application/javascript','.css':'text/css'})[path.extname(file)]||'application/octet-stream');res.end(data);});});
const reply=receipt=>({candidates:[{content:{parts:[{text:JSON.stringify(receipt)}]}}]});
const RECEIPTS=[
  {merchant:'가상 카페 (Test Cafe)',itemSummary:'커피 2잔',currency:'KRW',amount:9000,category:'food',date:'2030-09-14'},
  {merchant:'가상 버스',itemSummary:'시외버스 승차권',currency:'KRW',amount:12000,category:'flight',date:''}
];
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{})});const result={};
try{
  const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'}),page=await context.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&!/Failed to load resource/.test(m.text()))errors.push(m.text());});
  let next=0,calls=0;
  await page.route('**/*',route=>{const u=new URL(route.request().url());
    if(u.hostname==='127.0.0.1')return route.continue();
    if(u.hostname==='generativelanguage.googleapis.com'){calls++;return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(reply(RECEIPTS[next]))});}
    return route.abort();});
  await page.goto(`http://127.0.0.1:${server.address().port}/`,{waitUntil:'networkidle'});
  await page.evaluate(async()=>{window.alert=()=>{};window.confirm=()=>true;document.querySelectorAll('.sheet-container').forEach(e=>e.classList.add('sheet-closed'));
    State.trips=[{id:'review-test',title:'검토 여행',currency:'KRW',budget:500000,initialBalances:{KRW:500000},activeCurrencies:['KRW'],countries:['스페인'],cities:['마드리드'],journals:{},durationDays:2,startDate:'2030-09-14',endDate:'2030-09-15',
      days:[{dayNum:1,title:'첫날',date:'2030-09-14',spots:[]},{dayNum:2,title:'둘째 날',date:'2030-09-15',spots:[]}],expenses:[],checklist:[]}];
    State.activeTripId='review-test';await saveTrips();switchView('workspace');switchTab('expenses');
    State.geminiKey='AIzaSyTEST-not-a-real-key-000000000000';});

  const shape=await page.evaluate(()=>{const api=SulsulTravel.AiDraft,ui=SulsulTravel.UiActions;const buttons=[...document.querySelectorAll('#modal-ai-draft-review button')];
    return {frozen:Object.isFrozen(api),api:['renderReview','start','approve','reject','cancel','generateItinerary','generateJournal'].every(k=>typeof api[k]==='function'),
      inline:document.querySelectorAll('#modal-ai-draft-review [onclick]').length,
      actions:buttons.map(b=>b.dataset.onClick).filter(Boolean).sort(),
      registered:buttons.map(b=>b.dataset.onClick).filter(Boolean).every(name=>typeof ui.has==='function'?ui.has(name):true),
      entries:['startAiDraftJob','approveActiveAiDraft','rejectActiveAiDraft','cancelActiveAiJob','generateAiItinerary','generateAiJournalEssay'].every(n=>/SulsulTravel\.AiDraft\./.test(String(window[n]))),
      oldRender:typeof window.renderAiDraftReview};});
  assert.deepEqual(shape,{frozen:true,api:true,inline:0,actions:['aiDraft.approve','aiDraft.reject','shell.closeModal'],registered:true,entries:true,oldRender:'undefined'});
  result.shape=shape;

  const png=await page.evaluate(()=>{const cv=document.createElement('canvas');cv.width=600;cv.height=900;const x=cv.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,600,900);return cv.toDataURL('image/png').split(',')[1];});
  const scan=async index=>{next=index;await page.locator('#exp-tab-receipt-file').setInputFiles({name:`receipt-${index}.png`,mimeType:'image/png',buffer:Buffer.from(png,'base64')});
    await page.waitForFunction(()=>!!State.reviewAiJobId&&!document.getElementById('modal-ai-draft-review').classList.contains('sheet-closed'),null,{timeout:30000});
    return page.evaluate(()=>({title:document.getElementById('ai-draft-review-title').textContent,proposal:document.getElementById('ai-draft-review-proposal').textContent}));};

  // 1) 버스 영수증: 'flight'가 아니라 입력창에 들어갈 '교통'을 보이고, 버리기 버튼은 입력창을 건드리지 않는다.
  const bus=await scan(1);
  assert.deepEqual(bus,{title:'영수증 판독 결과 검토',proposal:'가상 버스\n품목: 시외버스 승차권\n12000 KRW\n분류: 교통'});
  await page.waitForTimeout(400);
  await page.locator('#modal-ai-draft-review [data-on-click="aiDraft.reject"]').click();
  const rejected=await page.evaluate(()=>({review:State.reviewAiJobId,closed:document.getElementById('modal-ai-draft-review').classList.contains('sheet-closed'),title:document.getElementById('exp-form-title').value,photos:SulsulTravel.ExpenseEditor.state.photos.length}));
  assert.deepEqual(rejected,{review:null,closed:true,title:'',photos:1});

  // 1-2) ✕로 닫아도 버린 것이다. v2.3.5에서는 초안이 남아 다음 영수증이 '열려 있는 AI 초안을 먼저…'로 막혔다.
  await scan(1);
  await page.waitForTimeout(400);
  await page.evaluate(()=>{window.reviewToasts=[];const original=showToast;window.restoreToast=()=>{showToast=original;};showToast=(m,...rest)=>{reviewToasts.push(String(m));return original(m,...rest);};});
  await page.locator('#modal-ai-draft-review button[aria-label="초안 검토 닫기"]').click();
  const closedByX=await page.evaluate(()=>{restoreToast();return {review:State.reviewAiJobId,active:State.activeAiJobId,closed:document.getElementById('modal-ai-draft-review').classList.contains('sheet-closed'),toasts:reviewToasts};});
  assert.deepEqual(closedByX,{review:null,active:null,closed:true,toasts:['AI 초안을 버렸습니다. 원본은 변경되지 않았습니다.']});
  result.closedByX=closedByX;

  // 2) 버린 뒤 바로 다음 영수증: 품목과 '식사'를 보이고, 적용 버튼이 입력창을 채운다.
  const cafe=await scan(0);
  assert.equal(cafe.proposal,'가상 카페 (Test Cafe)\n품목: 커피 2잔\n9000 KRW\n분류: 식사\n날짜: 2030-09-14');
  await page.setViewportSize({width:320,height:640});
  const narrow=await page.evaluate(()=>{const button=document.getElementById('btn-apply-ai-draft'),r=button.getBoundingClientRect();return {overflow:document.documentElement.scrollWidth>innerWidth,inside:r.left>=0&&r.right<=innerWidth,height:r.height};});
  assert.equal(narrow.overflow,false);assert.equal(narrow.inside,true);assert.ok(narrow.height>=44);
  await page.setViewportSize({width:390,height:844});
  await page.waitForTimeout(400);
  await page.locator('#btn-apply-ai-draft').click();
  await page.waitForFunction(()=>document.getElementById('exp-form-amount').value==='9000',null,{timeout:10000});
  const applied=await page.evaluate(()=>({review:State.reviewAiJobId,title:document.getElementById('exp-form-title').value,cat:SulsulTravel.ExpenseEditor.state.selectedCat,expenseOpen:!document.getElementById('modal-expense').classList.contains('sheet-closed')}));
  assert.deepEqual(applied,{review:null,title:'가상 카페 (Test Cafe) · 커피 2잔',cat:'meal',expenseOpen:true});
  assert.equal(calls,3);
  result.receipt={bus:bus.proposal,cafe:cafe.proposal,applied};

  // 3) 키가 없으면 일정 초안은 기기 안 추천 코스로 검토 창에 온다. Esc로 닫으면 버린 것이고 일정은 그대로다.
  await page.evaluate(()=>{closeModal('modal-expense',true);State.geminiKey='';try{localStorage.removeItem('st_gemini_key');}catch(_){}switchTab('plan');});
  await page.evaluate(()=>{document.getElementById('ai-trip-prompt').value='합성 테마';generateAiItinerary();});
  await page.waitForFunction(()=>!!State.reviewAiJobId,null,{timeout:30000});
  const itinerary=await page.evaluate(()=>({title:document.getElementById('ai-draft-review-title').textContent,proposal:document.getElementById('ai-draft-review-proposal').textContent.split('\n')[0],loader:document.getElementById('ai-trip-loading').classList.contains('hidden')}));
  assert.equal(itinerary.title,'스마트 30분 추천 일정 검토');assert.match(itinerary.proposal,/^2일 · \d+개 일정$/);assert.equal(itinerary.loader,true);
  assert.equal(calls,3,'키가 없으면 외부 호출을 하지 않는다');
  await page.waitForTimeout(400);
  await page.keyboard.press('Escape');
  await page.waitForFunction(()=>document.getElementById('modal-ai-draft-review').classList.contains('sheet-closed'),null,{timeout:5000});
  const escaped=await page.evaluate(()=>({review:State.reviewAiJobId,active:State.activeAiJobId,spots:getActiveTrip().days.reduce((n,d)=>n+d.spots.length,0)}));
  assert.deepEqual(escaped,{review:null,active:null,spots:0});
  // Esc로 버린 뒤 같은 요청을 다시 하면 막히지 않고 새 검토 창이 열린다.
  await page.evaluate(()=>generateAiItinerary());
  await page.waitForFunction(()=>!!State.reviewAiJobId&&!document.getElementById('modal-ai-draft-review').classList.contains('sheet-closed'),null,{timeout:30000});
  await page.evaluate(()=>rejectActiveAiDraft());
  result.itinerary={...itinerary,escaped,again:true};

  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({passed:true,checks:'API 고정·셸 입구·예전 전역 없음·버튼 위임, 영수증 검토 품목·분류 한글(교통·식사), 버리기 버튼 뒤 입력창 그대로·바로 다음 초안, 적용 버튼 입력창 채움, 320px, 키 없는 일정 초안 추천 코스·외부 호출 없음, Esc 버리기',...result}));
}catch(error){console.error(error);console.log(JSON.stringify({passed:false,error:String(error.message||error).slice(0,600)}));process.exitCode=1;}
finally{await browser.close();server.close();}})();
