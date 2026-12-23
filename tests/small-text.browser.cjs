/* 가장 작은 글자는 11px이고 320px 화면에서도 넘치지 않는다(v2.8.1). 견본 여행으로 홈·탭·모든 창을 본다.
 * SULSUL_TEXT_REPORT=파일이면 글자가 잘리거나 넘친 곳을 적는다. 글자 크기를 바꿀 때 앞뒤를 견준다. SULSUL_TEXT_WIDTH로 폭을 바꾼다. */
const {chromium}=require('./helpers/playwright.cjs');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const root=path.resolve(process.env.SULSUL_TEST_ROOT||path.join(__dirname,'..')),width=Number(process.env.SULSUL_TEXT_WIDTH)||320;
const types={'.html':'text/html; charset=utf-8','.js':'application/javascript','.mjs':'application/javascript','.css':'text/css','.png':'image/png','.json':'application/json','.woff2':'font/woff2','.ico':'image/x-icon','.webmanifest':'application/manifest+json','.svg':'image/svg+xml'};
const server=http.createServer((req,res)=>{
  const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname),file=path.resolve(root,'.'+(pathname==='/'?'/index.html':pathname));
  if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}
  fs.readFile(file,(error,content)=>{if(error){res.writeHead(404).end();return;}res.setHeader('Cache-Control','no-store');res.setHeader('Content-Type',types[path.extname(file)]||'application/octet-stream');res.end(content);});
});
(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin=`http://127.0.0.1:${server.address().port}`,browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH});
  const context=await browser.newContext({viewport:{width,height:740},serviceWorkers:'block',timezoneId:'Asia/Seoul'}),page=await context.newPage(),errors=[];
  page.setDefaultTimeout(8000);page.on('pageerror',error=>errors.push(error.message));page.on('dialog',dialog=>dialog.accept());
  await context.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
  let failure='';const small=[],clipped=[];
  try{
    await page.goto(origin+'/',{waitUntil:'networkidle'});await page.waitForFunction(()=>window.SulsulShell?.started);
    await page.addStyleTag({content:'*,*::before,*::after{animation:none!important;transition:none!important;scroll-behavior:auto!important}'});
    await page.evaluate(async()=>{await addDemoTrip();await TripRepository.idle();});
    const scan=async(where,selector='body')=>{
      const found=await page.evaluate(selector=>{
        const small=[],clipped=[],seen=new Set(),walker=document.createTreeWalker(document.querySelector(selector),NodeFilter.SHOW_TEXT);
        while(walker.nextNode()){
          const text=walker.currentNode.textContent.trim(),element=walker.currentNode.parentElement;
          if(!text||!/[\p{L}\p{N}]/u.test(text)||element.closest('svg,script,style,option'))continue;
          const box=element.getBoundingClientRect(),style=getComputedStyle(element);if(box.width<2||box.height<2||style.visibility==='hidden')continue;
          if(parseFloat(style.fontSize)<11)small.push(`${style.fontSize} ${text.slice(0,24)}`);
          for(let node=element,depth=0;node&&depth<3;node=node.parentElement,depth++){if(seen.has(node))continue;seen.add(node);
            if(getComputedStyle(node).display!=='inline'&&node.scrollWidth>node.clientWidth+1&&!/auto|scroll/.test(getComputedStyle(node).overflowX))clipped.push(`${node.scrollWidth-node.clientWidth}px <${node.tagName.toLowerCase()}> ${node.textContent.trim().replace(/\s+/g,' ').slice(0,40)}`);}
        }
        return {small:[...new Set(small)],clipped:[...new Set(clipped)],wide:document.documentElement.scrollWidth>innerWidth};
      },selector);
      small.push(...found.small.map(item=>`${where}: ${item}`));clipped.push(...found.clipped.map(item=>`${where}: ${item}`));if(found.wide)clipped.push(`${where}: 화면이 옆으로 밀림`);
    };
    await page.evaluate(()=>switchView('hub'));await scan('홈');
    await page.evaluate(()=>openTripWorkspace(State.trips[0].id));
    for(const tab of ['plan','today','expenses','journal','checklist','sync']){await page.evaluate(tab=>switchTab(tab),tab);await page.waitForTimeout(120);await scan(tab);}
    const ids=await page.evaluate(()=>[...document.querySelectorAll('.sheet-container')].map(element=>element.id));assert.ok(ids.length>=30);
    for(const id of ids){await page.evaluate(id=>openModal(id),id);await page.waitForTimeout(30);await scan(id,'#'+id);await page.evaluate(id=>closeModal(id,true),id);}
    for(const tab of ['theme','ai','data']){await page.evaluate(tab=>SulsulTravel.SettingsUI.open(tab),tab);await page.waitForTimeout(80);await scan('설정 '+tab,'#modal-settings');await page.evaluate(()=>closeModal('modal-settings',true));}
    if(process.env.SULSUL_TEXT_REPORT)fs.writeFileSync(process.env.SULSUL_TEXT_REPORT,clipped.join('\n'));
    assert.deepEqual(small,[],'11px보다 작은 글자');assert.deepEqual(clipped.filter(item=>/옆으로 밀림/.test(item)),[]);assert.deepEqual(errors,[]);
  }catch(error){failure=String(error.stack||error).slice(0,2500);}
  finally{await browser.close();server.close();}
  console.log(JSON.stringify({passed:!failure,width,small:small.length,clipped:clipped.length,failure},null,1));process.exitCode=failure?1:0;
})();
