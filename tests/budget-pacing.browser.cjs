/* 일일 예산 소진 속도(Burn-Rate) 회귀 (v2.3.1, 계획 4단계 22차). 합성 여행만 쓰고 외부 호출은 막는다. 조작은 실제 클릭으로 한다.
 * 시간은 Playwright의 가짜 시계(page.clock)로 고정한다. 여행은 2031-07-01부터 3일, 기준 통화는 원화다.
 * 1) 예산이 없으면 가계부 HUD에 '목표 예산 설정하기'가 보이고, 누르면 초기 자산 창이 열린다. 거기서 900,000원을 저장하면
 *    HUD가 곧바로 켜진다(v2.3.0까지는 없는 필드 totalBudgetKrw를 읽어 예산을 정해도 늘 꺼져 있었다).
 * 2) 오늘 쓴 돈: 외화는 저장된 krw로(100달러 → ₩140,000), krw가 없으면 환율로, 수입은 빼고 센다.
 *    여행 전 항공권은 '오늘 전까지 쓴 돈'으로 권장 한도를 줄인다. 오늘 화면 HUD의 지출·미니 배지도 같은 값이다.
 * 3) 기준 통화가 외화인 예산(USD 1,000)은 원화로 바꾼다.
 * 4) 며칠째인지는 여행지 현지 날짜로 센다: 한국 시각 7/2 10:00은 리마에서 7/1 20:00이라 1일째이고, 기기 시간대가
 *    리마여도 7/2는 2일째다(v2.3.0은 각각 2일째·3일째로 셌다). 여행 전은 1일째, 끝난 뒤는 마지막 날이다.
 * 5) 권장 한도를 넘으면 '경고'로 바뀌고 막대는 100%에서 멈춘다.
 * 6) 예전 전역(calculateBudgetPacing·updateBudgetPacingHud)이 없고, 화면의 data-on-* 이름이 등록되어 있으며,
 *    320px에서 가로로 넘치지 않고 페이지 오류가 없다. */
const {chromium}=require('./helpers/playwright.cjs');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const types={'.html':'text/html; charset=utf-8','.js':'application/javascript','.mjs':'application/javascript','.css':'text/css','.png':'image/png','.json':'application/json','.woff2':'font/woff2','.ico':'image/x-icon','.webmanifest':'application/manifest+json','.svg':'image/svg+xml'};
const server=http.createServer((req,res) => {
  const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
  const file=path.resolve(root,'.'+(pathname==='/' ? '/index.html' : pathname));
  if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}
  fs.readFile(file,(error,content) => {if(error){res.writeHead(404).end();return;}res.setHeader('Cache-Control','no-store');res.setHeader('Content-Type',types[path.extname(file)] || 'application/octet-stream');res.end(content);});
});
const TRIP_ID='pacing-trip';
const seedTrip=(extra={})=>({id:TRIP_ID,title:'가상 예산 여행',startDate:'2031-07-01',durationDays:3,countries:['미국'],cities:['가상시'],timeZone:'Asia/Seoul',revision:0,currency:'KRW',activeCurrencies:['KRW','USD'],budget:0,journals:{},activityRecords:{},momentEntries:[],checklist:[],exchanges:[],
  expenses:[{id:'bp-e1',title:'달러 점심',amount:100,curr:'USD',krw:140000,date:'2031-07-01',type:'expense',cat:'food',payMethod:'card'},
            {id:'bp-e2',title:'환불 받은 돈',amount:50000,curr:'KRW',krw:50000,date:'2031-07-01',type:'income',cat:'etc',payMethod:'cash'},
            {id:'bp-e3',title:'원화 간식(krw 없음)',amount:10000,curr:'KRW',date:'2031-07-01',type:'expense',cat:'food',payMethod:'cash'},
            {id:'bp-e4',title:'미리 산 항공권',amount:300000,curr:'KRW',krw:300000,date:'2031-06-20',type:'expense',cat:'transport',payMethod:'card'}],
  days:[1,2,3].map(n=>({id:'bp-d'+n,dayNum:n,date:`2031-07-0${n}`,city:'가상시',spots:[]})),...extra});

