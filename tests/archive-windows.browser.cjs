/* 방문 지도·엽서·10초 기록과 묻고 닫는 창 회귀(v3.0.1): 적던 글을 지키는지, 한글 조합이 이어지는지, 엽서 세 모양의 크기,
 * 지도 이름표와 정령의 자리, 예시를 뺀 수, 수입만 있는 통계, 저장한 보고서의 그림 크기. 합성 자료와 임시 프로필만 쓴다. */
const {chromium}=require('./helpers/playwright.cjs');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const root=path.resolve(process.env.SULSUL_TEST_ROOT||path.join(__dirname,'..'));
const types={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.png':'image/png','.webp':'image/webp','.json':'application/json','.woff2':'font/woff2'};
const server=http.createServer((req,res)=>{
  const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname),file=path.resolve(root,'.'+(pathname==='/'?'/index.html':pathname));
  if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}
  fs.readFile(file,(error,content)=>{if(error){res.writeHead(404).end();return;}res.setHeader('Content-Type',types[path.extname(file)]||'application/octet-stream');res.end(content);});
});
const TRIP={id:'arc',title:'가상 강릉 여행',startDate:'2031-05-01',endDate:'2031-05-02',durationDays:2,timeZone:'Asia/Seoul',countries:['대한민국'],cities:['강릉'],revision:0,currency:'KRW',activeCurrencies:['KRW'],budget:300000,status:'completed',
  days:[0,1].map(i=>({id:`arc-d${i}`,dayNum:i+1,date:`2031-05-0${i+1}`,city:'강릉',title:`강릉 ${i+1}일째`,spots:[{id:`arc-${i}`,time:'10:00',title:'경포 산책',cat:'tour',completed:true,fixed:false}]})),
  journals:{'2031-05-01':{text:'바람이 좋았다.',mood:'좋음'}},checklist:[],activityRecords:{},momentEntries:[],
  expenses:[{id:'arc-in',type:'income',cat:'other',title:'모임 회비',amount:50000,currency:'KRW',exchangeRate:1,date:'2031-05-01',payment:'cash'}]};
const results=[],check=async(name,fn)=>{try{results.push({name,passed:true,detail:await fn()});}catch(error){results.push({name,passed:false,error:String(error.stack||error)});}};
const MORE='#quick-visit-modal-body details:last-of-type'; // 앞의 접힘은 '목록에 없는 곳 직접 추가'다.

