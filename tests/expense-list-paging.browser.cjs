/* 지출 목록 나눠 그리기 회귀(v2.6.9). 합성 지출만 쓰고 실제 클릭·스크롤·키 입력으로 확인한다.
 * 1) 3,000건이어도 처음에는 60건만 그리고, 남은 건수를 버튼에 적는다. 다른 탭·환전 보기에서는 저절로 늘지 않는다.
 * 2) 아래로 내리면 순서대로 빠짐없이 이어 그리고, 끝까지 가면 버튼이 사라진다.
 * 3) 버튼을 키보드로 누르면 새로 나온 첫 지출로 초점이 간다.
 * 4) 이어 그린 뒤쪽 지출의 편집·삭제가 그 지출에 적용되고, 저장 뒤에도 펼친 건수가 남는다.
 * 5) 다른 여행을 열면 처음부터 그린다. 60건 이하는 버튼이 없다. */
const {chromium}=require('./helpers/playwright.cjs');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const types={'.html':'text/html; charset=utf-8','.js':'application/javascript','.mjs':'application/javascript','.css':'text/css','.png':'image/png','.json':'application/json','.woff2':'font/woff2','.ico':'image/x-icon','.webmanifest':'application/manifest+json','.svg':'image/svg+xml'};
const server=http.createServer((req,res)=>{
  const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname),file=path.resolve(root,'.'+(pathname==='/'?'/index.html':pathname));
  if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}
  fs.readFile(file,(error,content)=>{if(error){res.writeHead(404).end();return;}res.setHeader('Cache-Control','no-store');res.setHeader('Content-Type',types[path.extname(file)]||'application/octet-stream');res.end(content);});
});
const results=[];
async function check(name,run){try{results.push({name,passed:true,details:await run()});}catch(error){results.push({name,passed:false,error:String(error.stack||error).slice(0,1200)});}}

