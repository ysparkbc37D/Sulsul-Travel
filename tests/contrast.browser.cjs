/* 글자 대비(v2.8.8). 화면 다섯 개와 창을 테마마다 하나씩 열어, 실제로 그려진 글자색과 배경색으로 대비를 잰다.
 * 기준은 WCAG AA: 보통 글자 4.5, 큰 글자(24px 또는 굵은 18.66px) 3. 가상 예제 여행만 쓴다.
 * v2.8.7에서는 밝은 테마의 긴급 전화·기사님 카드·매거진 등 창 9곳에서 대비가 1.1~4.4였다. 밝은 테마의 글자색 규칙이
 * 늘 어두운 판 위의 글자까지 진하게 바꾼 탓이다. 어두운 판은 css/app-theme.css의 '어느 테마에서나 어두운 판'에 이름을 적는다.
 * v2.8.8의 이 검사는 화면에 main이 둘인 것을 모르고 늘 허브의 main만 봐서 여행 안의 탭을 재지 않았다. 이제 보이는 main을 재고,
 * 글자를 거의 재지 못한 화면이 있으면 실패한다(v2.8.9).
 * 재지 않는 것: 사진이나 url() 배경 위의 글자, 쓸 수 없는(disabled) 버튼, 입력 칸의 안내 글. */
const {chromium}=require('./helpers/playwright.cjs');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const root=path.resolve(process.env.SULSUL_TEST_ROOT||path.join(__dirname,'..'));
const types={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.png':'image/png','.webp':'image/webp','.json':'application/json','.woff2':'font/woff2'};
const server=http.createServer((req,res)=>{
  const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname),file=path.resolve(root,'.'+(pathname==='/'?'/index.html':pathname));
  if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}
  fs.readFile(file,(error,content)=>{if(error){res.writeHead(404).end();return;}res.setHeader('Content-Type',types[path.extname(file)]||'application/octet-stream');res.end(content);});
});
const THEMES=['modern','lightgray','deepblack'];
const WINDOWS=['versionHistory.open','settings.open','settings.openUserGuide','settings.openPrivacy','settings.openDonation','settings.openDeviceSync','essay.open','essay.openNew','visitMap.openQuick','gravityMap.open','travelLevel.open','lifetimeAnalytics.open','createTrip.open','capsule.open','share.open','tripText.open','tripCalendar.open','receivedLink.open','itineraryPaste.open','companionModals.openMagazine','companionModals.openSos','companionModals.openTaxi','phrasebook.open','fieldTools.openCurrency','aiChat.open','draftStudio.open','scheduleTuning.open','scheduleTuning.openAddSpot','split.open','voucher.open','routeMap.openFromSettings','tripCities.open','photoOptimization.open','hub.openPdf','expenses.add','expenses.exchange','expenses.ratesManager','expenses.analytics','expenses.addCurrency','expenses.initialFunds'];

// 페이지 안에서 돈다. 배경은 조상을 거슬러 올라가 겹쳐 그린 색이고, 그라데이션은 색마다 재어 가장 낮은 값을 쓴다.
function audit(){
  const pen=document.createElement('canvas').getContext('2d',{willReadFrequently:true}),known=new Map();
  const rgba=color=>{if(!known.has(color)){pen.clearRect(0,0,1,1);pen.fillStyle='#000';pen.fillStyle=color;pen.fillRect(0,0,1,1);const data=pen.getImageData(0,0,1,1).data;known.set(color,[data[0],data[1],data[2],data[3]/255]);}return [...known.get(color)];};
  const light=color=>{const [r,g,b]=color.slice(0,3).map(value=>{value/=255;return value<=.03928?value/12.92:((value+.055)/1.055)**2.4;});return .2126*r+.7152*g+.0722*b;};
  const over=(top,under)=>[0,1,2].map(i=>top[i]*top[3]+under[i]*(1-top[3])).concat(1);
  const base=rgba(getComputedStyle(document.body).backgroundColor);base[3]=1;
  const box=[...document.querySelectorAll('.sheet-container:not(.sheet-closed)')].at(-1)||[...document.querySelectorAll('main')].find(main=>main.getClientRects().length)||document.body,walker=document.createTreeWalker(box,NodeFilter.SHOW_TEXT),low={};let count=0;
  while(walker.nextNode()){
    const text=walker.currentNode.textContent.trim(),element=walker.currentNode.parentElement;if(!/[\p{L}\p{N}]/u.test(text))continue;
    const area=element.getBoundingClientRect(),style=getComputedStyle(element);
    if(area.width<2||area.height<2||style.visibility==='hidden'||element.closest('.sheet-closed,[hidden],[disabled],[aria-disabled=true],.sr-only,option'))continue;
    const layers=[];let picture=false,opacity=1;
    for(let node=element;node;node=node.parentElement)opacity*=Number(getComputedStyle(node).opacity);
    for(let node=element;node;node=node.parentElement){
      const {backgroundImage:image,backgroundColor}=getComputedStyle(node);
      if(image.includes('gradient')){const colors=(image.match(/(rgba?\([^)]*\)|color\([^)]*\)|oklch\([^)]*\)|#[0-9a-f]{3,8})/gi)||[]).map(rgba);layers.push(colors);if(colors.every(color=>color[3]>=1))break;}
      else if(image.includes('url(')){picture=true;break;}
      const color=rgba(backgroundColor);if(color[3]>0){layers.push([color]);if(color[3]>=1)break;}
    }
    if(picture)continue;
    let backs=[base];for(const layer of layers.reverse())backs=layer.flatMap(color=>backs.map(back=>over(color,back))).slice(0,16);
    // SVG 안의 글자는 color가 아니라 fill로 칠한다(v2.9.2).
    const inkColor=element instanceof SVGElement?style.fill:style.color;
    const ratio=Math.min(...backs.map(back=>{const ink=rgba(inkColor);ink[3]*=opacity;const a=light(over(ink,back)),b=light(back);return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);}));
    const size=parseFloat(style.fontSize),large=size>=24||(size>=18.66&&Number(style.fontWeight)>=700);
    count++;if(ratio<(large?3:4.5)-.005)low[text.slice(0,30)]=Number(ratio.toFixed(2));
  }
  return {id:box.id||box.tagName,count,low};
}

