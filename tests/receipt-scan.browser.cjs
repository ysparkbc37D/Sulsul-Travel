/* 영수증 사진 판독(SulsulTravel.ReceiptScan, v2.3.5)을 검사한다. 사용자 데이터를 쓰지 않고, Gemini 호출은 가로채 가짜 응답을 준다.
 * - 판독 성공: 사진이 inline_data로 실리고(data: 머리 없음), 검토 승인 뒤 입력창에 상호·품목·금액·통화·날짜·분류가 채워진다.
 * - 잘못된 키(400)는 모델 하나만 부르고 키 확인을 안내한다. 사용 한도(429)는 한도를 안내한다(v2.3.4에서는 둘 다 모델 셋을 부르고 일반 실패 문구였다).
 * - 예전 전역(callGeminiVisionApiWithFallback)이 없고, 영수증 입력·버튼은 expenses.receipt* 동작으로 잇는다. */
const {chromium}=require('./helpers/playwright.cjs');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const server=http.createServer((req,res)=>{const file=path.resolve(root,'.'+new URL(req.url,'http://localhost').pathname.replace(/\/$/,'/index.html'));if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}fs.readFile(file,(err,data)=>{if(err){res.writeHead(404).end();return;}res.setHeader('Content-Type',({'.html':'text/html','.js':'application/javascript','.mjs':'application/javascript','.css':'text/css'})[path.extname(file)]||'application/octet-stream');res.end(data);});});
const RECEIPT={merchant:'가상 카페 (Test Cafe)',itemSummary:'커피 2잔',currency:'EUR',amount:7.5,category:'food',date:'2026-09-14'};
const SCENARIOS=[
  {name:'ok',status:200,body:{candidates:[{content:{parts:[{text:JSON.stringify(RECEIPT)}]}}]}},
  {name:'badKey',status:400,body:{error:{code:400,message:'API key not valid. Please pass a valid API key.',status:'INVALID_ARGUMENT'}}},
  {name:'quota',status:429,body:{error:{code:429,message:'Resource has been exhausted',status:'RESOURCE_EXHAUSTED'}}}
];
async function setup(page,port){
  await page.goto(`http://127.0.0.1:${port}/`,{waitUntil:'networkidle'});
  await page.evaluate(async()=>{window.alert=()=>{};window.confirm=()=>true;document.querySelectorAll('.sheet-container').forEach(e=>e.classList.add('sheet-closed'));
    State.trips=[{id:'receipt-test',title:'영수증 여행',currency:'KRW',budget:500000,initialBalances:{KRW:500000,EUR:100},activeCurrencies:['KRW','EUR'],countries:['스페인'],cities:['마드리드'],journals:{},days:[{dayNum:1,title:'첫날',date:'2026-09-14',spots:[]}],expenses:[],checklist:[]}];
    State.activeTripId='receipt-test';await saveTrips();switchView('workspace');switchTab('expenses');
    State.geminiKey='AIzaSyTEST-not-a-real-key-000000000000';
    window.receiptToasts=[];const original=showToast;showToast=(m,...rest)=>{receiptToasts.push(`${rest[0]?.mark||''}|${m}`);return original(m,...rest);};});
  return page.evaluate(()=>{const cv=document.createElement('canvas');cv.width=600;cv.height=900;const x=cv.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,600,900);x.fillStyle='#000';x.font='40px sans-serif';x.fillText('TOTAL 7.50 EUR',60,120);return cv.toDataURL('image/png').split(',')[1];});
}
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{})});const result={};
try{
  for(const scenario of SCENARIOS){
    const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'}),page=await context.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&!/Failed to load resource/.test(m.text()))errors.push(m.text());});
    const requests=[];
    await page.route('**/*',route=>{const request=route.request(),u=new URL(request.url());
      if(u.hostname==='127.0.0.1')return route.continue();
      if(u.hostname==='generativelanguage.googleapis.com'){requests.push({key:request.headers()['x-goog-api-key'],body:JSON.parse(request.postData()||'{}')});return route.fulfill({status:scenario.status,contentType:'application/json',body:JSON.stringify(scenario.body)});}
      return route.abort();});
    const png=await setup(page,server.address().port);
    if(scenario.name==='ok'){
      const shape=await page.evaluate(()=>{const api=SulsulTravel.ReceiptScan;return {frozen:Object.isFrozen(api),api:['trigger','handleFile','readDraft','applyDraft'].every(k=>typeof api[k]==='function'),oldVision:typeof window.callGeminiVisionApiWithFallback,
        inputs:['exp-tab-receipt-camera','exp-tab-receipt-file','exp-receipt-camera','exp-receipt-file'].map(id=>document.getElementById(id)?.dataset.onChange),
        inline:[...document.querySelectorAll('#modal-expense [onclick],#modal-expense [onchange],#tab-content-expenses [onclick],#tab-content-expenses [onchange]')].length,
        alias:SulsulTravel.handleReceiptScan===SulsulTravel.ReceiptScan.handleFile};});
      assert.deepEqual(shape,{frozen:true,api:true,oldVision:'undefined',inputs:Array(4).fill('expenses.receiptFile'),inline:0,alias:true});
      result.shape=shape;
    }
    await page.locator('#exp-tab-receipt-file').setInputFiles({name:'receipt.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
    if(scenario.name==='ok'){
      await page.waitForFunction(()=>!!State.reviewAiJobId,null,{timeout:30000});
      const sent=requests[0].body.contents[0].parts;
      assert.equal(requests.length,1);assert.equal(requests[0].key,'AIzaSyTEST-not-a-real-key-000000000000');
      assert.equal(sent[0].text,await page.evaluate(()=>SulsulTravel.ReceiptScan.PROMPT));
      assert.ok(['image/jpeg','image/png','image/webp'].includes(sent[1].inline_data.mime_type));
      assert.ok(sent[1].inline_data.data.length>100&&!sent[1].inline_data.data.startsWith('data:'),'사진은 data: 머리 없이 싣는다');
      await page.evaluate(()=>approveActiveAiDraft());
      await page.waitForFunction(()=>document.getElementById('exp-form-amount').value!=='',null,{timeout:10000});
      const form=await page.evaluate(()=>({title:document.getElementById('exp-form-title').value,memo:document.getElementById('exp-form-memo').value,amount:document.getElementById('exp-form-amount').value,curr:document.getElementById('exp-form-curr').value,date:document.getElementById('exp-form-date').value,cat:SulsulTravel.ExpenseEditor.state.selectedCat,photos:SulsulTravel.ExpenseEditor.state.photos.length,open:!document.getElementById('modal-expense').classList.contains('sheet-closed'),loader:document.getElementById('receipt-scan-loading').classList.contains('hidden'),saveDisabled:document.getElementById('exp-form-submit-btn').disabled}));
      assert.deepEqual(form,{title:'가상 카페 (Test Cafe) · 커피 2잔',memo:'[품목 내역] 커피 2잔',amount:'7.5',curr:'EUR',date:'2026-09-14',cat:'meal',photos:1,open:true,loader:true,saveDisabled:false});
      const saved=await page.evaluate(async()=>({ok:await SulsulTravel.ExpenseEditor.save(),expense:(({title,curr,amount,cat})=>({title,curr,amount,cat}))(getActiveTrip().expenses[0])}));
      assert.deepEqual(saved,{ok:true,expense:{title:'가상 카페 (Test Cafe) · 커피 2잔',curr:'EUR',amount:7.5,cat:'meal'}});
      result.ok={requests:requests.length,form,saved:saved.ok};
    }else{
      await page.waitForFunction(()=>receiptToasts.some(t=>t.startsWith('alert|')),null,{timeout:60000});
      const after=await page.evaluate(()=>({toast:receiptToasts.find(t=>t.startsWith('alert|')),title:document.getElementById('exp-form-title').value,photos:SulsulTravel.ExpenseEditor.state.photos.length,loader:document.getElementById('receipt-scan-loading').classList.contains('hidden'),saveDisabled:document.getElementById('exp-form-submit-btn').disabled}));
      const expected=scenario.name==='badKey'?{calls:1,toast:'alert|등록한 Gemini API 키를 확인해 주세요.'}:{calls:3,toast:'alert|AI 사용 한도에 도달했습니다. 잠시 후 다시 시도해 주세요.'};
      assert.equal(requests.length,expected.calls,`${scenario.name}: 호출 수`);
      assert.deepEqual(after,{toast:expected.toast,title:'',photos:1,loader:true,saveDisabled:false},`${scenario.name}: 사진은 남고 입력값은 그대로`);
      result[scenario.name]={calls:requests.length,toast:after.toast};
    }
    assert.deepEqual(errors,[],`${scenario.name}: 콘솔 오류`);
    await context.close();
  }
  console.log(JSON.stringify({passed:true,checks:'API 고정·예전 전역 없음·입력 4곳 위임·별칭, 판독 성공(inline_data·키 머리·검토 승인·입력창 채움·저장), 잘못된 키 1회·키 안내, 사용 한도 안내, 실패 때 사진 유지·입력값 그대로',...result}));
}catch(error){console.error(error);console.log(JSON.stringify({passed:false,error:String(error.message||error).slice(0,600)}));process.exitCode=1;}
finally{await browser.close();server.close();}})();