const results=[];
async function check(name,run){try{results.push({name,passed:true,details:await run()});}catch(error){results.push({name,passed:false,error:String(error.stack||error).slice(0,1200)});}}

async function openPage(browser,origin,{timezoneId,clock,trip}){
  const context=await browser.newContext({viewport:{width:390,height:844},timezoneId,serviceWorkers:'block'});
  await context.addInitScript(seed=>{if(!sessionStorage.getItem('bp-seeded')){sessionStorage.setItem('bp-seeded','1');localStorage.setItem('st_demo_choice_v1','started');localStorage.setItem('st_trips_v2',JSON.stringify([seed]));}},trip);
  const page=await context.newPage(),errors=[];
  page.setDefaultTimeout(10000);
  page.on('pageerror',error=>errors.push(error.message));
  page.on('dialog',dialog=>dialog.accept());
  await page.clock.install({time:new Date(clock)});
  await page.route('**/*',route=>new URL(route.request().url()).hostname==='127.0.0.1'?route.continue():route.abort());
  await page.goto(origin+'/',{waitUntil:'load'});
  await page.waitForFunction(()=>window.SulsulShell?.started);
  await page.addStyleTag({content:'*,*::before,*::after{animation:none!important;transition:none!important;scroll-behavior:auto!important}'});
  await page.evaluate(id=>{openTripWorkspace(id);switchTab('expenses');},TRIP_ID);
  return {context,page,errors};
}

