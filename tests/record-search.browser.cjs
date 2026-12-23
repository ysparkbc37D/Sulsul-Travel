/* 지출 찾기와 홈의 장소 검색(v2.7.9). 합성 여행만 쓰고 실제 입력·클릭으로 확인한다.
 * 1) 지출이 10건 이하면 찾기 칸이 없고, 넘으면 보인다. 찾은 건수와 합계를 알린다. 환전 보기에서는 숨는다.
 * 2) 찾은 목록에서 편집·삭제가 그 지출에 적용되고, 되돌리면 검색이 남는다. 60건이 넘으면 이어 그린다.
 * 3) 찾는 중에 새 지출을 저장하면 검색을 풀어 그 지출을 보인다. 다른 여행을 열면 검색이 풀린다.
 * 4) 홈에서 일정에 넣은 장소 이름으로 찾으면 그 여행과 장소가 나오고, 누르면 그날 계획의 그 장소를 보여 준다(완료해 접힌 것도).
 * 5) 공유 사본의 HTML은 글자로만 보이고, 320px에서 넘치지 않는다. */
const {chromium}=require('./helpers/playwright.cjs');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const root=path.resolve(process.env.SULSUL_TEST_ROOT||path.join(__dirname,'..'));
const types={'.html':'text/html; charset=utf-8','.js':'application/javascript','.mjs':'application/javascript','.css':'text/css','.png':'image/png','.json':'application/json','.woff2':'font/woff2','.ico':'image/x-icon','.webmanifest':'application/manifest+json','.svg':'image/svg+xml'};
const server=http.createServer((req,res)=>{
  const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname),file=path.resolve(root,'.'+(pathname==='/'?'/index.html':pathname));
  if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}
  fs.readFile(file,(error,content)=>{if(error){res.writeHead(404).end();return;}res.setHeader('Cache-Control','no-store');res.setHeader('Content-Type',types[path.extname(file)]||'application/octet-stream');res.end(content);});
});
const results=[];
async function check(name,run){try{results.push({name,passed:true,details:await run()});}catch(error){results.push({name,passed:false,error:String(error.stack||error).slice(0,900)});}}
(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin=`http://127.0.0.1:${server.address().port}`,browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH});
  const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block',timezoneId:'Asia/Seoul'}),page=await context.newPage(),errors=[];
  page.setDefaultTimeout(8000);page.on('pageerror',error=>errors.push(error.message));page.on('dialog',dialog=>dialog.accept());
  await context.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
  try{
    await page.goto(origin+'/',{waitUntil:'networkidle'});await page.waitForFunction(()=>window.SulsulShell?.started);
    await page.addStyleTag({content:'*,*::before,*::after{animation:none!important;transition:none!important;scroll-behavior:auto!important}'});
    await page.evaluate(async()=>{
      const make=(id,title,month,count,spots)=>({id,title,startDate:`2030-0${month}-01`,durationDays:3,timeZone:'Asia/Seoul',countries:['일본'],cities:['가상시'],revision:0,currency:'JPY',activeCurrencies:['KRW','JPY'],budget:1000000,
        days:[1,2,3].map(d=>({id:id+'-d'+d,dayNum:d,date:`2030-0${month}-0${d}`,city:'가상시',title:'하루 '+d,spots:(spots[d]||[]).map((spot,n)=>({id:`${id}-s${d}${n}`,time:`1${n}:00`,...spot}))})),journals:{},activityRecords:{},momentEntries:[],checklist:[],exchanges:[],
        expenses:Array.from({length:count},(_,i)=>({id:id+'-e'+i,title:i%2?'가상 버스 '+i:'가상 라멘 '+i,amount:1000+i,curr:'JPY',krw:10000,date:`2030-0${month}-0${i%3+1}`,cat:i%2?'transport':'food',payMethod:'card',type:'expense'}))});
      State.trips=await TripRepository.saveAll([make('many','가상 많은 여행',8,200,{3:[{title:'일반 장소'},...Array.from({length:8},(_,n)=>({title:'사이 장소 '+n})),{title:'파란고래 <img src=x onerror="window.__xss=1"> 식당'}]}),
        make('few','가상 적은 여행',7,10,{2:[{title:'파란고래 카페',completed:true},{title:'파란고래 취소',cancelled:true}]})]);
      SulsulTravel.HubView.updateFilterDropdowns();SulsulTravel.HubView.render();
    });
    // 탭을 열면 다음 화면 프레임에 맨 위로 맞춘다. 그 전에 내린 화면은 되돌아가므로 두 프레임을 기다린다.
    const openExpenses=id=>page.evaluate(async id=>{openTripWorkspace(id);switchTab('expenses');await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));},id);
    const input=page.locator('#exp-search-input'),summary=()=>page.textContent('#exp-search-summary'),rows=()=>page.locator('.expense-entry').count(),visible=()=>page.locator('#exp-search').isVisible();
    await check('10건 이하에는 찾기 칸이 없고, 넘으면 보이며 건수와 합계를 알린다',async()=>{
      await openExpenses('few');assert.equal(await visible(),false);await openExpenses('many');assert.equal(await visible(),true);
      await input.fill('라멘 14');assert.equal(await summary(),'7건 · 지출 ₩70,000');assert.equal(await rows(),7);// 14·114·140~148
      await input.fill('교통');assert.equal(await summary(),'100건 · 지출 ₩1,000,000');assert.equal(await rows(),60);assert.match(await page.textContent('#exp-list-more'),/남은 40건/);
      // '더 보기'에 초점이 가면 이어 그리고 초점을 첫 새 줄로 옮긴다. 여기서 Enter를 누르면 그 지출이 열리므로 초점만 준다.
      await page.locator('#exp-list-more').evaluate(button=>{button.focus();button.scrollIntoView();});await page.waitForFunction(()=>document.querySelectorAll('.expense-entry').length===100);assert.equal(await page.evaluate(()=>document.activeElement.dataset.index),'121');assert.equal(await page.locator('#exp-list-more').count(),0);
      assert.equal(await page.textContent('#exp-count-badge'),'200');
      await input.fill('없는 이름');assert.equal(await summary(),'찾은 지출이 없습니다');await page.locator('[data-on-click="expenses.clearSearch"]').click();assert.equal(await rows(),60);assert.equal(await input.inputValue(),'');
      await input.fill('교통');await page.locator('#exp-view-tab-exchanges').click();assert.equal(await visible(),false);await page.locator('#exp-view-tab-expenses').click();assert.equal(await visible(),true);assert.equal(await rows(),60);});
    await check('찾은 목록의 편집·삭제는 그 지출에 적용되고 되돌려도 검색이 남는다',async()=>{
      await input.fill('버스 151');await page.locator('.expense-entry-open').click();assert.equal(await page.inputValue('#exp-form-title'),'가상 버스 151');await page.evaluate(()=>closeModal('modal-expense',true));
      await page.locator('[data-on-click="expenses.remove"]').click();await page.locator('#confirm-delete-btn').click();await page.waitForSelector('#undo-bar:not([hidden])');
      assert.equal(await page.evaluate(()=>getActiveTrip().expenses.some(e=>e.title==='가상 버스 151')),false);assert.equal(await rows(),0);
      await page.locator('#undo-bar-action').click();await page.waitForFunction(()=>document.getElementById('undo-bar').hidden);assert.equal(await rows(),1);assert.equal(await input.inputValue(),'버스 151');});
    await check('찾는 중에 저장한 새 지출은 가려지지 않고, 다른 여행을 열면 검색이 풀린다',async()=>{
      await page.evaluate(async()=>{await commitTrip('many',trip=>{trip.expenses.unshift({id:'new',title:'방금 적은 기념품',amount:1,curr:'JPY',krw:9,date:'2030-08-01',cat:'shopping',type:'expense'});});SulsulTravel.ExpensesTab.render();});
      assert.equal(await input.inputValue(),'');assert.match(await page.locator('.expense-entry').first().textContent(),/방금 적은 기념품/);
      await input.fill('라멘');await openExpenses('few');assert.equal(await rows(),10);await openExpenses('many');assert.equal(await input.inputValue(),'');assert.equal(await rows(),60);});
    const search=async value=>{await page.evaluate(()=>switchView('hub'));if(!await page.locator('#hub-search-input').isVisible())await page.locator('#hub-filter-toggle').click();await page.locator('#hub-search-input').fill(value);};
    const cards=()=>page.evaluate(()=>new Set([...document.querySelectorAll('#trip-cards-grid [data-trip-id]')].map(e=>e.dataset.tripId)).size);
    await check('홈에서 장소 이름으로 여행과 장소를 찾는다',async()=>{
      await search('파란고래');assert.equal(await cards(),2);assert.equal(await page.textContent('#hub-spot-results h3'),'찾은 장소 2곳');assert.equal(await page.locator('#hub-spot-results li').count(),2);
      assert.equal(await page.locator('#hub-spot-results img').count(),0);assert.equal(await page.evaluate(()=>window.__xss),undefined);
      await search('가상 적은');assert.equal(await cards(),1);assert.equal(await page.locator('#hub-spot-results').isVisible(),false);
      await search('사이 장소');assert.equal(await cards(),1);await search('');assert.equal(await cards(),2);assert.equal(await page.locator('#hub-spot-results').isVisible(),false);});
    await check('찾은 장소를 누르면 그날 계획의 그 장소가 화면에 보인다(완료해 접힌 것도)',async()=>{
      const out=[];for(const [text,trip,spot,heading] of [['식당','many','many-s39',/DAY 3/],['카페','few','few-s20',/DAY 2/]]){
        await search('파란고래 '+text);await page.locator('#hub-spot-results button').click();
        out.push(await page.evaluate(({spot})=>{const card=document.querySelector(`#plan-block-detail-container [data-spot-id="${spot}"]`),box=card?.getBoundingClientRect();return {trip:State.activeTripId,shown:!!box&&box.height>0&&box.top<innerHeight&&box.bottom>0,focus:document.activeElement===card,heading:document.querySelector('#plan-block-detail-container .companion-day-heading').textContent};},{spot}));
        const last=out.at(-1);assert.equal(last.trip,trip);assert.equal(last.shown,true);assert.equal(last.focus,true);assert.match(last.heading,heading);
        await page.evaluate(()=>SulsulTravel.PlanBlocks.hideDetail());}
      return out.length;});
    await check('320px에서 넘치지 않고 누를 곳이 44px 이상이다',async()=>{
      await page.setViewportSize({width:320,height:640});await search('파란고래');
      const hub=await page.evaluate(()=>({scroll:document.documentElement.scrollWidth<=320,rows:[...document.querySelectorAll('#hub-spot-results button')].every(b=>b.getBoundingClientRect().height>=44)}));assert.deepEqual(hub,{scroll:true,rows:true});
      await openExpenses('many');await input.fill('교통');const expenses=await page.evaluate(()=>({scroll:document.documentElement.scrollWidth<=320,input:document.getElementById('exp-search-input').getBoundingClientRect().height>=44}));assert.deepEqual(expenses,{scroll:true,input:true});});
    assert.deepEqual(errors,[]);
  }catch(error){results.push({name:'실행',passed:false,error:String(error.stack||error).slice(0,900)});}
  finally{await browser.close();server.close();}
  const passed=results.every(item=>item.passed);console.log(JSON.stringify({passed,results},null,1));process.exitCode=passed?0:1;
})();
