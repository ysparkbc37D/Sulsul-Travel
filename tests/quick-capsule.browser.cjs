/* 현장 퀵 캡슐 회귀 (v2.2.9, 계획 4단계 20차). 합성 여행만 쓰고 외부 호출은 막는다. 조작은 실제 클릭·입력으로 한다.
 * 음성 인식은 호출을 기록하는 가짜 SpeechRecognition으로 바꿔 끼운다(헤드리스 Chrome에는 실제 마이크가 없다).
 * 1) 오늘 화면의 캡슐 버튼과 여행 도구 메뉴의 캡슐 버튼이 창을 연다(메뉴는 닫힌다).
 * 2) 음성: 마이크 버튼으로 시작(aria-pressed)·결과를 기존 메모 뒤에 이어 붙임·다시 누르면 stop.
 * 3) 음성 중 창을 닫으면 인식을 abort로 끊고, 그 뒤 도착한 결과는 버린다(v2.2.8까지는 닫은 뒤에도 마이크가 켜진 채 받아 적었다).
 * 4) 무드·날짜·관련 일정 선택 → 보관 버튼 저장(음성 사용 표시), 목록의 삭제 버튼(확인) 삭제. 공유 사본 HTML은 글자로만 보인다.
 * 5) 화면의 모든 data-on-* 이름이 등록되어 있고 페이지 오류가 없으며, 320px에서 가로로 넘치지 않는다. */
const {chromium}=require('./helpers/playwright.cjs');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const types={'.html':'text/html; charset=utf-8','.js':'application/javascript','.mjs':'application/javascript','.css':'text/css','.png':'image/png','.json':'application/json','.woff2':'font/woff2','.ico':'image/x-icon','.webmanifest':'application/manifest+json','.svg':'image/svg+xml'};
const server=http.createServer((req,res) => {
  const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
  const file=path.resolve(root,'.'+(pathname==='/' ? '/index.html' : pathname));
  if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}
  fs.readFile(file,(error,content) => {if(error){res.writeHead(404).end();return;}res.setHeader('Cache-Control','no-store');res.setHeader('Content-Type',types[path.extname(file)] || 'application/octet-stream');res.end(content);});
});
const TRIP_ID='capsule-trip';
const seedTrip={id:TRIP_ID,title:'가상 캡슐 여행',startDate:'2031-07-01',durationDays:2,countries:['일본'],cities:['가상시'],revision:0,currency:'KRW',activeCurrencies:['KRW'],budget:0,journals:{},activityRecords:{},checklist:[],expenses:[],exchanges:[],
  days:[{id:'cp-d1',dayNum:1,date:'2031-07-01',title:'첫날',city:'가상시',spots:[{id:'cp-s1',title:'가상 시장',time:'10:00'}]},{id:'cp-d2',dayNum:2,date:'2031-07-02',title:'둘째 날',city:'가상시',spots:[]}],
  momentEntries:[{id:'moment_seed',source:'capsule',date:'2031-07-01',dayIndex:0,time:'09:00',text:'공유 사본 메모 <img id="xss-text" src="x">',mood:'tip',photos:[],photoThumbnails:[],mediaIds:[],coverIndex:0,
    activityLink:{dayIndex:0,spotIndex:0,title:'가상 장소 <b id="xss-link">굵게</b>',date:'2031-07-01',spotId:'cp-s1'},visibility:'private',createdAt:'2031-07-01T00:00:00Z',updatedAt:'2031-07-01T00:00:00Z'}]};

const results=[];
async function check(name,run){try{results.push({name,passed:true,details:await run()});}catch(error){results.push({name,passed:false,error:String(error.stack||error).slice(0,1200)});}}