(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin=`http://127.0.0.1:${server.address().port}`,browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,headless:true}),errors=[];
  const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block',timezoneId:'Asia/Seoul',acceptDownloads:true}),page=await context.newPage();
  await context.addInitScript(trip=>{if(!sessionStorage.getItem('seeded')){sessionStorage.setItem('seeded','1');localStorage.setItem('st_demo_choice_v1','started');localStorage.setItem('st_trips_v2',JSON.stringify([trip]));}},TRIP);
  await context.route('**/*',route=>{const url=new URL(route.request().url());return url.origin===origin||url.protocol==='file:'||url.protocol==='blob:'?route.continue():route.abort();});
  page.setDefaultTimeout(8000);page.on('pageerror',error=>errors.push(error.message));
  // 묻는 창에는 정해 둔 대로 답하고, 무엇을 물었는지 남긴다.
  const asked=[];let answer=false;page.on('dialog',async dialog=>{asked.push(dialog.message());await(answer?dialog.accept():dialog.dismiss());});
  const isOpen=id=>page.evaluate(id=>{const modal=document.getElementById(id);return Boolean(modal)&&!modal.classList.contains('sheet-closed');},id);
  const closeAll=()=>page.evaluate(()=>{document.querySelectorAll('.sheet-container:not(.sheet-closed)').forEach(modal=>closeModal(modal.id,true));});
  const settle=()=>page.waitForTimeout(400); // 창은 열고 0.35초가 지나야 닫힌다(두 번 누름 막기).
  const cdp=await context.newCDPSession(page);
  // 자모를 하나씩 조합해 넣는다. 도중에 칸을 새로 그리면 조합이 끊겨 '가강강'처럼 남는다.
  const compose=async steps=>{for(const text of steps)await cdp.send('Input.imeSetComposition',{text,selectionStart:text.length,selectionEnd:text.length});await cdp.send('Input.insertText',{text:steps.at(-1)});};
  // 저장하지 않은 것이 있으면 ✕가 묻고, 아니오면 그대로, 예면 닫힌다.
  const asksBeforeClosing=async(id,kept)=>{
    asked.length=0;answer=false;await settle();await page.click(`#${id} .sheet-x`);
    assert.equal(asked.length,1,`${id}: 묻지 않았다`);assert.match(asked[0],/저장하지 않고/);assert.equal(await isOpen(id),true);await kept();
    answer=true;await page.click(`#${id} .sheet-x`);assert.equal(await isOpen(id),false,`${id}: 예라고 해도 닫히지 않는다`);answer=false;
  };
  try{
    await page.goto(origin+'/');await page.waitForFunction(()=>window.SulsulShell?.started);
    await page.addStyleTag({content:'*,*::before,*::after{animation:none!important;transition:none!important;scroll-behavior:auto!important}'});

    await check('10초 기록에서 지도로 가서 골라도, 고르지 않고 돌아와도 적던 글이 남는다',async()=>{
      const state=()=>page.evaluate(()=>({map:!document.getElementById('modal-visit-map').classList.contains('sheet-closed'),region:document.querySelector('#qv-selected-region-pill h4')?.textContent.trim()||'',line:document.getElementById('qv-one-line')?.value}));
      await page.evaluate(()=>SulsulTravel.QuickVisitUI.open());await page.fill('#qv-one-line','적던 글');
      for(const leave of [()=>page.click('#vm-pick-cancel'),()=>page.click('#modal-visit-map .sheet-x'),()=>page.keyboard.press('Escape')]){
        await page.click('#qv-pick-map-btn');await page.waitForFunction(()=>SulsulTravel.KoreaMapPaths);await settle();await leave();await settle();
        assert.deepEqual(await state(),{map:false,region:'',line:'적던 글'});
      }
      await page.click('#qv-pick-map-btn');await settle();await page.click('#vm-tab-domestic');
      await page.click('path[data-sido-id="kr-32"]');await page.click('path[data-region-id="kr-32-05"]');
      const picked=await state();assert.equal(picked.map,false);assert.equal(picked.line,'적던 글');assert.ok(picked.region,JSON.stringify(picked));
      return picked.region;
    });

    await check('10초 기록의 더 적기는 고르는 동안 접히지 않고, 적던 글이 있으면 ✕가 먼저 묻는다',async()=>{
      const pressed=selector=>page.getAttribute(`${MORE} ${selector}`,'aria-pressed'),tag='[data-tag-id]:nth-child(3)',mood='[data-on-click="visitMap.selectQuickMood"]',mate='[data-on-click="visitMap.selectQuickCompanion"]';
      await page.click(`${MORE} summary`);
      for(const selector of [tag,mood,mate]){
        const before=await pressed(selector);await page.click(`${MORE} ${selector}`);
        assert.notEqual(await pressed(selector),before,selector);assert.equal(await page.evaluate(more=>document.querySelector(more).open,MORE),true,`${selector}을 누르자 접혔다`);
      }
      await asksBeforeClosing('modal-quick-visit',async()=>assert.equal(await page.inputValue('#qv-one-line'),'적던 글'));
      return 'ok';
    });

    await check('입력 칸 열 곳에서 한글이 조합되는 동안 끊기지 않는다',async()=>{
      const tiny='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
      const fields=[
        ['10초 기록 지역','#qv-region-search',()=>SulsulTravel.QuickVisitUI.open()],
        ['지도 해외','#vm-overseas-search',()=>SulsulTravel.VisitMapUI.open({tab:'overseas'})],
        ['지도 시군구','#vm-sido-child-search',()=>SulsulTravel.VisitMapUI.open({tab:'domestic',sidoId:'kr-32'})],
        ['에세이 목록','#essay-search-input',()=>SulsulTravel.EssayUI.open()],
        ['에세이 지역','#es-region-search',()=>SulsulTravel.EssayEditorUI.open()],
        ['새 여행 여행지','#create-trip-search-input',()=>openModal('modal-create-trip')],
        ['에세이 본문(사진 슬롯 갱신)','#essay-body-input',photo=>{SulsulTravel.EssayEditorUI.open();SulsulTravel.EssayEditorUI.addContent({photos:[photo]});}],
        ['에세이 사진 캡션','#es-editor-photos input.es-photo-caption',photo=>{SulsulTravel.EssayEditorUI.open();SulsulTravel.EssayEditorUI.addContent({photos:[photo]});}],
        ['라운지 공개 닉네임','#gm-lounge-name',()=>{SulsulTravel.GravityMapUI.open({mode:'lounge'});const d=document.getElementById('gm-lounge-settings');if(d)d.open=true;}],
        ['라운지 모닥불 입력','#gm-campfire-input',()=>{SulsulTravel.GravityMapUI.ui.loungeSamplePreview=true;SulsulTravel.GravityMapUI.open({mode:'lounge'});}]
      ],seen={};
      // 찾는 칸은 글이 다섯 편부터 나온다.
      await page.evaluate(()=>SulsulTravel.EssayStore.mutate(state=>['바다','숲','시장','골목','다리'].reduce((next,title)=>SulsulTravel.TravelEssays.createEssay(next,{title:`가상 ${title}`,oneLine:'가상 한 줄',body:'가상 본문',date:'2031-05-01'}).state,state)));
      for(const [name,selector,open] of fields){
        await closeAll();await page.evaluate(open,tiny);await page.waitForSelector(selector);await page.focus(selector);
        await compose(['ㄱ','가','강','강ㄹ','강르','강릉']);
        const field=await page.evaluate(selector=>({value:document.querySelector(selector).value,focused:document.activeElement===document.querySelector(selector)}),selector);
        assert.deepEqual(field,{value:'강릉',focused:true},name);seen[name]=field.value;
      }
      await closeAll();
      return seen;
    });

    await check('여행 엽서는 세 모양 모두 1080×1350이고 서로 다르며, 아래 단추는 저장과 공유 둘이다',async()=>{
      const essay=await page.evaluate(()=>SulsulTravel.TravelEssays.SAMPLE_PREVIEW_ESSAYS[0].id);
      await page.evaluate(id=>SulsulTravel.PostcardUI.open(id,{sample:true}),essay);
      await page.waitForFunction(()=>!document.getElementById('postcard-share-btn').disabled);
      const styles=await page.$$eval('#modal-essay-postcard [data-style]',buttons=>buttons.map(button=>button.dataset.style)),pictures=[];
      assert.equal(styles.length,3);
      for(const style of styles){
        await page.click(`#modal-essay-postcard [data-style="${style}"]`);
        pictures.push(await page.evaluate(async()=>{
          const canvas=document.getElementById('essay-postcard-canvas'),box=canvas.getBoundingClientRect(),small=Object.assign(document.createElement('canvas'),{width:27,height:34}),pen=small.getContext('2d');
          pen.imageSmoothingQuality='high';pen.drawImage(canvas,0,0,27,34);
          return {size:`${canvas.width}x${canvas.height}`,ratio:Math.round(box.width/box.height*100),inside:box.left>=0&&box.right<=innerWidth,pressed:document.querySelectorAll('#modal-essay-postcard [data-style][aria-pressed="true"]').length,look:[...pen.getImageData(0,0,27,34).data]};
        }));
      }
      assert.ok(pictures.every(item=>item.size==='1080x1350'&&item.ratio===80&&item.inside&&item.pressed===1),JSON.stringify(pictures.map(({look,...item})=>item)));
      // 종이 결은 그릴 때마다 조금 다르다. 줄인 그림의 평균 차이를 재야 모양이 정말 다른지 안다.
      const apart=(a,b)=>a.look.reduce((sum,value,at)=>sum+Math.abs(value-b.look[at]),0)/a.look.length;
      const gaps=[[0,1],[0,2],[1,2]].map(([a,b])=>Math.round(apart(pictures[a],pictures[b])*10)/10);
      assert.ok(gaps.every(gap=>gap>=6),`모양을 바꿔도 그림이 비슷하다 ${gaps}`);
      const actions=await page.$$eval('#modal-essay-postcard .sheet-sticky-actions button',buttons=>buttons.map(button=>[button.textContent.trim(),button.getBoundingClientRect().height>=44]));
      assert.deepEqual(actions,[['이미지 저장',true],['엽서 공유',true]]);
      await closeAll();
      return {styles,gaps};
    });

    await check('방문 지도의 이름표는 읽을 크기이고 서로 겹치지 않으며 정령이 가리지 않는다',async()=>{
      const seen=[];
      for(const width of [320,390,768,1280]){
        await page.setViewportSize({width,height:844});
        for(const options of [{tab:'domestic',sidoId:''},{tab:'domestic',sidoId:'kr-32'},{tab:'domestic',sidoId:'kr-41'},{tab:'overseas'}]){
          await closeAll();await page.evaluate(options=>SulsulTravel.VisitMapUI.open(options),options);await page.waitForFunction(()=>document.querySelector('#modal-visit-map .vm-svg-map path[d]'));await page.waitForTimeout(120);
          seen.push(await page.evaluate(({width,options})=>{
            const modal=document.getElementById('modal-visit-map'),spirit=[...modal.querySelectorAll('.vm-spirit')].find(node=>node.getClientRects().length),bear=spirit?.getBoundingClientRect();
            const labels=[...modal.querySelectorAll('.vm-map-label:not(.vm-label-off)')].filter(node=>node.getClientRects().length).map(node=>({text:node.textContent,box:node.getBoundingClientRect()}));
            return {where:`${width} ${options.tab} ${options.sidoId||''}`.trim(),labels:labels.length,crossed:labels.flatMap(({text,box},at)=>labels.slice(at+1).filter(({box:other})=>box.left<other.right-1&&box.right>other.left+1&&box.top<other.bottom-1&&box.bottom>other.top+1).map(other=>`${text}×${other.text}`)),level:modal.querySelector('.vm-svg-map').dataset.mapLevel,small:labels.filter(label=>label.box.height<11).map(label=>label.text),covered:bear?labels.filter(({box})=>box.left<bear.right-2&&box.right>bear.left+2&&box.top<bear.bottom-2&&box.bottom>bear.top+2).map(label=>label.text):[],over:modal.querySelector('.sheet-scroll-body').scrollWidth-modal.querySelector('.sheet-scroll-body').clientWidth};
          },{width,options}));
        }
      }
      await page.setViewportSize({width:390,height:844});await closeAll();
      assert.deepEqual(seen.filter(item=>item.small.length||item.covered.length||item.crossed.length||item.over>0),[]);
      const national=seen.filter(item=>item.level==='national').map(item=>item.labels);
      assert.ok(national.length===4&&national[0]>=8&&national.slice(1).every(count=>count>=12),JSON.stringify(national));
      return national;
    });

    await check('예시 미리보기를 켜도 방문 수는 그대로다',async()=>{
      await page.evaluate(()=>SulsulTravel.VisitMapUI.open({tab:'domestic'}));const count=()=>page.evaluate(()=>document.getElementById('vm-summary-counts').textContent.replace(/\s+/g,' ').trim());
      const before=await count();await page.evaluate(()=>{SulsulTravel.VisitMapUI.ui.showSamplePreview=true;SulsulTravel.VisitMapUI.renderVisitMapModal();});
      const after=await count();await page.evaluate(()=>{SulsulTravel.VisitMapUI.ui.showSamplePreview=false;SulsulTravel.VisitMapUI.renderVisitMapModal();});await closeAll();
      assert.equal(after,before);assert.match(before,/국내 \d+\/250 · 해외 \d+곳 · 찜 \d+곳/);
      return before;
    });

    await check('수입만 있는 여행의 지출 통계는 현금 100%라고 하지 않는다',async()=>{
      await page.evaluate(()=>{openTripWorkspace('arc');switchTab('expenses');SulsulTravel.ExpenseAnalytics.open?SulsulTravel.ExpenseAnalytics.open():openModal('modal-expense-analytics');});
      const text=await page.evaluate(()=>[...document.querySelectorAll('.sheet-container:not(.sheet-closed)')].map(modal=>modal.innerText).join('\n'));
      assert.match(text,/수입 1건/);assert.doesNotMatch(text,/100(\.0)?%/);
      await closeAll();
      return 'ok';
    });

    await check('예약 확인서의 붙여 넣은 글과 저장하지 않은 API 키는 ✕를 눌러도 먼저 묻는다',async()=>{
      await page.evaluate(()=>SulsulTravel.VoucherImportUI.open());await page.fill('#voucher-input-text','신주쿠 가상 호텔 체크인 2031-05-01 15:00');
      await asksBeforeClosing('modal-voucher-import',async()=>assert.match(await page.inputValue('#voucher-input-text'),/가상 호텔/));
      await page.evaluate(()=>{openModal('modal-settings');SulsulTravel.SettingsUI.switchTab('ai');});const key='#modal-cfg-gemini-key';
      await page.fill(key,'가상-열쇠-1234567890');
      await asksBeforeClosing('modal-settings',async()=>assert.equal(await page.inputValue(key),'가상-열쇠-1234567890'));
      return 'ok';
    });

    await check('저장한 보고서 파일을 따로 열어도 선 아이콘이 글자 크기다',async()=>{
      const folder=fs.mkdtempSync(path.join(os.tmpdir(),'sulsul-report-')),file=path.join(folder,'report.html');
      try{
        await page.evaluate(()=>SulsulTravel.ReportUI.openTripReport('arc'));
        const [download]=await Promise.all([page.waitForEvent('download'),page.click('[data-on-click="report.downloadHtml"]')]);
        await download.saveAs(file);await closeAll();
        const alone=await context.newPage();await alone.goto(pathToFileURL(file).href);
        const seen=await alone.evaluate(()=>({icons:[...document.querySelectorAll('svg')].map(svg=>Math.round(Math.max(svg.getBoundingClientRect().width,svg.getBoundingClientRect().height))),text:document.body.innerText.length,over:document.documentElement.scrollWidth-innerWidth,scripts:document.scripts.length}));
        await alone.close();
        assert.ok(seen.icons.length>0&&seen.icons.every(size=>size>0&&size<=64),JSON.stringify(seen));assert.ok(seen.text>40&&seen.over<=0&&seen.scripts===0,JSON.stringify(seen));
        return {icons:seen.icons.length,largest:Math.max(...seen.icons)};
      }finally{fs.rmSync(folder,{recursive:true,force:true});}
    });

    await check('페이지 오류가 없다',async()=>{assert.deepEqual(errors,[]);return 'ok';});
  }finally{await browser.close();server.close();}
  const passed=results.every(result=>result.passed);
  console.log(JSON.stringify({passed,checks:results.length,results},null,2));
  process.exitCode=passed?0:1;
})().catch(error=>{console.error(error);process.exitCode=1;server.close();});