(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin=`http://127.0.0.1:${server.address().port}`,browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH});
  const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block',timezoneId:'Asia/Seoul'}),page=await context.newPage(),errors=[];
  page.setDefaultTimeout(8000);page.on('pageerror',error=>errors.push(error.message));
  await context.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
  try{
    await page.goto(origin+'/',{waitUntil:'networkidle'});await page.waitForFunction(()=>window.SulsulShell?.started);
    await page.addStyleTag({content:'*,*::before,*::after{animation:none!important;transition:none!important;scroll-behavior:auto!important}'});
    const seed=(count,id='page-big')=>page.evaluate(async({count,id})=>{
      const make=(id,title,n)=>({id,title,startDate:'2030-08-01',durationDays:2,timeZone:'Asia/Seoul',countries:['일본'],cities:['가상시'],revision:0,currency:'JPY',activeCurrencies:['KRW','JPY'],budget:1000000,
        days:[1,2].map(d=>({id:id+'-d'+d,dayNum:d,date:'2030-08-0'+d,city:'가상시',spots:[]})),journals:{},activityRecords:{},momentEntries:[],checklist:[],exchanges:[],
        expenses:Array.from({length:n},(_,i)=>({id:id+'-e'+i,title:'가상 지출 '+i,amount:100+i,curr:'JPY',krw:900+i,date:'2030-08-01',cat:'food',payMethod:'card',type:'expense'}))});
      State.trips=await TripRepository.saveAll([make(id,'가상 많은 지출',count),make('page-small','가상 적은 지출',3)]);
      openTripWorkspace(id);switchTab('expenses');scrollTo(0,0);
    },{count,id});
    const rows=()=>page.locator('.expense-entry').count(),more=page.locator('#exp-list-more');
    const indexes=()=>page.locator('.expense-entry-open').evaluateAll(list=>list.map(element=>Number(element.dataset.index)));
    const settle=()=>page.waitForTimeout(250);

    await check('3,000건도 60건만 그리고, 보이지 않는 동안에는 늘지 않는다',async()=>{
      await seed(3000);await settle();assert.equal(await rows(),60);assert.match(await more.textContent(),/60건 더 보기 · 남은 2,940건/);
      assert.equal(await page.textContent('#exp-count-badge'),'3000','건수와 합계는 전체로 센다');
      await page.evaluate(()=>switchTab('plan'));await page.evaluate(()=>scrollTo(0,document.documentElement.scrollHeight));await settle();assert.equal(await rows(),60);
      await page.evaluate(()=>switchTab('expenses'));await page.locator('#exp-view-tab-exchanges').click();await page.evaluate(()=>scrollTo(0,document.documentElement.scrollHeight));await settle();assert.equal(await rows(),60);
      await page.locator('#exp-view-tab-expenses').click();
    });

    await check('아래로 내리면 빠짐없이 이어 그리고 끝에서 버튼이 사라진다',async()=>{
      await seed(150);await settle();assert.equal(await rows(),60);
      for(let i=0;i<20&&await more.count();i++){await page.mouse.move(200,400);await page.mouse.wheel(0,2500);await settle();}
      assert.equal(await more.count(),0);assert.deepEqual(await indexes(),Array.from({length:150},(_,i)=>i));
      const last=page.locator('.expense-entry').last();assert.match(await last.textContent(),/가상 지출 149/);
    });

    await check('뒤쪽 지출의 편집·삭제가 그 지출에 적용되고 펼친 건수가 남는다',async()=>{
      await page.locator('.expense-entry-open[data-index="140"]').click();assert.equal(await page.locator('#exp-form-title').inputValue(),'가상 지출 140');
      await page.locator('#exp-form-title').fill('고친 지출');assert.equal(await page.evaluate(()=>SulsulTravel.ExpenseEditor.save()),true);await settle();
      assert.equal(await page.evaluate(()=>getActiveTrip().expenses[140].title),'고친 지출');assert.equal(await rows(),150);
      assert.match(await page.locator('.expense-entry-open[data-index="140"]').textContent(),/고친 지출/);
      await page.locator('[data-on-click="expenses.remove"][data-index="145"]').click();await page.locator('#confirm-delete-btn').click();await page.waitForFunction(()=>getActiveTrip().expenses.length===149);await settle();
      assert.equal(await page.evaluate(()=>getActiveTrip().expenses.some(item=>item.id==='page-big-e145')),false);assert.equal(await rows(),149);
    });

    await check('다른 여행을 열면 처음부터 그리고, 적은 지출에는 버튼이 없다',async()=>{
      await page.evaluate(()=>{openTripWorkspace('page-small');switchTab('expenses');});await settle();assert.equal(await rows(),3);assert.equal(await more.count(),0);
      // 앱이 이 여행에서 보던 깊은 위치를 되살리면 한 묶음이 더 이어질 수 있다. 펼친 149건을 한꺼번에 다시 그리지는 않는다.
      await page.evaluate(()=>{openTripWorkspace('page-big');switchTab('expenses');});await settle();assert.ok(await rows()<=120,String(await rows()));
    });

    await check('버튼을 키보드로 누르면 새로 나온 첫 지출로 초점이 간다',async()=>{
      await seed(150,'page-key');await settle();assert.equal(await rows(),60);
      // 저절로 이어 그리기가 먼저 일어나지 않게 초점만 옮긴다(스크롤 없음).
      await more.evaluate(element=>element.focus({preventScroll:true}));await page.keyboard.press('Enter');await page.waitForFunction(()=>document.querySelectorAll('.expense-entry').length>=120);
      assert.equal(await page.evaluate(()=>document.activeElement.dataset.index),'60');
    });

    await check('페이지 오류가 없고 가로로 넘치지 않는다',async()=>{assert.deepEqual(errors,[]);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);});
  }finally{await browser.close();server.close();}
  const passed=results.every(result=>result.passed);console.log(JSON.stringify({passed,results},null,2));if(!passed)process.exitCode=1;
})().catch(error=>{console.error(error);process.exitCode=1;});