(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin=`http://127.0.0.1:${server.address().port}`;
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH || undefined});
  const context=await browser.newContext({viewport:{width:390,height:844},timezoneId:'Asia/Seoul',serviceWorkers:'block'});
  await context.addInitScript(seed=>{if(!sessionStorage.getItem('cp-seeded')){sessionStorage.setItem('cp-seeded','1');localStorage.setItem('st_demo_choice_v1','started');localStorage.setItem('st_trips_v2',JSON.stringify([seed]));}},seedTrip);
  // 호출을 기록하는 가짜 음성 인식. 결과는 검사가 fakeSpeech.result(text)로 보낸다.
  await context.addInitScript(()=>{
    window.fakeSpeech={instances:[],result(text){const r=this.instances.at(-1);r?.onresult?.({resultIndex:0,results:[[{transcript:text}]]});}};
    window.SpeechRecognition=class{constructor(){this.started=false;this.stopped=false;this.aborted=false;window.fakeSpeech.instances.push(this);}
      start(){this.started=true;setTimeout(()=>this.onstart?.(),0);}
      stop(){this.stopped=true;setTimeout(()=>this.onend?.(),0);}
      abort(){this.aborted=true;setTimeout(()=>this.onend?.(),0);}};
  });
  const page=await context.newPage(),errors=[],dialogs=[];
  page.setDefaultTimeout(10000);
  page.on('pageerror',error=>errors.push(error.message));
  page.on('dialog',dialog=>{dialogs.push(dialog.message());dialog.accept();});
  await page.route('**/*',route=>new URL(route.request().url()).hostname==='127.0.0.1'?route.continue():route.abort());
  const stored=()=>page.evaluate(async id=>JSON.parse(await TripRepository.readRaw()).find(t=>t.id===id),TRIP_ID);
  const isOpen=()=>page.evaluate(()=>!document.getElementById('modal-quick-capsule').classList.contains('sheet-closed'));
  const closeAll=()=>page.evaluate(()=>document.querySelectorAll('.sheet-container').forEach(e=>{if(!e.classList.contains('sheet-closed'))closeModal(e.id,true);}));
  const speech=()=>page.evaluate(()=>window.fakeSpeech.instances.map(r=>({started:r.started,stopped:r.stopped,aborted:r.aborted})));
  try{
    await page.goto(origin+'/',{waitUntil:'networkidle'});
    await page.waitForFunction(()=>window.SulsulShell?.started);
    await page.addStyleTag({content:'*,*::before,*::after{animation:none!important;transition:none!important;scroll-behavior:auto!important}'});
    await page.evaluate(id=>{openTripWorkspace(id);switchTab('today');},TRIP_ID);

    await check('오늘 화면과 여행 도구 메뉴의 캡슐 버튼이 창을 연다',async()=>{
      const todayButton=page.locator('#tab-content-today [data-on-click="capsule.open"]').first();
      await todayButton.scrollIntoViewIfNeeded();await todayButton.click();
      const fromToday=await isOpen();await page.waitForTimeout(400);await closeAll();
      const menu=page.locator('details:has([data-on-click="capsule.open"])').first();
      await menu.locator('summary').click();
      await menu.locator('[data-on-click="capsule.open"]').click();
      const fromMenu=await isOpen(),menuClosed=await menu.evaluate(element=>!element.open);
      assert.deepEqual({fromToday,fromMenu,menuClosed},{fromToday:true,fromMenu:true,menuClosed:true});
      return 'ok';
    });

    await check('음성: 시작·이어 붙이기·다시 누르면 멈춤',async()=>{
      await page.fill('#capsule-text-input','먼저 적은 메모');
      await page.click('#capsule-mic-btn');
      await page.waitForFunction(()=>document.getElementById('capsule-mic-btn').getAttribute('aria-pressed')==='true');
      await page.evaluate(()=>window.fakeSpeech.result('가상 음성 감상'));
      assert.equal(await page.inputValue('#capsule-text-input'),'먼저 적은 메모 가상 음성 감상','기존 메모 뒤에 이어 붙인다');
      await page.click('#capsule-mic-btn');
      assert.deepEqual((await speech()).at(-1),{started:true,stopped:true,aborted:false},'다시 누르면 stop');
      await page.waitForFunction(()=>document.getElementById('capsule-mic-btn').getAttribute('aria-pressed')==='false');
      return 'ok';
    });

    await check('음성 중 창을 닫으면 인식을 끊고, 닫은 뒤 도착한 결과는 버린다',async()=>{
      await page.click('#capsule-mic-btn');
      await page.waitForFunction(()=>document.getElementById('capsule-mic-btn').getAttribute('aria-pressed')==='true');
      const before=await page.inputValue('#capsule-text-input');
      await page.waitForTimeout(400);
      await page.click('#modal-quick-capsule [data-on-click="shell.closeModal"][aria-label="퀵 캡슐 닫기"]');
      assert.equal(await isOpen(),false);
      assert.deepEqual((await speech()).at(-1),{started:true,stopped:false,aborted:true},'창을 닫으면 abort');
      await page.evaluate(()=>window.fakeSpeech.result('닫은 뒤 들린 말'));
      const after=await page.evaluate(()=>({text:document.getElementById('capsule-text-input').value,recording:State.capsuleEditor.recording}));
      assert.deepEqual(after,{text:before,recording:false},'닫은 뒤 결과는 쓰지 않는다');
      return {before};
    });

    await check('무드·날짜·관련 일정 → 보관 저장, 목록에서 삭제, 공유 사본 HTML은 글자로만',async()=>{
      await page.evaluate(()=>SulsulTravel.QuickCapsule.open());
      await page.selectOption('#capsule-day-select','0');
      assert.match(await page.textContent('#quick-capsule-content'),/공유 사본 메모 <img id="xss-text" src="x">/);
      assert.match(await page.textContent('#quick-capsule-content'),/가상 장소 <b id="xss-link">굵게<\/b>/);
      assert.equal(await page.evaluate(()=>['xss-text','xss-link'].filter(id=>document.getElementById(id)).length),0);
      await page.click('#quick-capsule-content [data-on-click="capsule.mood"][data-mood="food"]');
      assert.equal(await page.getAttribute('#quick-capsule-content [data-on-click="capsule.mood"][data-mood="food"]','aria-pressed'),'true');
      await page.selectOption('#capsule-spot-select','cp-s1');
      await page.click('#capsule-mic-btn');
      await page.waitForFunction(()=>document.getElementById('capsule-mic-btn').getAttribute('aria-pressed')==='true');
      await page.evaluate(()=>window.fakeSpeech.result('가상 야시장 감상'));
      await page.click('#capsule-save-btn');
      const saved=(await stored()).momentEntries.find(entry=>entry.text==='가상 야시장 감상');
      assert.deepEqual({mood:saved.mood,capture:saved.capture,date:saved.date,link:saved.activityLink?.spotId},{mood:'food',capture:'voice',date:'2031-07-01',link:'cp-s1'});
      assert.equal((await speech()).at(-1).stopped,true,'보관하면 음성을 멈춘다');
      assert.equal(await page.inputValue('#capsule-text-input'),'');
      await page.click(`#quick-capsule-content [data-on-click="capsule.remove"][data-entry="${saved.id}"]`);
      assert.ok(dialogs.some(message=>message.includes('이 캡슐의 글과 사진을 삭제할까요')));
      assert.equal((await stored()).momentEntries.some(entry=>entry.id===saved.id),false,'삭제');
      assert.equal((await stored()).momentEntries.some(entry=>entry.id==='moment_seed'),true,'다른 캡슐은 남는다');
      await page.selectOption('#capsule-day-select','1');
      assert.equal(await page.evaluate(()=>State.capsuleEditor.dayIndex),1);
      return {id:saved.id};
    });

    await check('연속 다문장 음성 인식·동행자 화자 태그·오프라인 캡슐 일기 초안 검토(v2.6.0)',async()=>{
      await page.selectOption('#capsule-day-select','1');
      await page.fill('#capsule-speaker-input','동행자 민수');
      await page.click('#capsule-mic-btn');
      await page.waitForFunction(()=>document.getElementById('capsule-mic-btn').getAttribute('aria-pressed')==='true');
      await page.evaluate(()=>{
        const r=window.fakeSpeech.instances.at(-1);
        r?.onresult?.({resultIndex:1,results:[[{transcript:'첫 번째 문장'}],[{transcript:'두 번째 문장'}]]});
      });
      assert.equal(await page.inputValue('#capsule-text-input'),'첫 번째 문장 두 번째 문장','resultIndex=1이어도 앞 문장을 잃지 않는다');
      await page.click('#capsule-save-btn');
      const saved=(await stored()).momentEntries.find(entry=>entry.text==='첫 번째 문장 두 번째 문장');
      assert.equal(saved?.speaker,'동행자 민수');
      assert.match(await page.textContent('#quick-capsule-content'),/동행자 민수/);
      // API 키 없이 오프라인 상태에서도 로컬 초안 검토 창이 열린다
      await page.click('#btn-ai-synthesize-diary');
      await page.waitForFunction(()=>!document.getElementById('modal-ai-draft-review')?.classList.contains('sheet-closed'));
      const reviewText=await page.textContent('#modal-ai-draft-review');
      assert.match(reviewText,/화자:동행자 민수/);
      assert.match(reviewText,/첫 번째 문장 두 번째 문장/);
      await page.click('#modal-ai-draft-review [data-on-click="aiDraft.reject"]');
      await page.waitForFunction(()=>document.getElementById('modal-ai-draft-review')?.classList.contains('sheet-closed'));
      // 캡슐 카드는 테마를 따르고(v3.0.1, 예전에는 늘 어두운 판), 삭제 단추는 어느 테마에서나 바탕과 4.5:1 이상 벌어진다.
      const removeContrast=await page.evaluate(()=>{
        const rgb=text=>text.match(/[\d.]+/g).map(Number),light=([r,g,b])=>{const f=v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4;};return .2126*f(r)+.7152*f(g)+.0722*f(b);};
        return ['modern','lightgray','deepblack'].map(theme=>{
          SulsulTravel.SettingsUI.setTheme(theme);
          const btn=document.querySelector('.capsule-list-item [data-on-click="capsule.remove"]');let ground=btn;
          while(ground&&(rgb(getComputedStyle(ground).backgroundColor)[3]??1)<1)ground=ground.parentElement;
          const [a,b]=[light(rgb(getComputedStyle(btn).color)),light(rgb(getComputedStyle(ground).backgroundColor))].sort((x,y)=>y-x);
          return (a+.05)/(b+.05);
        });
      });
      assert.equal(removeContrast.length,3);assert.ok(removeContrast.every(ratio=>ratio>=4.5),`캡슐 삭제 단추 대비 ${removeContrast.map(ratio=>ratio.toFixed(1))}`);
      await page.evaluate(()=>SulsulTravel.SettingsUI.setTheme('modern'));
      return {speaker:saved.speaker};
    });

    await check('화면의 모든 data-on-* 이름이 등록되어 있고, 320px에서 가로로 넘치지 않는다',async()=>{
      await page.setViewportSize({width:320,height:740});
      await page.selectOption('#capsule-day-select','0');
      const names=await page.evaluate(()=>[...new Set([...document.querySelectorAll('[data-on-click],[data-on-change],[data-on-input]')].map(e=>e.dataset.onClick||e.dataset.onChange||e.dataset.onInput))].map(name=>[name,SulsulTravel.UiActions.has(name)]));
      assert.deepEqual(names.filter(([,ok])=>!ok),[]);
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
      await closeAll();
      return names.map(([name])=>name).filter(name=>/^capsule\./.test(name)).sort();
    });

    await check('페이지 오류가 없다',async()=>{assert.deepEqual(errors,[]);return {dialogs:dialogs.length};});
  }finally{await browser.close();server.close();}
  const passed=results.every(result=>result.passed);
  console.log(JSON.stringify({passed,checks:results.length,results},null,2));
  process.exitCode=passed?0:1;
})().catch(error=>{console.error(error);process.exitCode=1;server.close();});
