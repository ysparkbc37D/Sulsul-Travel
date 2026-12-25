/* 여행정령과 첫 화면(v2.9.1): 정령이 먼저 보이고, 짙은 단추는 하나뿐이고, 말풍선이 실제로 예제를 연다.
 * 움직임은 정한 만큼만 있고 움직임 줄이기에서는 멈춘다. 레벨·방문 지도·10초 기록·빈 화면의 그림이 모두 떠야 한다. */
const {chromium}=require('./helpers/playwright.cjs');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const root=path.resolve(process.env.SULSUL_TEST_ROOT||path.join(__dirname,'..'));
const types={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.png':'image/png','.webp':'image/webp','.json':'application/json','.woff2':'font/woff2'};
const server=http.createServer((req,res)=>{
  const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname),file=path.resolve(root,'.'+(pathname==='/'?'/index.html':pathname));
  if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}
  fs.readFile(file,(error,content)=>{if(error){res.writeHead(404).end();return;}res.setHeader('Content-Type',types[path.extname(file)]||'application/octet-stream');res.end(content);});
});
const HERO='#demo-onboarding-offer';

(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin=`http://127.0.0.1:${server.address().port}`,browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,headless:true}),errors=[];
  const open=async(options={})=>{
    const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block',timezoneId:'Asia/Seoul',...options}),page=await context.newPage();
    await context.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
    page.setDefaultTimeout(8000);page.on('pageerror',error=>errors.push(error.message));
    await page.goto(origin+'/');await page.waitForFunction(()=>window.SulsulShell?.started);return page;
  };
  const drawn=(page,selector)=>page.waitForFunction(selector=>{const image=document.querySelector(selector);return image?.complete&&image.naturalWidth>0&&image.getBoundingClientRect().width>30;},selector);
  try{
    const page=await open();
    // 1. 배치: 정령이 화면 위쪽에 크게 있고, 말풍선이 정령을 가리지 않으며, 주 단추까지 첫 화면에 들어온다.
    await drawn(page,HERO+' .spirit-guide img');
    for(const width of [320,360,390,430,768,1100]){
      await page.setViewportSize({width,height:844});await page.waitForTimeout(80);
      const box=await page.evaluate(hero=>{const at=selector=>{const {left,right,top,bottom,width,height}=document.querySelector(hero+' '+selector).getBoundingClientRect();return {left,right,top,bottom,width,height};};
        return {guide:at('.spirit-guide img'),bubble:at('.spirit-bubble'),primary:at('.spirit-primary'),over:document.documentElement.scrollWidth-innerWidth};},HERO);
      assert.equal(box.over,0,`${width}px 가로 넘침`);
      assert.ok(box.guide.height>=240&&box.guide.top<200,`${width}px 정령 ${JSON.stringify(box.guide)}`);
      assert.ok(box.bubble.left>=box.guide.right-18,`${width}px 말풍선이 정령 얼굴을 가린다`);
      assert.ok(box.bubble.right<=width&&box.bubble.height>=44&&box.primary.height>=44);
      assert.ok(box.primary.bottom<=844,`${width}px 주 단추가 첫 화면 밖에 있다`);
    }
    await page.setViewportSize({width:390,height:844});
    // 2. 위계: 첫 화면에서 바탕이 짙은 단추는 하나다. 테마를 바꿔도 같다.
    for(const theme of ['modern','lightgray','deepblack']){
      const strong=await page.evaluate(theme=>{SulsulTravel.SettingsUI.setTheme(theme);
        const accent=getComputedStyle(document.querySelector('#demo-onboarding-offer .spirit-primary')).backgroundColor,surface=getComputedStyle(document.querySelector('#demo-onboarding-offer')).backgroundColor;
        const filled=[...document.querySelectorAll('header button,#view-hub button')].filter(button=>button.getClientRects().length).filter(button=>getComputedStyle(button).backgroundColor===accent||getComputedStyle(button).backgroundImage!=='none').map(button=>button.dataset.onClick||button.id);
        const add=document.querySelector('#header-btn-create-trip'),ink=getComputedStyle(add.querySelector('span')).color;
        return {accent,surface,filled,ink,paper:getComputedStyle(document.body).backgroundColor};},theme);
      assert.notEqual(strong.accent,strong.surface,theme);assert.deepEqual(strong.filled,['createTrip.dismissDemoAndOpen'],theme);assert.notEqual(strong.ink,strong.paper,theme);
    }
    await page.evaluate(()=>SulsulTravel.SettingsUI.setTheme('modern'));
    // 3. 움직임: 손가락을 따라 배경 4px, 정령 6px 안에서만 움직인다.
    const move=async()=>{const shift=()=>page.evaluate(()=>{const x=element=>new DOMMatrix(getComputedStyle(...element).transform).e;return {guide:x([document.querySelector('.spirit-guide')]),scene:x([document.querySelector('.spirit-scene'),'::before'])};});
      const box=await page.locator(HERO).boundingBox();await page.mouse.move(box.x+box.width-4,box.y+150);await page.waitForTimeout(450);return shift();};
    const moved=await move();assert.ok(moved.guide>3&&moved.guide<=6,JSON.stringify(moved));assert.ok(moved.scene<-2&&moved.scene>=-4,JSON.stringify(moved));
    // 4. 카드마다 맞는 포즈가 뜨고, 그 자리의 단추가 제 창을 연다.
    await page.evaluate(()=>document.querySelector('#hub-visit-map-banner').scrollIntoView());
    for(const selector of ['#hub-level-banner .spirit-pose-sprout','#hub-visit-map-banner .spirit-pose-pin','#btn-hub-quick-visit .spirit-pose-pencil'])await drawn(page,selector);
    await page.locator('#btn-hub-quick-visit').click();await drawn(page,'#modal-quick-visit .spirit-pose-pencil');await page.waitForTimeout(400);await page.evaluate(()=>closeModal('modal-quick-visit',true));
    // 5. 나중에 → 빈 화면에는 지도를 펼친 정령이 남는다.
    await page.locator(HERO+' [data-on-click="demo.dismiss"]').click();await page.evaluate(()=>{SulsulTravel.HubView.render();scrollTo(0,0);});await drawn(page,'.hub-empty-spirit .spirit-pose-map');
    assert.notEqual(await page.evaluate(()=>getComputedStyle(document.querySelector('#header-btn-create-trip')).backgroundColor),'rgba(0, 0, 0, 0)');
    // 6. 첫 화면·레벨·지도에 기기마다 모양이 다른 이모지가 남아 있지 않다.
    const emoji=async selector=>page.evaluate(selector=>(document.querySelector(selector).textContent.match(/(?!©)\p{Extended_Pictographic}/gu)||[]).join(''),selector);
    assert.equal(await emoji('#view-hub'),'');
    await page.evaluate(()=>SulsulTravel.TravelLevelUI.open());assert.equal(await emoji('#modal-travel-level'),'');await page.evaluate(()=>closeModal('modal-travel-level',true));
    await page.evaluate(()=>SulsulTravel.VisitMapUI.open());assert.equal(await emoji('#modal-visit-map'),'');
    // 7. 말풍선은 장식이 아니라 예제를 여는 단추다. 움직임 줄이기를 켜면 떠다니지도 따라오지도 않는다.
    const calm=await open({reducedMotion:'reduce'});
    assert.deepEqual(await calm.evaluate(()=>[getComputedStyle(document.querySelector('.spirit-guide img')).animationName,getComputedStyle(document.querySelector('.spirit-shadow')).animationName]),['none','none']);
    const box=await calm.locator(HERO).boundingBox();await calm.mouse.move(box.x+box.width-4,box.y+150);await calm.waitForTimeout(300);
    assert.deepEqual(await calm.evaluate(()=>[getComputedStyle(document.querySelector('.spirit-guide')).transform,document.querySelector('#demo-onboarding-offer').style.getPropertyValue('--spirit-x')||'0']),['none','0']);
    await calm.locator(HERO+' .spirit-bubble').click();await calm.waitForFunction(()=>State.trips.length===1&&State.trips[0].isSample);
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({pass:true,parallax:moved,widths:6}));
  }finally{await browser.close();server.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
