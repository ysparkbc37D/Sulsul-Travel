/* v2.7.1 QA 보고서에서 확인한 문제의 회귀 검사(v2.7.3). 합성 자료와 가짜 환율 서버만 쓴다.
 * ① 지출을 저장·수정·삭제하면 예산 카드도 바뀐다 ② 환율이 오래되면 저절로 다시 받고, 적던 일기는 지우지 않는다
 * ③ 알림이 화면 버튼의 터치를 막지 않는다 ④ 손가락으로 누르는 자리가 44px 이상이다 */
const {chromium}=require('./helpers/playwright.cjs');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const root=path.resolve(process.env.SULSUL_TEST_ROOT||path.join(__dirname,'..'));
const types={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.png':'image/png','.json':'application/json','.woff2':'font/woff2','.ico':'image/x-icon','.webmanifest':'application/manifest+json'};
const server=http.createServer((req,res)=>{
  const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname),file=path.resolve(root,'.'+(pathname==='/'?'/index.html':pathname));
  if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}
  fs.readFile(file,(error,content)=>{if(error){res.writeHead(404).end();return;}res.setHeader('Content-Type',types[path.extname(file)]||'application/octet-stream');res.end(content);});
});
const results=[];
async function check(name,run){try{results.push({name,passed:true,details:await run()});}catch(error){results.push({name,passed:false,error:String(error.stack||error).slice(0,1200)});}}

