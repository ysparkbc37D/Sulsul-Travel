/* 이모지를 선 아이콘으로(v2.9.2): 저장된 값은 이모지 그대로 두고 화면에서만 바뀌어야 한다.
 * 국기와 여행자가 적은 글의 이모지는 남고, 앱이 붙인 표시는 어느 화면에도 남지 않는다. */
const {chromium}=require('./helpers/playwright.cjs');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const root=path.resolve(process.env.SULSUL_TEST_ROOT||path.join(__dirname,'..'));
const types={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.png':'image/png','.webp':'image/webp','.json':'application/json','.woff2':'font/woff2'};
const server=http.createServer((req,res)=>{
  const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname),file=path.resolve(root,'.'+(pathname==='/'?'/index.html':pathname));
  if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}
  fs.readFile(file,(error,content)=>{if(error){res.writeHead(404).end();return;}res.setHeader('Content-Type',types[path.extname(file)]||'application/octet-stream');res.end(content);});
});
const CATS=['meal','snack','drink','beverage','lodging','transport','rental','tour','shopping','etc'];
// 예전 버전이 저장한 모양 그대로: 표시가 이모지이고, 셋째 일정의 제목에는 여행자가 적은 이모지가 있다.
const trip={id:'icons-trip',title:'가상 아이콘 여행',startDate:'2031-05-01',endDate:'2031-05-02',durationDays:2,countries:['일본'],cities:['교토'],coverEmoji:'🧭',currency:'JPY',activeCurrencies:['KRW','JPY'],
  days:[{id:'d1',dayNum:1,date:'2031-05-01',title:'교토 첫날',city:'교토',spots:[
    {id:'s1',time:'09:00 - 10:00',title:'가상 급행 타기',typeIcon:'🚄',cat:'tour',tip:'가상 팁'},{id:'s2',time:'12:00 - 13:00',title:'가상 점심',typeIcon:'🍲',cat:'food'},
    {id:'s3',time:'18:00 - 19:00',title:'🎂 생일 저녁',typeIcon:'🦖',cat:'shopping'},{id:'s4',time:'21:00 - 22:00',title:'가상 숙소',typeIcon:'💳',cat:'lodging'}]},{id:'d2',dayNum:2,date:'2031-05-02',title:'교토 둘째 날',city:'교토',spots:[]}],
  expenses:CATS.map((cat,index)=>({id:'e'+index,cat,title:'가상 지출 '+index,amount:1000,curr:'JPY',krw:9000,date:'2031-05-01',payMethod:index%2?'cash':'card',photos:[]})),
  exchanges:[],journals:{},momentEntries:[],checklist:[{id:'c1',text:'여권',cat:'서류',urgent:true,checked:false}]};