async function scan(browser,origin,theme){
  const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block',timezoneId:'Asia/Seoul'}),page=await context.newPage(),faint=[],unopened=[],errors=[];let texts=0;
  await context.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
  page.setDefaultTimeout(8000);page.on('dialog',dialog=>dialog.accept());page.on('pageerror',error=>errors.push(error.message));
  await page.goto(origin+'/');await page.waitForFunction(()=>window.SulsulShell?.started);
  await page.addStyleTag({content:'*,*::before,*::after{animation:none!important;transition:none!important}'});
  // 색이 옮겨 가는 도중에 재면 앱과 다른 값이 나온다. 끝나는 움직임이 모두 끝난 뒤에 잰다(v2.9.1).
  const settled=()=>page.evaluate(()=>Promise.all(document.getAnimations().filter(item=>item.effect?.getComputedTiming().iterations!==Infinity).map(item=>item.finished.catch(()=>{}))).then(()=>true));
  const measure=async label=>{await page.waitForTimeout(60);await settled();const {id,count,low}=await page.evaluate(audit);texts+=count;if(count<3)unopened.push(`${label}: 글자 ${count}개만 쟀다`);for(const [text,ratio] of Object.entries(low))faint.push(`${theme} ${label}(${id}) ${ratio} ${text}`);};
  await page.evaluate(theme=>SulsulTravel.SettingsUI.setTheme(theme),theme);await measure('첫 화면');
  await page.evaluate(async theme=>{SulsulTravel.SettingsUI.setTheme(theme);await addDemoTrip();const trip=structuredClone(getActiveTrip());
    trip.momentEntries=[...(trip.momentEntries||[]),{id:'contrast-capsule',source:'capsule',date:trip.days[0].date,dayIndex:0,time:'10:00',text:'가상 순간',mood:'설렘',photos:[],photoThumbnails:[],mediaIds:[],coverIndex:0,visibility:'private'}];
    // 지출이 있어야 통계의 그림과 막대가 그려진다.
    trip.expenses=[...(trip.expenses||[]),...['meal','transport','lodging'].map((cat,index)=>({id:'contrast-'+cat,cat,title:'가상 '+cat,amount:1000,curr:'KRW',krw:1000*(index+1),date:trip.days[0].date,payMethod:index%2?'cash':'card',photos:[]}))];
    await commitTripsCommand(State.trips.map(item=>item.id===trip.id?trip:item),{bumpTripId:trip.id});},theme);
  await page.evaluate(()=>switchView('hub'));await measure('허브');
  for(const tab of ['plan','today','expenses','journal','checklist']){await page.evaluate(tab=>{switchView('workspace');switchTab(tab);},tab);await measure(tab);}
  for(const view of ['timeline','map']){await page.evaluate(view=>{switchTab('plan');SulsulTravel.PlanBlocks.switchSubTab(view);},view);await measure(view);}
  for(const name of WINDOWS){
    // 화면에 있는 단추의 data-* 값을 그대로 쓰되, 가려진 탭에 있어도 열 수 있게 사본을 누른다.
    await page.evaluate(name=>{const source=document.querySelector(`[data-on-click="${name}"]`),button=source?source.cloneNode(true):document.createElement('button');button.dataset.onClick=name;button.style.cssText='position:fixed;top:0;left:0';document.body.append(button);button.click();button.remove();},name);
    const opened=await page.waitForFunction(()=>document.querySelector('.sheet-container:not(.sheet-closed)'),null,{timeout:2500}).then(()=>true,()=>false);
    if(!opened){unopened.push(name);continue;}
    await measure(name);
    await page.evaluate(async()=>{for(const sheet of [...document.querySelectorAll('.sheet-container:not(.sheet-closed)')].reverse())await closeModal(sheet.id,true);});
  }
  await context.close();return {theme,texts,faint,unopened,errors};
}

(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin=`http://127.0.0.1:${server.address().port}`,browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH});
  try{
    const seen=await Promise.all(THEMES.map(theme=>scan(browser,origin,theme)));
    console.log(JSON.stringify(seen.map(({theme,texts,faint,unopened})=>({theme,texts,faint:faint.length,unopened}))));
    assert.deepEqual(seen.flatMap(result=>result.faint),[],'대비가 모자란 글자');
    assert.deepEqual(seen.flatMap(result=>result.unopened),[],'열리지 않은 창은 재지 못했다');
    assert.deepEqual(seen.flatMap(result=>result.errors),[]);
    assert.ok(seen.every(result=>result.texts>2000),'글자를 충분히 재지 못했다');
  }finally{await browser.close();server.close();}
})().catch(error=>{console.error(error);process.exitCode=1;server.close();});