(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin=`http://127.0.0.1:${server.address().port}`,browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH});
  const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,serviceWorkers:'block',timezoneId:'Asia/Seoul'}),errors=[];
  const rates={ok:true,calls:0,twd:40};
  await context.route('**/*',route=>{
    const url=new URL(route.request().url());
    if(url.hostname!=='open.er-api.com')return url.origin===origin?route.continue():route.abort();
    rates.calls++;return rates.ok?route.fulfill({json:{result:'success',rates:{USD:1,KRW:1200,TWD:1200/rates.twd}}}):route.abort();
  });
  const page=await context.newPage();page.setDefaultTimeout(8000);page.on('pageerror',error=>errors.push(error.message));page.on('dialog',dialog=>dialog.accept());
  const started=()=>page.waitForFunction(()=>window.SulsulShell?.started);
  // 컴퓨터가 바쁘면 요청이 여기까지 오는 데 시간이 걸린다. 바로 세지 않고 잠깐 기다린다.
  const asked=async count=>{for(let wait=0;wait<60&&rates.calls<count;wait++)await page.waitForTimeout(50);return rates.calls;};
  const text=id=>page.evaluate(id=>document.getElementById(id).textContent.replace(/\s+/g,' ').trim(),id);
  const tab=name=>page.evaluate(name=>switchTab(name),name);
  try{
    rates.ok=false;
    await page.goto(origin+'/',{waitUntil:'networkidle'});await started();
    await page.evaluate(async()=>{
      const trip={id:'money',title:'돈 여행',startDate:'2030-04-01',durationDays:5,timeZone:'Asia/Taipei',countries:['대만'],cities:['타이베이'],revision:0,currency:'TWD',activeCurrencies:['KRW','TWD'],budget:10000,initialFunds:{TWD:10000},journals:{},activityRecords:{},momentEntries:[],exchanges:[],expenses:[],
        checklist:[{id:'c1',text:'여권 확인',category:'서류',checked:false}],
        days:[1,2,3,4,5].map(d=>({id:'m-d'+d,dayNum:d,date:'2030-04-0'+d,city:'타이베이',title:'하루 '+d,spots:[{id:'m-s'+d,title:'가상 일정 '+d,time:'09:00'}]}))};
      State.trips=await TripRepository.saveAll([trip]);openTripWorkspace('money');
    });

    await check('환율을 받지 못했으면 기본 환율이라고 적고, 받으면 표시를 지운다',async()=>{
      await page.evaluate(()=>SulsulTravel.FieldTools.openQuickCurrencyCalc());
      assert.match(await text('quick-calc-rate-info'),/^1 TWD = ₩42 · 기본 환율$/);assert.equal(await asked(1),1,'환율기를 열면 받으러 간다');
      await tab('expenses');assert.match(await text('quick-calc-rate-badge'),/기본 환율/);
      assert.equal(rates.calls,1,'실패한 직후에는 화면을 옮길 때마다 다시 부르지 않는다');
      await page.evaluate(()=>closeModal('modal-quick-currency',true));
      rates.ok=true;await page.reload();await started();
      await page.evaluate(()=>{openTripWorkspace('money');SulsulTravel.FieldTools.openQuickCurrencyCalc();});
      await page.waitForFunction(()=>document.getElementById('quick-calc-rate-info').textContent==='1 TWD = ₩40');
      await page.evaluate(()=>closeModal('modal-quick-currency',true));
    });

    await check('지출을 저장·수정·삭제하면 예산 카드가 바로 바뀐다',async()=>{
      await tab('expenses');
      const cards=async()=>[await text('exp-quick-value'),await text('exp-total-spent'),await text('exp-total-balance')];
      const save=async(open,amount)=>{
        await page.evaluate(open);await page.locator('#exp-form-title').fill('점심');await page.locator('#exp-form-amount').fill(amount);
        await page.evaluate(()=>SulsulTravel.ExpenseEditor.requestSave());await page.waitForFunction(()=>document.getElementById('modal-expense').classList.contains('sheet-closed'));
      };
      await save(()=>{SulsulTravel.ExpenseEditor.openAdd();SulsulTravel.ExpenseEditor.selectCurrency('TWD');},'250');
      const added=await cards();
      await save(()=>SulsulTravel.ExpenseEditor.openEdit(0),'500');
      const edited=await cards();
      await page.evaluate(()=>SulsulTravel.TripActions.deleteExpense(0));await page.evaluate(()=>document.getElementById('confirm-delete-btn').onclick());
      const removed=await cards();
      assert.deepEqual(added,['NT$250','NT$250.00 (≈ ₩10,000)','NT$9,750.00 (≈ ₩390,000)']);
      assert.deepEqual(edited,['NT$500','NT$500.00 (≈ ₩20,000)','NT$9,500.00 (≈ ₩380,000)']);
      assert.deepEqual(removed,['NT$0','NT$0.00 (≈ ₩0)','NT$10,000.00 (≈ ₩400,000)']);
    });

    await check('환율은 12시간이 지나면 다시 받고, 그 사이에는 받지 않으며, 적던 일기를 지우지 않는다',async()=>{
      const reopen=async hours=>{
        await page.evaluate(hours=>localStorage.setItem('st_rates_last_updated',new Date(Date.now()-hours*3600e3).toISOString()),hours);
        await page.reload();await started();const before=rates.calls;await page.evaluate(()=>openTripWorkspace('money'));return before;
      };
      let before=await reopen(11);await tab('expenses');await page.waitForTimeout(300);assert.equal(rates.calls,before,'11시간 전 값은 그대로 쓴다');
      rates.twd=30;before=await reopen(13);await tab('journal');
      const box=page.locator('#tab-content-journal textarea').first();await box.fill('저장 전 일기');
      await page.evaluate(()=>SulsulTravel.LifetimeAnalytics.open());await page.waitForFunction(()=>getCurrencyRate('TWD')===30);
      assert.equal(rates.calls,before+1);await page.waitForTimeout(100);assert.equal(await box.inputValue(),'저장 전 일기');
      await page.evaluate(()=>closeModal('modal-analytics',true));await tab('expenses');
      assert.match(await text('exp-total-balance'),/₩300,000/);assert.equal(await text('quick-calc-rate-badge'),'1 TWD = ₩30');
    });

    await check('알림은 화면 버튼을 막지 않고, 사라진 뒤에도 투명한 닫기 버튼이 남지 않는다',async()=>{
      await tab('today');await page.evaluate(()=>window.scrollTo(0,0));
      const seen=await page.evaluate(async()=>{
        const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
        // 화면에 보이는 모든 버튼의 한가운데가 알림이 없을 때와 같은 버튼인지 본다.
        const reach=()=>[...document.querySelectorAll('button,a[href]')].filter(e=>{const b=e.getBoundingClientRect();if(!b.width||e.closest('#sulsul-global-toast'))return false;const h=document.elementFromPoint(b.x+b.width/2,b.y+b.height/2);return h&&(e===h||e.contains(h));});
        const before=reach();showToast('아직 백업한 적이 없습니다. 브라우저 정리나 기기 교체에 대비해 JSON 백업을 받아 두세요.',8000);await wait(450);
        const toast=document.getElementById('sulsul-global-toast'),box=toast.getBoundingClientRect(),during=new Set(reach());
        const inTab=before.filter(e=>e.closest('#view-workspace')&&(b=>b.bottom>box.top&&b.top<box.bottom&&b.right>box.left&&b.left<box.right)(e.getBoundingClientRect())).map(e=>e.textContent.trim());
        const close=toast.querySelector('button'),c=close.getBoundingClientRect(),hit=()=>close.contains(document.elementFromPoint(c.x+c.width/2,c.y+c.height/2));
        const closable=hit();close.click();await wait(450);
        return {top:Math.round(box.top),covered:inTab,lost:before.filter(e=>!during.has(e)&&!e.closest('.companion-app-header')).map(e=>e.textContent.trim()),closable,ghost:hit(),after:reach().length===before.length};
      });
      assert.deepEqual(seen,{top:4,covered:[],lost:[],closable:true,ghost:false,after:true});
    });

    await check('누르는 자리는 44px 이상이고, 360px에서도 가로로 넘치지 않는다',async()=>{
      const small=()=>page.evaluate(()=>[...document.querySelectorAll('button,a[href],select,summary,input[type=checkbox]')].filter(e=>e.offsetParent&&!e.closest('.sheet-closed,.companion-app-header,.leaflet-control-attribution')).map(e=>{
        const b=(e.type==='checkbox'?e.closest('label')||e:e).getBoundingClientRect();return b.width&&(b.height<43.5||b.width<43.5)?`${(e.innerText||e.getAttribute('aria-label')||e.title||e.id||'').trim().slice(0,16)} ${Math.round(b.width)}x${Math.round(b.height)}`:'';}).filter(Boolean));
      const wide=()=>page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);
      const found={};
      for(const width of [390,360,320]){
        await page.setViewportSize({width,height:844});
        for(const [name,open] of [['오늘',()=>switchTab('today')],['계획',()=>{switchTab('plan');SulsulTravel.PlanBlocks.setPresentation('overview');}],['시간표',()=>SulsulTravel.PlanBlocks.switchSubTab('timeline')],['예약',()=>SulsulTravel.PlanBlocks.switchSubTab('booking')],['지도',()=>SulsulTravel.PlanBlocks.switchSubTab('map')],['안내',()=>SulsulTravel.PlanBlocks.switchSubTab('cityguide')],['지출',()=>switchTab('expenses')],['준비',()=>switchTab('checklist')],['동행',()=>switchTab('sync')]]){
          await page.evaluate(open);await page.waitForTimeout(150);const list=await small(),over=await wide();
          if(list.length)found[`${width} ${name}`]=list;if(over>0)found[`${width} ${name} 넘침`]=over;
        }
        const closers=await page.evaluate(()=>{const out=[];for(const button of document.querySelectorAll('.sheet-container button[data-on-click="shell.closeModal"]')){const sheet=button.closest('.sheet-container'),closed=sheet.classList.contains('sheet-closed');sheet.classList.remove('sheet-closed');const b=button.getBoundingClientRect();if(b.width&&(b.width<43.5||b.height<43.5))out.push(`${sheet.id} ${Math.round(b.width)}x${Math.round(b.height)}`);if(closed)sheet.classList.add('sheet-closed');}return out;});
        if(closers.length)found[`${width} 창 닫기`]=closers;
      }
      assert.deepEqual(found,{});
    });

    await check('다른 탭에서 화면을 돌린 뒤에도 지도가 다시 열린다',async()=>{
      await page.setViewportSize({width:390,height:844});await page.evaluate(()=>{switchTab('plan');SulsulTravel.PlanBlocks.switchSubTab('map');});await page.waitForTimeout(300);
      await tab('today');await page.setViewportSize({width:844,height:390});await page.waitForTimeout(400);await page.setViewportSize({width:390,height:844});await page.waitForTimeout(400);
      await page.evaluate(()=>renderActiveTripWorkspace());
      await page.evaluate(()=>{switchTab('plan');SulsulTravel.PlanBlocks.switchSubTab('map');});await page.waitForTimeout(300);
      const size=await page.evaluate(()=>State.map.getSize());assert.ok(size.x>250&&size.y>150,JSON.stringify(size));
    });

    await check('이름과 숫자 표기',async()=>{
      await page.setViewportSize({width:390,height:844});await tab('expenses');
      assert.equal((await page.locator('[data-on-click="expenses.ratesManager"]').innerText()).trim(),'환율 관리');
      assert.deepEqual(await page.evaluate(()=>[0,4000,9999,10000,2017000].map(SulsulTravel.CurrencyWallets.formatManwon)),['0','4,000','9,999','1만','202만']);
      await tab('today');assert.match((await page.locator('.companion-countdown-badge').first().innerText()).trim(),/^D-\d+$/);
    });
    await check('페이지 오류가 없다',async()=>assert.deepEqual(errors,[]));
  }finally{await browser.close();server.close();}
  const passed=results.every(result=>result.passed);console.log(JSON.stringify({passed,results},null,2));if(!passed)process.exitCode=1;
})().catch(error=>{console.error(error);process.exitCode=1;});