(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin=`http://127.0.0.1:${server.address().port}`,browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,headless:true}),errors=[];
  try{
    const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block',timezoneId:'Asia/Seoul'}),page=await context.newPage();
    await context.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
    page.setDefaultTimeout(8000);page.on('pageerror',error=>errors.push(error.message));page.on('dialog',dialog=>dialog.dismiss());
    await page.goto(origin+'/');await page.waitForFunction(()=>window.SulsulShell?.started);
    await page.evaluate(async trip=>{
      await commitTripsCommand(()=>[SulsulTravel.TripAdapter.normalizeTrip(trip)],{});
      window.iconOf=element=>{const line=element?.querySelector('.spirit-icon path')?.getAttribute('d'),spirit=SulsulTravel.TravelSpirit;return line?spirit.icons.find(name=>spirit.iconHtml(name).includes(`"${line}"`)):'';};
      // 국기와 여행자의 이모지(🎂)는 빼고 모은다. 버전 기록 글은 예전 문장이라 보지 않는다.
      window.leftovers=()=>{
        const color=/(?:\p{Emoji_Presentation}|\p{Extended_Pictographic}\uFE0F)/gu,flag=/[\u{1F1E6}-\u{1F1FF}]/u,out=[];
        const look=(text,where)=>{for(const mark of (text||'').match(color)||[])if(!flag.test(mark)&&mark!=='🎂')out.push(`${where}: ${mark} ${text.trim().slice(0,40)}`);};
        const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
        for(let node;node=walker.nextNode();)if(!node.parentElement?.closest('script,style,template,#modal-version-history'))look(node.data,node.parentElement?.closest('[id]')?.id);
        for(const element of document.querySelectorAll('[aria-label],[title],[placeholder]'))for(const name of ['aria-label','title','placeholder'])look(element.getAttribute(name),name);
        return [...new Set(out)];
      };
      openTripWorkspace('icons-trip');
    },trip);
    const saved=await page.evaluate(()=>JSON.stringify(getActiveTrip()));

    // 1. 다섯 탭과 계획의 보기 방식, 자주 여는 창에 앱이 붙인 이모지가 남지 않는다.
    const clean=async where=>{await page.waitForTimeout(60);assert.deepEqual(await page.evaluate(()=>leftovers()),[],where);};
    for(const tab of ['today','plan','expenses','journal','checklist','sync']){await page.evaluate(tab=>switchTab(tab),tab);await clean(tab);}
    for(const mode of ['timeline','map','overview']){await page.evaluate(mode=>{switchTab('plan');document.querySelector(`[data-plan-presentation="${mode}"]`).click();},mode);await clean('계획 '+mode);}
    const windows=[['지출 입력','modal-expense',()=>SulsulTravel.ExpenseEditor.openAdd()],['지출 통계','modal-expense-analytics',()=>SulsulTravel.ExpenseAnalytics.open()],['노선도','modal-route-map',()=>SulsulTravel.RouteMap.open()],
      ['퀵 캡슐','modal-quick-capsule',()=>SulsulTravel.QuickCapsule.open()],['설정','modal-settings',()=>SulsulTravel.SettingsUI.open()],['새 여행','modal-create-trip',()=>document.querySelector('[data-on-click="createTrip.open"]').click()]];
    for(const [name,id,open] of windows){await page.evaluate(open);await page.waitForFunction(id=>!document.getElementById(id).classList.contains('sheet-closed'),id);await clean(name);await page.evaluate(id=>closeModal(id,true),id);}
    await page.evaluate(()=>{const trip=structuredClone(getActiveTrip());SulsulTravel.RouteMap.open({...trip,id:'icons-nowhere',countries:[],cities:['가상마을','가상포구'],days:[]});});await page.waitForTimeout(300);
    assert.match(await page.textContent('#routemap-view-metro'),/여정 구간/);await clean('나라 없는 노선도');await page.evaluate(()=>closeModal('modal-route-map',true));
    // 검사가 실제로 찾아내는지 스스로 확인한다.
    assert.equal(await page.evaluate(()=>{const probe=document.createElement('p');probe.textContent='🎯 대조';document.body.append(probe);const found=leftovers().length;probe.remove();return found;}),1);
    assert.deepEqual(await page.evaluate(()=>[...document.querySelectorAll('[data-spirit-icon]')].filter(slot=>!slot.querySelector('.spirit-icon')).map(slot=>slot.dataset.spiritIcon)),[],'빈 아이콘 자리');

    // 2. 시간표: 저장된 표시가 먼저고, 모르는 표시와 '💳'는 종류로 고른다. 제목의 이모지는 그대로다.
    await page.evaluate(()=>{switchTab('plan');document.querySelector('[data-plan-presentation="timeline"]').click();if(document.getElementById('day-body-0').classList.contains('hidden'))document.getElementById('day-chevron-0').click();});
    const spots=await page.$$eval('#day-body-0 .activity-timeline-spot',rows=>rows.map(row=>[iconOf([...row.querySelectorAll('.spirit-icon')].find(icon=>!icon.closest('button')).parentElement),row.querySelector('.timeline-spot-title').textContent]));
    assert.deepEqual(spots,[['train','가상 급행 타기'],['food','가상 점심'],['bag','🎂 생일 저녁'],['bed','가상 숙소']]);
    assert.equal(await page.evaluate(()=>iconOf(document.querySelector('#day-body-0 .tip-box'))),'bulb');
    assert.equal(await page.evaluate(()=>iconOf(document.getElementById('ws-trip-emoji').parentElement)),'compass');

    // 3. 지출: 종류 열 가지가 서로 다르게 보이고, 입력 창과 목록이 같은 그림을 쓴다.
    await page.evaluate(()=>switchTab('expenses'));
    const list=await page.$$eval('.expense-entry-thumb',items=>items.map(iconOf));
    assert.equal(new Set(list).size,10,list.join());
    await page.evaluate(()=>SulsulTravel.ExpenseEditor.openAdd());
    const grid=await page.$$eval('#exp-cat-grid .exp-cat-item',items=>items.map(iconOf));
    assert.deepEqual([...grid].sort(),[...list].sort());
    const size=await page.$eval('#exp-cat-grid .spirit-icon',icon=>icon.getBoundingClientRect().width);assert.ok(size>=20,`종류 아이콘 ${size}px`);
    await page.evaluate(()=>closeModal('modal-expense',true));
    // 통계 도넛 가운데 글자는 세 테마 모두 읽힌다(밝은 테마에서 흰 글자였다).
    for(const theme of ['modern','lightgray','deepblack']){
      const ratio=await page.evaluate(theme=>{SulsulTravel.SettingsUI.setTheme(theme);SulsulTravel.ExpenseAnalytics.open();
        const parse=color=>color.match(/[\d.]+/g).map(Number),light=([r,g,b])=>[r,g,b].map(v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4;}).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);
        let box=document.getElementById('exp-donut-chart-box'),back=null;for(;box&&!back;box=box.parentElement){const style=getComputedStyle(box),color=parse(style.backgroundImage!=='none'?style.backgroundImage.match(/rgba?\([^)]*\)/)[0]:style.backgroundColor);if(color[3]===undefined||color[3]>.9)back=color;}
        return Math.min(...[...document.querySelectorAll('#exp-donut-chart-box text')].map(text=>{const a=light(parse(getComputedStyle(text).fill)),b=light(back);return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);}));},theme);
      assert.ok(ratio>=4.5,`${theme} 도넛 글자 ${ratio.toFixed(2)}`);await page.evaluate(()=>closeModal('modal-expense-analytics',true));
    }
    await page.evaluate(()=>SulsulTravel.SettingsUI.setTheme('modern'));

    // 4. 알림: 넘긴 이름의 아이콘만 그림이 되고, 문구는 글자로만 들어간다(v3.0.1).
    const toast=async (text,name='')=>page.evaluate(([text,name])=>{showToast(text,{mark:name});const mark=document.getElementById('sulsul-global-toast-mark');return {icon:iconOf(mark),shown:mark.getClientRects().length>0,text:document.getElementById('sulsul-global-toast-text').textContent,elements:document.getElementById('sulsul-global-toast-text').childElementCount,color:getComputedStyle(mark).color};},[text,name]);
    const warn=await toast('저장하지 못했습니다.','alert'),done=await toast('저장했습니다.','check');
    assert.deepEqual([warn.icon,warn.text,done.icon,done.text],['alert','저장하지 못했습니다.','check','저장했습니다.']);assert.notEqual(warn.color,done.color,'경고와 완료는 색도 다르다');
    assert.deepEqual(await toast('🦖 공룡 박물관을 담았어요'),{icon:'',shown:false,text:'🦖 공룡 박물관을 담았어요',elements:0,color:warn.color===done.color?warn.color:(await toast('안내')).color});
    assert.deepEqual((({text,elements})=>({text,elements}))(await toast('<img src=x onerror=1>','alert')),{text:'<img src=x onerror=1>',elements:0});

    // 5. 준비물 분류는 그림과 함께 보이고, 고르면 그 분류로 걸러진다.
    await page.evaluate(()=>switchTab('checklist'));
    assert.equal(await page.evaluate(()=>iconOf(document.querySelector('[data-category="서류"]'))),'doc');
    await page.click('[data-category="서류"]');assert.equal(await page.evaluate(()=>State.checklistCategoryFilter),'서류');

    // 6. 화면을 다 돌아도 저장된 여행은 한 글자도 바뀌지 않았다.
    assert.equal(await page.evaluate(()=>JSON.stringify(getActiveTrip())),saved);
    // 새로 만드는 일정 제목에는 이모지를 붙이지 않는다.
    const voucher=await page.evaluate(()=>SulsulTravel.VoucherParser.buildSpotFromVoucher({kind:'lodging',title:'🏨 가상 호텔'}));
    assert.deepEqual([voucher.title,voucher.typeIcon],['가상 호텔','🏨']);
    // 7. 좁은 화면에서도 넘치지 않는다.
    await page.setViewportSize({width:320,height:740});
    for(const tab of ['today','plan','expenses','journal','checklist']){await page.evaluate(tab=>switchTab(tab),tab);await page.waitForTimeout(60);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0,`${tab} 320px`);}
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({ok:true,spots:spots.map(([icon])=>icon),grid}));
  }finally{await browser.close();server.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
