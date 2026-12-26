/* 앱 종료 확인 창(SulsulTravel.MobileNavigation, v2.4.6)을 실제 버튼·키·뒤로가기로 검사한다. 새 프로필과 합성 여행만 쓴다.
 * - 모듈은 고정되어 있고 종료 확인 창에는 인라인 처리기가 없다(appExit.* 동작). 바깥을 누르면 '계속 사용'과 같다.
 * - 종료하지 못했다는 안내를 Esc로 닫아도 뒤로가기 가드와 미저장 기록 경고가 다시 켜진다.
 *   v2.4.5는 '계속 사용'으로 닫을 때만 다시 켜서, Esc로 닫으면 가드가 꺼진 채 남고 새로고침 때 미저장 회고를 경고 없이 잃었다.
 * - 종료하는 사이 앱이 가려졌다(백그라운드) 다시 보이면 가드와 경고가 다시 켜진다. v2.4.5는 꺼진 채 남았다.
 * - 안내 창 바깥을 눌러도 다시 켜진다. 다시 켤 때 기록이 늘지 않는다.
 * 최상단 PWA에서 두 종료 API(window.close, 기본 기록에서의 history.back)가 듣지 않는 경계는
 * mobile-navigation.browser.cjs와 같은 방법으로 주입한다. */
'use strict';
const {chromium}=require('./helpers/playwright.cjs');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const DRAFT='아직 저장하지 않은 합성 회고';
const trip=()=>({id:'exit-synthetic',title:'가상 종료 검증',currency:'KRW',activeCurrencies:['KRW'],initialBalances:{KRW:100000},countries:['대한민국'],cities:['서울'],startDate:'2030-05-01',endDate:'2030-05-01',
  days:[{id:'exit-day',date:'2030-05-01',city:'서울',title:'가상 첫날',spots:[{id:'exit-spot',title:'가상 산책',time:'09:00',cat:'sight'}]}],journals:{},expenses:[],revision:0});