(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin=`http://127.0.0.1:${server.address().port}`;
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH || undefined});
  const {context,page,errors}=await openPage(browser,origin,{timezoneId:'Asia/Seoul',clock:'2031-07-01T12:00:00+09:00',trip:seedTrip()});
  const hud=()=>page.evaluate(()=>{const c=document.getElementById('budget-pacing-hud');const text=s=>c.querySelector(s)?.textContent.replace(/\s+/g,' ').trim()??null;
    const bar=c.querySelector('.pacing-progress-track');
    return {today:text('[data-pacing-today]'),daily:text('[data-pacing-daily]'),day:text('[data-pacing-day]'),badge:text('.pacing-badge'),setup:!!c.querySelector('[data-on-click="budget.initialFunds"]'),
      valuenow:bar?.getAttribute('aria-valuenow')??null,width:c.querySelector('.pacing-progress-bar')?.style.width??null};});
  const stored=()=>page.evaluate(async id=>JSON.parse(await TripRepository.readRaw()).find(t=>t.id===id),TRIP_ID);
  const settle=()=>page.evaluate(()=>TripRepository.idle());
  try{
    await check('예산이 없으면 설정 버튼이 보이고, 초기 자산 창에서 900,000원을 저장하면 HUD가 곧바로 켜진다',async()=>{
      const before=await hud();
      assert.equal(before.setup,true,'예산 설정 버튼');
      assert.equal(before.today,null);
      await page.locator('#budget-pacing-hud [data-on-click="budget.initialFunds"]').click();
      await page.waitForFunction(()=>!document.getElementById('modal-initial-funds').classList.contains('sheet-closed'));
      await page.locator('#init-fund-input-KRW').fill('900000');
      await page.locator('#modal-initial-funds [data-on-click="budget.save"]').click();
      await page.waitForFunction(()=>document.getElementById('modal-initial-funds').classList.contains('sheet-closed'));
      await settle();
      assert.equal((await stored()).budget,900000,'저장된 예산');
      const after=await hud();
      // 오늘(7/1) 쓴 돈 = 달러 점심 140,000(저장된 krw) + krw 없는 원화 간식 10,000. 수입 50,000은 빼고 센다.
      // 권장 한도 = (900,000 − 여행 전 항공권 300,000) ÷ 남은 3일 = 200,000.
      assert.deepEqual(after,{today:'₩150,000',daily:'₩200,000',day:'Day 1/3',badge:'적정 (균형 있는 소비)',setup:false,valuenow:'75',width:'75%'});
      return after;
    });

    await check('오늘 화면 HUD의 오늘 지출과 예산 미니 배지가 가계부와 같은 값이다',async()=>{
      await page.evaluate(()=>switchTab('today'));
      const out=await page.evaluate(()=>{const c=document.getElementById('today-overview-container');const text=s=>c.querySelector(s)?.textContent.replace(/\s+/g,' ').trim()??null;
        return {expense:text('.hud-card-expense .hud-card-val'),mini:text('.hud-pacing-mini .pacing-badge-mini'),rec:text('.hud-pacing-mini .pacing-rec-val'),title:c.querySelector('.hud-pacing-mini')?.title};});
      assert.deepEqual(out,{expense:'₩150,000',mini:'적정',rec:'권장 ₩200,000',title:'권장 일일 예산: ₩200,000 (적정 (균형 있는 소비))'});
      await page.evaluate(()=>switchTab('expenses'));
      return out;
    });

    await check('krw가 없는 외화는 환율로 바꾸고, 기준 통화가 외화인 예산은 원화로 바꾼다',async()=>{
      const out=await page.evaluate(()=>{const P=SulsulTravel.BudgetPacing,usd=getCurrencyRate('USD'),trip=getActiveTrip();
        return {usd,noKrw:P.expenseKrw({amount:10,curr:'USD'}),expectNoKrw:Math.round(10*usd),storedWins:P.expenseKrw({amount:10,curr:'USD',krw:13000}),legacyField:P.expenseKrw({amount:10,currency:'USD'}),
          usdBudget:P.calculate({...trip,currency:'USD',budget:1000}).totalBudgetKrw,expectUsdBudget:Math.round(1000*usd),
          explicitKrw:P.calculate({...trip,budget:1,budgetKrw:777000}).totalBudgetKrw,noBudget:P.calculate({...trip,budget:0}).totalBudgetKrw};});
      assert.ok(out.usd>1,'달러 환율');
      assert.equal(out.noKrw,out.expectNoKrw);
      assert.equal(out.storedWins,13000);
      assert.equal(out.legacyField,out.expectNoKrw,'예전 칸 currency도 읽는다');
      assert.equal(out.usdBudget,out.expectUsdBudget);
      assert.equal(out.explicitKrw,777000);
      assert.equal(out.noBudget,0);
      return out;
    });

    await check('며칠째인지는 여행지 현지 날짜로 센다(리마 여행을 한국 시각으로 볼 때, 여행 전·뒤)',async()=>{
      const out=await page.evaluate(()=>{const P=SulsulTravel.BudgetPacing,trip=getActiveTrip();
        const lima={...trip,timeZone:'America/Lima',budget:900000,expenses:[{id:'x',title:'저녁',amount:30,curr:'USD',krw:42000,date:'2031-07-01',type:'expense'}]};
        const pick=p=>({day:p.currentDayNum,remaining:p.remainingDays,today:p.todaySpentKrw,daily:p.dailyRecommendedBudget});
        return {lima:pick(P.calculate(lima,new Date('2031-07-02T10:00:00+09:00'))),
          seoulDay3:pick(P.calculate(trip,new Date('2031-07-03T09:00:00+09:00'))),
          before:pick(P.calculate(trip,new Date('2031-06-25T09:00:00+09:00'))),
          after:pick(P.calculate(trip,new Date('2031-07-10T09:00:00+09:00')))};});
      assert.deepEqual(out.lima,{day:1,remaining:3,today:42000,daily:300000});
      // 3일째: 앞서 쓴 돈 = 항공권 300,000 + 7/1 150,000 → (900,000 − 450,000) ÷ 1일.
      assert.deepEqual(out.seoulDay3,{day:3,remaining:1,today:0,daily:450000});
      assert.deepEqual(out.before,{day:1,remaining:3,today:150000,daily:200000});
      assert.deepEqual(out.after,{day:3,remaining:1,today:0,daily:450000});
      return out;
    });

    await check('권장 한도를 넘으면 경고로 바뀌고 막대는 100%에서 멈춘다',async()=>{
      const out=await page.evaluate(()=>{const trip=getActiveTrip();
        const heavy={...trip,expenses:[...trip.expenses,{id:'big',title:'큰 지출',amount:150000,curr:'KRW',krw:150000,date:'2031-07-01',type:'expense'}]};
        SulsulTravel.BudgetPacing.renderHud(heavy);
        const c=document.getElementById('budget-pacing-hud');
        const r={badge:c.querySelector('.pacing-badge').textContent.trim(),width:c.querySelector('.pacing-progress-bar').style.width,valuenow:c.querySelector('.pacing-progress-track').getAttribute('aria-valuenow'),today:c.querySelector('[data-pacing-today]').textContent};
        SulsulTravel.BudgetPacing.renderHud(trip);
        return r;});
      assert.deepEqual(out,{badge:'경고 (오늘 권장 예산 초과)',width:'100%',valuenow:'100',today:'₩300,000'});
      assert.equal((await hud()).today,'₩150,000','되돌린 화면');
      return out;
    });

    await check('예전 전역이 없고, 화면의 data-on-* 이름이 등록되어 있으며, 320px에서 가로로 넘치지 않는다',async()=>{
      const globals=await page.evaluate(()=>({calc:typeof window.calculateBudgetPacing,hud:typeof window.updateBudgetPacingHud,frozen:Object.isFrozen(SulsulTravel.BudgetPacing)}));
      assert.deepEqual(globals,{calc:'undefined',hud:'undefined',frozen:true});
      await page.setViewportSize({width:320,height:740});
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
      const names=await page.evaluate(()=>{const trip=getActiveTrip();const out=new Set();
        SulsulTravel.BudgetPacing.renderHud({...trip,budget:0});document.querySelectorAll('#budget-pacing-hud [data-on-click]').forEach(e=>out.add(e.dataset.onClick));
        SulsulTravel.BudgetPacing.renderHud(trip);return [...out];});
      assert.deepEqual(names,['budget.initialFunds']);
      assert.deepEqual(await page.evaluate(list=>list.filter(name=>!SulsulTravel.UiActions.has(name)),names),[]);
      await page.setViewportSize({width:390,height:844});
      return globals;
    });
  }finally{
    await context.close();
  }
  try{
    await check('기기 시간대가 리마여도 7/2는 2일째다(v2.3.0은 3일째로 셌다)',async()=>{
      const lima=await openPage(browser,origin,{timezoneId:'America/Lima',clock:'2031-07-02T10:00:00-05:00',trip:seedTrip({timeZone:'America/Lima',budget:900000})});
      try{
        const out=await lima.page.evaluate(()=>{const c=document.getElementById('budget-pacing-hud');return {day:c.querySelector('[data-pacing-day]')?.textContent.trim(),daily:c.querySelector('[data-pacing-daily]')?.textContent.trim(),
          noZone:SulsulTravel.BudgetPacing.calculate({...getActiveTrip(),timeZone:''}).currentDayNum};});
        // 2일째: 앞서 쓴 돈 = 항공권 300,000 + 7/1 150,000 → (900,000 − 450,000) ÷ 남은 2일.
        assert.deepEqual(out,{day:'Day 2/3',daily:'₩225,000',noZone:2});
        assert.deepEqual(lima.errors,[]);
        return out;
      }finally{await lima.context.close();}
    });
    await check('페이지 오류가 없다',async()=>{assert.deepEqual(errors,[]);return {errors:errors.length};});
  }finally{await browser.close();server.close();}
  const passed=results.every(result=>result.passed);
  console.log(JSON.stringify({passed,checks:results.length,results},null,2));
  process.exitCode=passed?0:1;
})().catch(error=>{console.error(error);process.exitCode=1;server.close();});
