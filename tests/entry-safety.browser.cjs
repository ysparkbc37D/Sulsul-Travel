/* 테스트 보고서(2026-12-26)에서 나온 일정 입력과 창의 문제(v2.9.5): 지운 여행의 창, 시각의 앞뒤, 종류 목록, 알림 자리. */
const {chromium}=require('./helpers/playwright.cjs');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const root=path.resolve(process.env.SULSUL_TEST_ROOT||path.join(__dirname,'..'));
const types={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.png':'image/png','.webp':'image/webp','.json':'application/json','.woff2':'font/woff2'};
const server=http.createServer((req,res)=>{
  const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname),file=path.resolve(root,'.'+(pathname==='/'?'/index.html':pathname));
  if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}
  fs.readFile(file,(error,content)=>{if(error){res.writeHead(404).end();return;}res.setHeader('Content-Type',types[path.extname(file)]||'application/octet-stream');res.end(content);});
});
(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin=`http://127.0.0.1:${server.address().port}`,browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,headless:true}),errors=[];
  const failed=[],check=async(name,fn)=>{try{await fn();}catch(error){failed.push(name);console.error('실패',name,String(error.message).slice(0,600));}};
  try{
    const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block',timezoneId:'Asia/Seoul'}),page=await context.newPage();
    await context.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
    page.setDefaultTimeout(8000);page.on('pageerror',error=>errors.push(error.message));page.on('dialog',dialog=>dialog.accept());
    await page.goto(origin+'/');await page.waitForFunction(()=>window.SulsulShell?.started);
    await page.evaluate(async()=>{
      window.wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));window.toastText=()=>document.getElementById('sulsul-global-toast-text')?.textContent||'';
      window.press=(name,data={})=>{const button=document.createElement('button');button.dataset.onClick=name;Object.assign(button.dataset,data);document.body.append(button);button.click();button.remove();};
      const spot=(id,title,time,cat)=>({id,title,time,cat,typeIcon:'💳'});
      await commitTripsCommand(()=>[SulsulTravel.TripAdapter.normalizeTrip({id:'mine',title:'가상 내 여행',startDate:'2031-05-01',endDate:'2031-05-02',durationDays:2,countries:['프랑스'],cities:['파리'],currency:'EUR',activeCurrencies:['KRW','EUR'],
        days:[{id:'d1',dayNum:1,date:'2031-05-01',title:'파리',city:'파리',spots:[spot('s1','가상 쉬기','10:00~11:00','rest'),spot('s2','가상 점심','12:00~13:00','meal'),spot('s3','가상 옛 역순','15:30~15:00','tour')]},{id:'d2',dayNum:2,date:'2031-05-02',title:'파리',city:'파리',spots:[]}],
        expenses:[],exchanges:[],journals:{},momentEntries:[],checklist:[]})],{});
    });
    const spots=()=>page.evaluate(()=>State.trips.find(trip=>trip.id==='mine').days.flatMap(day=>day.spots).filter(spot=>!spot.removed).map(spot=>[spot.title,spot.time,spot.cat]));

    await check('예제를 지우면 하루 계획 창도 닫히고, 내 여행에 일정이 들어가지 않는다',async()=>{
      await page.evaluate(async()=>{await addDemoTrip();openTripWorkspace(State.trips.find(isDemoTrip).id);switchTab('plan');document.querySelector('[data-plan-presentation="overview"]').click();await wait(200);document.querySelector('[data-on-click="planBlocks.open"]').click();await wait(200);});
      const page1=page.locator('#plan-block-detail-page');assert.equal(await page1.isVisible(),true);
      const before=await spots();
      await page.click('#plan-block-detail-page [data-on-click="settings.open"]');await page.waitForTimeout(450);
      await page.evaluate(()=>document.querySelector('[data-on-click="demo.remove"]').click());
      await page.waitForFunction(()=>!State.trips.some(isDemoTrip));await page.waitForTimeout(400);
      assert.equal(await page1.isVisible(),false,'하루 계획 창');assert.equal(await page.evaluate(()=>State.currentView),'hub');
      assert.equal(await page.evaluate(()=>document.body.style.overflow),'','화면을 넘길 수 있다');
      // 창이 어떤 까닭으로 남더라도 그 단추는 다른 여행을 고치지 않는다.
      await page.evaluate(()=>press('planBlocks.addSpotActive'));await page.waitForTimeout(300);
      assert.equal(await page.evaluate(()=>document.getElementById('modal-spot').classList.contains('sheet-closed')),true);
      assert.deepEqual(await spots(),before);
    });
    await check('창을 연 여행이 바뀌면 남은 창의 단추가 듣지 않는다',async()=>{
      const opened=await page.evaluate(async()=>{openTripWorkspace('mine');switchTab('plan');document.querySelector('[data-plan-presentation="overview"]').click();await wait(200);
        // 복사한 여행은 큰 계획의 구간 ID도 같다. 구간 ID만 보면 다른 여행을 같은 창으로 여긴다.
        const copy=structuredClone(State.trips.find(trip=>trip.id==='mine'));copy.id='other';copy.title='가상 다른 여행';await commitTripsCommand(all=>[...all,copy],{});openTripWorkspace('other');switchTab('plan');document.querySelector('[data-plan-presentation="overview"]').click();await wait(200);document.querySelector('[data-on-click="planBlocks.open"]').click();await wait(200);const same=State.trips.find(trip=>trip.id==='mine').days[0].planBlockId===getActiveTrip().days[0].planBlockId;State.activeTripId='mine';press('planBlocks.addSpotActive');await wait(300);const open=!document.getElementById('modal-spot').classList.contains('sheet-closed');SulsulTravel.PlanBlocks.hideDetail();await commitTripsCommand(all=>all.filter(trip=>trip.id!=='other'),{});return {open,same};});
      assert.deepEqual(opened,{open:false,same:true});
    });

    const add=async(title,time)=>{await page.evaluate(()=>{openTripWorkspace('mine');switchTab('plan');press('scheduleTuning.openAddSpot');});await page.waitForTimeout(400);await page.fill('#spot-form-title',title);await page.fill('#spot-form-time',time);await page.evaluate(()=>submitLiveSpot());await page.waitForTimeout(150);
      const result=await page.evaluate(title=>({time:State.trips.find(trip=>trip.id==='mine').days.flatMap(day=>day.spots).find(spot=>spot.title===title)?.time,toast:toastText()}),title);await page.evaluate(()=>closeModal('modal-spot',true));return result;};
    await check('편집 창: 밤을 넘기면 +1일을 붙이고, 역순은 막고, 시차를 넘는 비행은 그대로 둔다',async()=>{
      const night=await add('가상 야간 버스','22:00~06:00');assert.equal(night.time,'22:00~+1일 06:00');assert.match(night.toast,/다음 날로 적었어요\(22:00~\+1일 06:00\)/);
      for(const time of ['16:30~16:00','+1일 01:00~00:30']){const wrong=await add('가상 역순',time);assert.equal(wrong.time,undefined,time);assert.match(wrong.toast,/끝 시각이 시작 시각과 같거나 빨라요/);}
      assert.equal((await add('파리 → 인천','21:00~16:30')).time,'21:00~16:30');
    });
    await check('편집 창: 종류 목록에 같은 뜻이 두 번 나오지 않고, 메모만 고치면 예전 종류와 시각이 남는다',async()=>{
      for(const [index,cat,label] of [[0,'etc','기타'],[1,'food','식사/카페'],[2,'tour','관광/스팟']]){
        await page.evaluate(index=>SulsulTravel.ScheduleTuning.openEditSpotModal(0,State.trips.find(trip=>trip.id==='mine').days[0].spots.findIndex(spot=>spot.id==='s'+(index+1))),index);await page.waitForTimeout(400);
        assert.equal(await page.$eval('#spot-form-cat',select=>select.selectedOptions[0]?.textContent),label);
        await page.fill('#spot-form-memo','가상 메모');await page.evaluate(()=>submitLiveSpot());await page.waitForTimeout(150);
        assert.equal(await page.evaluate(id=>State.trips.find(trip=>trip.id==='mine').days[0].spots.find(spot=>spot.id===id).cat,'s'+(index+1)),cat);
      }
      assert.equal(await page.evaluate(()=>State.trips.find(trip=>trip.id==='mine').days[0].spots.find(spot=>spot.id==='s3').time),'15:30~15:00','손대지 않은 시각');
      await page.evaluate(()=>press('scheduleTuning.openAddSpot'));await page.waitForTimeout(400);
      assert.deepEqual(await page.$$eval('#spot-form-cat option',options=>options.map(option=>option.textContent)),['관광/스팟','식사/카페','이동/교통','숙소/체크인','쇼핑','기타']);
      for(const id of ['spot-form-title','spot-form-cost'])assert.doesNotMatch(await page.getAttribute('#'+id,'placeholder'),/PEN|세비체/);
      await page.evaluate(()=>closeModal('modal-spot',true));
    });
    // 예시 일정은 종류보다 자세한 표시(성·정원)를 단다. v3.0.1까지는 메모만 고쳐도 종류의 표시로 바뀌었다.
    await check('편집 창: 종류를 바꾸지 않으면 일정의 표시를 그대로 두고, 바꾸면 그 종류의 표시로 바꾼다',async()=>{
      await page.evaluate(async()=>{const trip=State.trips.find(item=>item.id==='mine');await commitTripCommand({tripId:'mine',expectedRevision:trip.revision,change:copy=>{for(const [id,mark] of [['s1','🏯'],['s3','🌿']])copy.days[0].spots.find(spot=>spot.id===id).typeIcon=mark;}});});
      const edit=async(id,change)=>{await page.evaluate(id=>SulsulTravel.ScheduleTuning.openEditSpotModal(0,State.trips.find(trip=>trip.id==='mine').days[0].spots.findIndex(spot=>spot.id===id)),id);await page.waitForTimeout(400);
        await change();await page.evaluate(()=>submitLiveSpot());await page.waitForTimeout(150);return page.evaluate(id=>State.trips.find(trip=>trip.id==='mine').days[0].spots.find(spot=>spot.id===id).typeIcon,id);};
      const memo=()=>page.fill('#spot-form-memo','메모만 고침');
      assert.deepEqual([await edit('s1',memo),await edit('s3',memo)],['🏯','🌿']);
      assert.equal(await edit('s3',()=>page.selectOption('#spot-form-cat','food')),await page.evaluate(()=>SulsulTravel.SavedMarks.forCategory('food')));
    });
    await check('되돌리면 한 일을 말해 준다',async()=>{await page.evaluate(()=>press('liveEdit.undo'));await page.waitForTimeout(400);assert.equal(await page.evaluate(()=>toastText()),'마지막 일정 변경을 되돌렸습니다.');});

    await check('붙여넣기: 끝을 뺀 까닭을 알리고, 손으로 고친 역순도 막는다',async()=>{
      await page.evaluate(()=>press('itineraryPaste.open'));await page.waitForTimeout(400);
      await page.fill('#paste-text','1일차\n16:30~16:00 가상 산책');await page.click('[data-on-click="itineraryPaste.split"]');
      assert.equal(await page.inputValue('.paste-time'),'16:30');assert.match(await page.textContent('.paste-hint'),/시작 시각만 남겼습니다/);
      await page.fill('.paste-time','16:30~16:00');await page.click('#paste-save');await page.waitForTimeout(200);
      assert.match(await page.textContent('#paste-feedback'),/끝 시각이 시작 시각과 같거나 빨라요/);assert.equal((await spots()).some(([title])=>title==='가상 산책'),false);
      await page.fill('.paste-time','23:00~01:00');await page.click('#paste-save');await page.waitForFunction(()=>State.trips.find(trip=>trip.id==='mine').days.flatMap(day=>day.spots).some(spot=>spot.title==='가상 산책'));
      assert.equal((await spots()).find(([title])=>title==='가상 산책')[1],'23:00~+1일 01:00');
    });

    await check('알림이 창 제목과 닫기 단추를 가리지 않는다',async()=>{
      for(const [width,height] of [[390,844],[360,640]]){await page.setViewportSize({width,height});
        for(const name of ['essay.openNew','tripText.open','settings.open','scheduleTuning.openAddSpot','createTrip.open']){for(const first of [true,false]){
          const seen=await page.evaluate(async([name,first])=>{const say=()=>showToast('아직 백업한 적이 없습니다. 브라우저 정리나 기기 교체에 대비해 JSON 백업을 받아 두세요.',8000);if(first)say();else hideToast();press(name);await wait(700);if(!first)say();await wait(350);
            const sheet=document.getElementById(SulsulTravel.MobileNavigation.topModal()),title=[...sheet.querySelectorAll('h2,h3,h4')].find(item=>item.offsetParent),row=title.getBoundingClientRect(),toast=document.getElementById('sulsul-global-toast').getBoundingClientRect();
            const close=[...sheet.querySelectorAll('button')].map(item=>item.getBoundingClientRect()).filter(box=>box.width&&(box.top+box.bottom)/2>row.top&&(box.top+box.bottom)/2<row.bottom);
            const hidden=[row,...close].some(box=>toast.top<box.bottom-1&&toast.bottom>box.top+1),inside=toast.top>=0&&toast.bottom<=innerHeight;await closeModal(sheet.id,true);await wait(50);const back=document.getElementById('sulsul-global-toast').getBoundingClientRect().top;hideToast();return {id:sheet.id,hidden,inside,back};},[name,first]);
          assert.deepEqual({hidden:seen.hidden,inside:seen.inside},{hidden:false,inside:true},`${width} ${name} ${first?'먼저 뜬 알림':'나중 알림'} ${JSON.stringify(seen)}`);
        }}
      }
      await page.evaluate(()=>{switchView('hub');showToast('확인');});await page.waitForTimeout(350);
      const gap=await page.evaluate(()=>document.getElementById('sulsul-global-toast').getBoundingClientRect().top-document.querySelector('.companion-app-header').getBoundingClientRect().bottom);
      assert.ok(gap>=0&&gap<=16,`창이 없는 홈에서는 머리 바로 아래 ${gap}`);
    });
    assert.deepEqual(errors,[]);assert.deepEqual(failed,[]);
    console.log(JSON.stringify({ok:true}));
  }finally{await browser.close();server.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