const types={'.html':'text/html','.js':'application/javascript','.mjs':'application/javascript','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2'};
const server=http.createServer((req,res)=>{
  const pathname=new URL(req.url,'http://localhost').pathname;
  const file=path.resolve(root,'.'+pathname.replace(/\/$/,'/index.html'));
  if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}
  fs.readFile(file,(error,data)=>{if(error){res.writeHead(404).end();return;}res.setHeader('Cache-Control','no-store');res.setHeader('Content-Type',types[path.extname(file)]||'application/octet-stream');res.end(data);});
});
(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin=`http://127.0.0.1:${server.address().port}`,result={};
  const browser=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{})});
  try{
    async function open(){
      const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,serviceWorkers:'block'}),page=await context.newPage(),dialogs=[],errors=[];
      page.on('dialog',async dialog=>{dialogs.push(dialog.type());await dialog.dismiss();});
      page.on('pageerror',error=>errors.push(error.message));
      page.on('console',message=>{if(message.type()==='error'&&!/Failed to load resource/.test(message.text()))errors.push(message.text());});
      await context.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
      page.setDefaultTimeout(10000);
      await page.goto(origin+'/',{waitUntil:'networkidle'});
      await page.waitForFunction(()=>window.SulsulShell?.started===true&&SulsulTravel.MobileNavigation.active);
      await page.addStyleTag({content:'*,*::before,*::after{animation:none!important;transition:none!important}'});
      await page.evaluate(()=>{
        const back=history.back.bind(history);
        history.back=function(){if(history.state?.stAppNavigation?.kind==='base'){window.exitAttempted=true;return;}return back();};
        window.close=()=>{window.closeAttempted=true;};
      });
      return {context,page,dialogs,errors};
    }
    const closed=page=>page.waitForFunction(()=>document.getElementById('modal-app-exit').classList.contains('sheet-closed'));
    const active=page=>page.evaluate(()=>SulsulTravel.MobileNavigation.active);
    // 뒤로가기로 종료 확인 창을 띄운다(가드가 살아 있어야 뜬다).
    const askExit=async page=>{await page.goBack({waitUntil:'domcontentloaded'});await page.getByRole('heading',{name:'앱을 종료할까요?'}).waitFor();};
    // '앱 종료'를 눌렀지만 앱이 닫히지 않아 안내가 뜬 상태를 만든다.
    const failExit=async page=>{await askExit(page);await page.locator('#app-exit-confirm').click();await page.getByRole('heading',{name:'종료를 확인했습니다'}).waitFor();await page.waitForTimeout(400);};
    // 하루 회고를 저장하지 않은 채 새로고침하면 경고가 뜨고(거절하면) 초안이 남는지 본다.
    const keepsDraft=async(page,dialogs)=>{
      await page.evaluate(async trip=>{State.trips=await TripRepository.saveAll([trip]);State.activeTripId=trip.id;switchView('workspace');switchTab('journal');SulsulTravel.JournalTab.selectDay(0);},trip());
      await page.locator('#journal-text-input').fill(DRAFT);
      const before=dialogs.length;
      await page.reload({waitUntil:'domcontentloaded',timeout:3000}).catch(()=>{});
      return {warned:dialogs.slice(before).filter(type=>type==='beforeunload').length,draft:await page.locator('#journal-text-input').inputValue()};
    };

    // 1) 모양: 고정 모듈, 인라인 없음, 동작 이름. 바깥을 누르면 '계속 사용'과 같다.
    {const {context,page,errors}=await open();await askExit(page);
      result.shape=await page.evaluate(()=>({frozen:Object.isFrozen(SulsulTravel.MobileNavigation),active:SulsulTravel.MobileNavigation.active,
        inline:document.querySelectorAll('#modal-app-exit [onclick]').length,
        actions:[...document.querySelectorAll('#modal-app-exit [data-on-click]')].map(e=>e.dataset.onClick).sort(),
        api:['start','opened','closed','goBack','requestExit','cancelExit','confirmExit','pendingTravelRecords','replaceUrl'].every(name=>typeof SulsulTravel.MobileNavigation[name]==='function')}));
      assert.deepEqual(result.shape,{frozen:true,active:true,inline:0,actions:['appExit.cancel','appExit.cancel','appExit.cancel','appExit.confirm'],api:true});
      await page.locator('#modal-app-exit .sheet-scrim').click({position:{x:10,y:10}});await closed(page);
      assert.equal(await active(page),true);
      await askExit(page);
      assert.deepEqual(errors,[]);await context.close();}

    // 2) 종료하지 못했다는 안내를 Esc로 닫아도 가드와 미저장 경고가 다시 켜진다. 기록은 늘지 않는다.
    {const {context,page,dialogs,errors}=await open();const length=await page.evaluate(()=>history.length);
      await failExit(page);
      assert.deepEqual(await page.evaluate(()=>({active:SulsulTravel.MobileNavigation.active,back:window.exitAttempted,close:window.closeAttempted,confirmHidden:document.getElementById('app-exit-confirm').hidden})),{active:false,back:true,close:true,confirmHidden:true});
      await page.keyboard.press('Escape');await closed(page);
      const rearmed=await active(page),sameLength=(await page.evaluate(()=>history.length))===length;
      await askExit(page);await page.locator('#app-exit-cancel').click();await closed(page);
      result.escape={rearmed,sameLength,...await keepsDraft(page,dialogs)};
      assert.deepEqual(result.escape,{rearmed:true,sameLength:true,warned:1,draft:DRAFT});
      assert.deepEqual(errors,[]);await context.close();}

    // 3) 종료하는 사이 앱이 가려지면 안내 없이 기다렸다가, 다시 보이면 가드와 미저장 경고를 다시 켠다.
    {const {context,page,dialogs,errors}=await open();await askExit(page);
      await page.locator('#app-exit-confirm').click();
      await page.evaluate(()=>{Object.defineProperty(document,'visibilityState',{configurable:true,get:()=>'hidden'});document.dispatchEvent(new Event('visibilitychange'));});
      await page.waitForTimeout(900);
      const hidden=await page.evaluate(()=>({notice:!document.getElementById('modal-app-exit').classList.contains('sheet-closed'),active:SulsulTravel.MobileNavigation.active}));
      await page.evaluate(()=>{delete document.visibilityState;document.dispatchEvent(new Event('visibilitychange'));});
      const rearmed=await active(page);
      await askExit(page);await page.locator('#app-exit-cancel').click();await closed(page);
      result.background={hidden,rearmed,...await keepsDraft(page,dialogs)};
      assert.deepEqual(result.background,{hidden:{notice:false,active:false},rearmed:true,warned:1,draft:DRAFT});
      assert.deepEqual(errors,[]);await context.close();}

    // 4) 안내 창 바깥을 눌러도 다시 켜진다.
    {const {context,page,errors}=await open();await failExit(page);
      await page.locator('#modal-app-exit .sheet-scrim').click({position:{x:10,y:10}});await closed(page);
      result.noticeScrim=await active(page);
      assert.equal(result.noticeScrim,true);
      await askExit(page);
      assert.deepEqual(errors,[]);await context.close();}

    console.log(JSON.stringify({passed:true,checks:'고정 모듈·인라인 없음·바깥 누름, 안내 Esc 뒤 가드·미저장 경고·기록 수, 가려졌다 돌아온 뒤 가드·미저장 경고, 안내 바깥 누름',...result}));
  }catch(error){console.error(error);console.log(JSON.stringify({passed:false,error:String(error.message||error).slice(0,600)}));process.exitCode=1;}
  finally{await browser.close();server.close();}
})();
