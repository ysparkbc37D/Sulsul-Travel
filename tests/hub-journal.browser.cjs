/* 홈 개편 회귀(v3.0.1): 정령 무대와 상태 독, 두 줄 머리글, 하단 5칸 독, 두 칸 기록 카드. 합성 자료와 임시 프로필만 쓴다.
 * 여행이 있으면 정령 무대가 홈 맨 위에 있고 말풍선은 10초 기록을, 상태 독은 레벨 창을 연다. 독의 수에는 예시를 넣지 않는다.
 * 하단 독은 홈에서만 보이고, 창(z 50~)보다 아래에 있으며, 끝까지 내리면 꼬리말을 가리지 않는다. */
const {chromium}=require('./helpers/playwright.cjs');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const root=path.resolve(process.env.SULSUL_TEST_ROOT||path.join(__dirname,'..'));
const types={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.png':'image/png','.webp':'image/webp','.json':'application/json','.woff2':'font/woff2'};
const server=http.createServer((req,res)=>{
  const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname),file=path.resolve(root,'.'+(pathname==='/'?'/index.html':pathname));
  if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}
  fs.readFile(file,(error,content)=>{if(error){res.writeHead(404).end();return;}res.setHeader('Content-Type',types[path.extname(file)]||'application/octet-stream');res.end(content);});
});
const trip=(id,extra={})=>({id,title:`가상 여행 ${id}`,startDate:'2030-05-01',endDate:'2030-05-03',durationDays:3,timeZone:'Asia/Seoul',countries:['대한민국'],cities:['강릉'],revision:0,currency:'KRW',activeCurrencies:['KRW'],status:'upcoming',
  days:[1,2,3].map(n=>({id:`${id}-d${n}`,dayNum:n,date:`2030-05-0${n}`,city:'강릉',title:`Day ${n}`,spots:[]})),journals:{},expenses:[],checklist:[],activityRecords:{},momentEntries:[],...extra});
const results=[],check=async(name,fn)=>{try{results.push({name,passed:true,detail:await fn()});}catch(error){results.push({name,passed:false,error:String(error.stack||error)});}};

