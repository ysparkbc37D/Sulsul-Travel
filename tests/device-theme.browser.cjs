/* 기기의 밝은·어두운 화면을 따르는 테마(v2.8.1)와 겹친 사진·창을 닫는 순서. 새 프로필만 쓴다.
 * 1) 처음 켠 어두운 기기는 첫 그리기부터 딥 블랙이고, 고르지 않은 상태를 저장하지 않는다. 기기 설정이 바뀌면 바로 따른다.
 * 2) 직접 고르면 기기 설정이 바뀌어도 그대로다. 이미 쓰던 사람의 저장값(modern)도 그대로다. '기기 설정'을 고르면 다시 따른다.
 * 3) 설정의 네 단추는 고른 것 하나만 선택되어 보이고 320px에서 44px 이상이다.
 * 4) 뒤로가기와 Esc는 크게 연 사진을 창보다 먼저 닫는다. */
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
  try{
    const open=async(colorScheme,saved)=>{
      const context=await browser.newContext({viewport:{width:320,height:700},serviceWorkers:'block',timezoneId:'Asia/Seoul',colorScheme}),page=await context.newPage(),errors=[];
      page.setDefaultTimeout(8000);page.on('pageerror',error=>errors.push(error.message));page.on('dialog',dialog=>dialog.accept());
      await context.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
      await page.addInitScript(saved=>{if(saved&&!localStorage.getItem('st_theme'))localStorage.setItem('st_theme',saved);document.addEventListener('DOMContentLoaded',()=>{window.__firstTheme=document.documentElement.dataset.theme;});},saved);
      await page.goto(origin+'/',{waitUntil:'load'});await page.waitForFunction(()=>window.SulsulShell?.started);return {context,page,errors};
    };
    const theme=page=>page.evaluate(()=>[document.documentElement.dataset.theme,document.documentElement.classList.contains('dark'),localStorage.getItem('st_theme')]);
    await check('처음 켠 기기는 기기 설정을 따르고 바뀌면 바로 바뀐다',async()=>{
      const {context,page,errors}=await open('dark');assert.equal(await page.evaluate(()=>window.__firstTheme),'deepblack');assert.deepEqual(await theme(page),['deepblack',true,null]);
      await page.emulateMedia({colorScheme:'light'});await page.waitForFunction(()=>document.documentElement.dataset.theme==='modern');assert.deepEqual(await theme(page),['modern',false,null]);
      await page.emulateMedia({colorScheme:'dark'});await page.waitForFunction(()=>document.documentElement.dataset.theme==='deepblack');assert.equal(await page.getAttribute('meta[name=theme-color]','content'),'#080B12');assert.deepEqual(errors,[]);await context.close();});
    await check('고른 테마는 기기 설정이 바뀌어도 그대로이고, 기기 설정을 고르면 다시 따른다',async()=>{
      const {context,page,errors}=await open('dark','modern');assert.deepEqual([await page.evaluate(()=>window.__firstTheme),...await theme(page)],['modern','modern',false,'modern']);
      await page.evaluate(()=>SulsulTravel.SettingsUI.open('theme'));
      const buttons=()=>page.evaluate(()=>['auto','modern','lightgray','deepblack'].map(name=>{const b=document.getElementById('btn-theme-'+name),r=b.getBoundingClientRect(),idle=getComputedStyle(document.documentElement).getPropertyValue('--surface2').trim();const probe=document.createElement('i');probe.style.color=idle;document.body.append(probe);const idleRgb=getComputedStyle(probe).color;probe.remove();return {name,on:b.getAttribute('aria-pressed')==='true',painted:getComputedStyle(b).backgroundColor!==idleRgb,ok:r.height>=44&&b.scrollWidth<=b.clientWidth+1};}));
      for(const [choice,shown,saved] of [['auto','deepblack','auto'],['modern','modern','modern'],['lightgray','lightgray','lightgray'],['deepblack','deepblack','deepblack'],['auto','deepblack','auto']]){
        await page.locator('#btn-theme-'+choice).click();await page.waitForTimeout(350);const now=await theme(page);assert.equal(now[0],shown);assert.equal(now[2],saved);
        const list=await buttons();assert.deepEqual(list.filter(b=>b.on).map(b=>b.name),[choice]);assert.deepEqual(list.filter(b=>b.painted).map(b=>b.name),[choice],'칠해진 단추 '+choice);assert.ok(list.every(b=>b.ok),JSON.stringify(list));}
      await page.reload();await page.waitForFunction(()=>window.SulsulShell?.started);assert.equal((await theme(page))[0],'deepblack');await page.emulateMedia({colorScheme:'light'});await page.waitForFunction(()=>document.documentElement.dataset.theme==='modern');assert.deepEqual(errors,[]);await context.close();});
    await check('크게 연 사진은 Esc와 뒤로가기로 창보다 먼저 닫힌다',async()=>{
      const {context,page,errors}=await open('light');const state=(modal,viewer)=>page.evaluate(([m,v])=>[!document.getElementById(m).classList.contains('sheet-closed'),!document.getElementById(v).hidden],[modal,viewer]);
      for(const [modal,viewer] of [['modal-expense','expense-photo-viewer'],['modal-activity-record','activity-record-viewer']])for(const way of ['Escape','back']){
        await page.evaluate(([m,v])=>{openModal(m);document.getElementById(v).hidden=false;},[modal,viewer]);await page.waitForTimeout(400);assert.deepEqual(await state(modal,viewer),[true,true]);
        const close=()=>way==='back'?page.evaluate(()=>SulsulTravel.MobileNavigation.goBack()):page.keyboard.press('Escape');
        await close();assert.deepEqual(await state(modal,viewer),[true,false],modal+' '+way);await page.waitForTimeout(400);await close();assert.equal((await state(modal,viewer))[0],false,modal+' '+way);}
      assert.deepEqual(errors,[]);await context.close();});
  }catch(error){results.push({name:'실행',passed:false,error:String(error.stack||error).slice(0,900)});}
  finally{await browser.close();server.close();}
  const passed=results.every(item=>item.passed);console.log(JSON.stringify({passed,results},null,1));process.exitCode=passed?0:1;
})();