(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin=`http://127.0.0.1:${server.address().port}`,browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,headless:true}),errors=[];
  const open=async(trips,options={})=>{
    const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block',timezoneId:'Asia/Seoul',...options}),page=await context.newPage();
    await context.addInitScript(list=>{if(!sessionStorage.getItem('seeded')){sessionStorage.setItem('seeded','1');localStorage.setItem('st_demo_choice_v1','started');localStorage.setItem('st_trips_v2',JSON.stringify(list));}},trips);
    await context.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
    page.setDefaultTimeout(8000);page.on('pageerror',error=>errors.push(error.message));
    await page.goto(origin+'/');await page.waitForFunction(()=>window.SulsulShell?.started);return {context,page};
  };
  const isOpen=(page,id)=>page.waitForFunction(id=>{const modal=document.getElementById(id);return modal&&!modal.classList.contains('sheet-closed');},id);
  const shut=(page,id)=>page.evaluate(id=>closeModal(id,true),id);
  try{
    const {page}=await open([trip('a'),trip('b')]);

    await check('정령 무대가 홈 맨 위에 있고, 말풍선은 10초 기록을, 상태 독은 레벨 창을 연다',async()=>{
      await page.waitForFunction(()=>{const image=document.querySelector('#hub-hero-stage .spirit-guide img');return image?.complete&&image.naturalWidth>0;});
      const seen=await page.evaluate(()=>{const top=selector=>Math.round(document.querySelector(selector).getBoundingClientRect().top);return {stage:document.getElementById('hub-hero-stage').hidden,order:top('#hub-hero-stage')<top('#btn-hub-travel-level')&&top('#btn-hub-travel-level')<top('#hub-list-head')&&top('#btn-hub-travel-level')<top('.trip-st-card'),fold:document.querySelector('#btn-hub-travel-level').getBoundingClientRect().bottom<innerHeight-76,joined:Math.abs(document.querySelector('#hub-hero-stage').getBoundingClientRect().bottom-document.querySelector('#hub-level-banner').getBoundingClientRect().top)<=1};});
      assert.deepEqual(seen,{stage:false,order:true,fold:true,joined:true});
      await page.click('#hub-hero-stage .spirit-bubble');await isOpen(page,'modal-quick-visit');await shut(page,'modal-quick-visit');
      await page.click('#btn-hub-travel-level');await isOpen(page,'modal-travel-level');await shut(page,'modal-travel-level');
      return seen;
    });

    await check('상태 독의 수는 저장한 기록을 따르고 예시는 세지 않는다',async()=>{
      const counts=()=>page.textContent('#btn-hub-travel-level .hub-dock-counts > span');
      assert.equal(await counts(),'방문 0 · 찜 0 · 에세이 0');
      await page.evaluate(async()=>{
        const make=(state,regionId,oneLine)=>SulsulTravel.TravelPlaces.createVisit(state,{regionId,date:'2030-01-02',oneLine}).state;
        await SulsulTravel.PlaceStore.mutate(draft=>{const next=make(make(draft,'kr-32-01','가상 기록'),'kr-11','예시 기록');next.visits.find(visit=>visit.oneLine==='예시 기록').isSample=true;return next;});
        SulsulTravel.HubView.render();
      });
      assert.equal(await counts(),'방문 1 · 찜 0 · 에세이 0','예시 방문은 세지 않는다');
      return counts();
    });

    await check('하단 독 다섯 칸은 44px 이상이고 저마다 창을 열며, 창보다 아래에 있고 꼬리말을 가리지 않는다',async()=>{
      const nav='#hub-bottom-nav';
      assert.deepEqual(await page.locator(`${nav} button`).allInnerTexts(),['홈','지도','10초 기록','에세이','통계']);
      for(const [index,id] of [[1,'modal-visit-map'],[2,'modal-quick-visit'],[3,'modal-essays'],[4,'modal-analytics']]){await page.locator(`${nav} button`).nth(index).click();await isOpen(page,id);await shut(page,id);}
      const shape=[];
      for(const width of [320,360,390,430,768,1024,1280]){
        await page.setViewportSize({width,height:844});await page.evaluate(()=>scrollTo(0,document.documentElement.scrollHeight));await page.waitForTimeout(120);
        shape.push(await page.evaluate(()=>{const box=element=>element.getBoundingClientRect(),nav=document.getElementById('hub-bottom-nav'),sheet=document.querySelector('.sheet-container'),footer=box(document.getElementById('hub-sulsul-footer'));
          return {z:Number(getComputedStyle(nav).zIndex)<=35&&Number(getComputedStyle(nav).zIndex)<Number(getComputedStyle(sheet).zIndex)&&Number(getComputedStyle(nav).zIndex)<Number(getComputedStyle(document.querySelector('.companion-app-header')).zIndex),small:[...nav.querySelectorAll('button')].filter(button=>box(button).width<44||box(button).height<44).length,covered:footer.bottom>box(nav).top+1,over:document.documentElement.scrollWidth-innerWidth};}));
      }
      assert.ok(shape.every(item=>item.z&&!item.small&&!item.covered&&item.over<=0),JSON.stringify(shape));
      await page.setViewportSize({width:390,height:844});await page.evaluate(()=>scrollTo(0,0));
      return shape.length;
    });

    await check('여행을 열면 하단 독이 사라지고 여행 바와 다섯 탭이 보인다. 돌아오면 다시 보인다',async()=>{
      const shown=()=>page.evaluate(()=>['#hub-bottom-nav','.companion-trip-bar','#companion-main-nav'].map(selector=>document.querySelector(selector).getClientRects().length>0));
      assert.deepEqual(await shown(),[true,false,false]);
      await page.evaluate(()=>openTripWorkspace('a'));assert.deepEqual(await shown(),[false,true,true]);
      await page.evaluate(()=>switchView('hub'));assert.deepEqual(await shown(),[true,false,false]);
      return 'ok';
    });

    await check('머리글: 정령 얼굴과 손글씨 이름, 버전은 한 줄 아래에 있고 단추 세 개는 44px 이상이다',async()=>{
      const heads=[];
      for(const width of [320,390,768,1280]){
        await page.setViewportSize({width,height:844});await page.waitForTimeout(80);
        heads.push(await page.evaluate(()=>{const box=selector=>document.querySelector(selector).getBoundingClientRect(),name=box('.companion-app-header .font-brand-script'),version=box('#app-ver-badge'),buttons=['#header-btn-analytics','#header-btn-settings','#header-btn-create-trip'].map(box);
          return {face:document.querySelector('.companion-app-header img').getAttribute('src'),apart:version.top>=name.top&&!(version.left<name.right-1&&version.right>name.left+1&&version.top<name.bottom-6),small:buttons.filter(button=>button.width<44||button.height<44).length,overlap:buttons.some(button=>button.left<name.right-1),tall:Math.round(box('.companion-app-header').height)};}));
      }
      assert.ok(heads.every(head=>head.face==='icons/spirit/face.webp'&&!head.small&&!head.overlap&&head.apart&&head.tall<=96),JSON.stringify(heads));
      await page.setViewportSize({width:390,height:844});
      return heads.map(head=>head.tall);
    });

    await check('방문 지도와 에세이는 두 칸으로 나란하고, 여행이 다섯 개보다 적으면 검색 칸은 접혀 있다',async()=>{
      const cards=await page.evaluate(()=>[...document.querySelectorAll('#hub-visit-map-banner [data-on-click]')].filter(e=>e.getClientRects().length).map(e=>{const box=e.getBoundingClientRect();return {act:e.dataset.onClick,top:Math.round(box.top),left:Math.round(box.left),height:Math.round(box.height)};}));
      const main=cards.filter(card=>['visitMap.open','essay.open'].includes(card.act));
      assert.equal(new Set(main.map(card=>card.act)).size,2,JSON.stringify(cards));
      const [map,essay]=['visitMap.open','essay.open'].map(act=>main.find(card=>card.act===act));
      assert.ok(Math.abs(map.top-essay.top)<=1&&essay.left>map.left&&map.height>=44,JSON.stringify(cards));
      assert.equal(await page.evaluate(()=>document.getElementById('hub-filter-panel').getClientRects().length),0);
      return cards.length;
    });

    await check('세 테마에서 정령 무대의 말풍선과 상태 독 글자는 4.5:1 이상 벌어진다',async()=>{
      const ratios=await page.evaluate(()=>{
        const rgb=text=>text.match(/[\d.]+/g).map(Number),light=([r,g,b])=>{const f=v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4;};return .2126*f(r)+.7152*f(g)+.0722*f(b);};
        const out={};
        for(const theme of ['modern','lightgray','deepblack']){
          SulsulTravel.SettingsUI.setTheme(theme);
          out[theme]=['#hub-hero-stage .spirit-bubble','.hub-dock-level strong','.hub-dock-level > span','.hub-dock-counts > span','.hub-dock-counts small'].map(selector=>{
            const element=document.querySelector(selector);let ground=element;while(ground&&(rgb(getComputedStyle(ground).backgroundColor)[3]??1)<1)ground=ground.parentElement;
            const [a,b]=[light(rgb(getComputedStyle(element).color)),light(rgb(getComputedStyle(ground).backgroundColor))].sort((x,y)=>y-x);return Math.round((a+.05)/(b+.05)*10)/10;});
        }
        SulsulTravel.SettingsUI.setTheme('modern');return out;
      });
      assert.ok(Object.values(ratios).flat().every(ratio=>ratio>=4.5),JSON.stringify(ratios));
      return ratios;
    });

    await check('움직임 줄이기에서는 정령과 배경이 멈추고 손가락도 따라가지 않는다',async()=>{
      const still=await open([trip('a')],{reducedMotion:'reduce'});
      await still.page.waitForFunction(()=>document.querySelector('#hub-hero-stage .spirit-guide img')?.naturalWidth>0);
      const state=()=>still.page.evaluate(()=>{const guide=getComputedStyle(document.querySelector('#hub-hero-stage .spirit-guide')),image=getComputedStyle(document.querySelector('#hub-hero-stage .spirit-guide img')),scene=getComputedStyle(document.querySelector('#hub-hero-stage .spirit-scene'),'::before');return [guide.animationName,image.animationName,scene.animationName,guide.transform,scene.transform];});
      const before=await state(),box=await still.page.locator('#hub-hero-stage').boundingBox();
      await still.page.mouse.move(box.x+box.width-6,box.y+box.height/2);await still.page.waitForTimeout(400);
      assert.deepEqual(await state(),before,'움직이지 않는다');assert.ok(before.slice(0,3).every(name=>name==='none'),JSON.stringify(before));
      await still.context.close();return before;
    });

    await check('알림은 홈의 머리 단추를 가리지 않고, 창이 열려 있으면 창의 닫기를 가리지 않는다',async()=>{
      const covered=[];
      for(const width of [320,390,768,1280]){
        await page.setViewportSize({width,height:844});await page.waitForTimeout(80);
        covered.push(await page.evaluate(()=>{
          const over=selector=>{const toast=document.getElementById('sulsul-global-toast').getBoundingClientRect(),box=document.querySelector(selector).getBoundingClientRect();return box.left<toast.right&&box.right>toast.left&&box.top<toast.bottom&&box.bottom>toast.top;};
          showToast('아직 백업한 적이 없습니다. 브라우저 정리나 기기 교체에 대비해 JSON 백업을 받아 두세요.');
          const home=['#header-btn-analytics','#header-btn-settings','#header-btn-create-trip'].filter(over);
          openModal('modal-settings');const inWindow=over('#modal-settings .sheet-x');closeModal('modal-settings',true);
          return [innerWidth,home,inWindow];
        }));
      }
      await page.setViewportSize({width:390,height:844});
      assert.deepEqual(covered,[[320,[],false],[390,[],false],[768,[],false],[1280,[],false]]);
      return 'ok';
    });

    await check('페이지 오류가 없다',async()=>{assert.deepEqual(errors,[]);return 'ok';});
  }finally{await browser.close();server.close();}
  const passed=results.every(result=>result.passed);
  console.log(JSON.stringify({passed,checks:results.length,results},null,2));
  process.exitCode=passed?0:1;
})().catch(error=>{console.error(error);process.exitCode=1;server.close();});
