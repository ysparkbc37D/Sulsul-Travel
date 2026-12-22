/* 창별 닫기 규칙 회귀(v2.7.2). 합성 자료만 쓴다.
 * 창마다 ① 저장·적용 중에는 닫히지 않고 까닭을 알리는지 ② 작성 중이면 확인하고, 취소하면 남는지 ③ 열고 닫을 때 딸린 일을 하는지 본다.
 * 규칙을 한 함수에서 각 화면 파일로 옮길 때, 옮기기 전(v2.7.1)에서도 같은 결과가 나오는지 SULSUL_TEST_ROOT로 확인했다. */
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
const ASK='작성 중인 내용이 있습니다. 저장하지 않고 창을 닫으시겠습니까?';

(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin=`http://127.0.0.1:${server.address().port}`,browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH});
  const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block',timezoneId:'Asia/Seoul'}),page=await context.newPage(),errors=[];
  const dialogs=[];let accept=false;
  page.setDefaultTimeout(8000);page.on('pageerror',error=>errors.push(error.message));
  page.on('dialog',dialog=>{dialogs.push(dialog.message());return accept?dialog.accept():dialog.dismiss();});
  await context.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
  try{
    await page.goto(origin+'/',{waitUntil:'networkidle'});await page.waitForFunction(()=>window.SulsulShell?.started);
    await page.evaluate(async()=>{
      const trip={id:'rules',title:'규칙 여행',startDate:'2030-05-01',durationDays:2,timeZone:'Asia/Seoul',countries:['일본'],cities:['가상시'],revision:0,currency:'JPY',activeCurrencies:['KRW','JPY'],budget:1000000,journals:{},activityRecords:{},momentEntries:[],checklist:[],exchanges:[],expenses:[],
        days:[1,2].map(d=>({id:'rules-d'+d,dayNum:d,date:'2030-05-0'+d,city:'가상시',title:'하루 '+d,spots:[{id:'rules-s'+d,title:'가상 일정 '+d,time:'09:00'}]}))};
      State.trips=await TripRepository.saveAll([trip]);openTripWorkspace('rules');
    });
    const isOpen=id=>page.evaluate(id=>{const modal=document.getElementById(id);return !!modal&&!modal.classList.contains('sheet-closed');},id);
    // 연달아 누름을 막는 350ms를 넘긴 뒤 닫는다.
    const close=async(id,force=false)=>{await page.waitForTimeout(380);dialogs.length=0;await page.evaluate(([id,force])=>closeModal(id,force),[id,force]);return isOpen(id);};
    const hide=id=>page.evaluate(id=>closeModal(id,true),id);
    // 저장 중 상태는 값을 세우거나 실제 저장을 시작한 바로 그 순간에 닫아 본다. 알림 글자를 비워 두고 새로 뜬 것만 읽는다.
    // 연타 막기(350ms) 때문에 우연히 남는 것과 구별하려고 먼저 기다린다.
    const closeWhile=(id,start,arg)=>page.evaluate(async([id,start,arg])=>{
      await new Promise(resolve=>setTimeout(resolve,380));
      const toast=document.getElementById('sulsul-global-toast-text')||(showToast('준비'),document.getElementById('sulsul-global-toast-text'));toast.textContent='';
      const run=new Function('arg','return ('+start+')(arg)');const pending=run(arg);closeModal(id);
      const modal=document.getElementById(id),seen={open:!modal.classList.contains('sheet-closed'),toast:toast.textContent};
      await Promise.race([Promise.resolve(pending).catch(()=>{}),new Promise(resolve=>setTimeout(resolve,1500))]);return seen;
    },[id,start.toString(),arg]);

    await check('저장 중에는 닫히지 않고 까닭을 알린다',async()=>{
      const seen={};
      await page.evaluate(()=>SulsulTravel.ScheduleTuning.openAddSpotModal());
      seen.spot=await closeWhile('modal-spot',()=>{document.getElementById('spot-form-submit-btn').disabled=true;});
      await page.evaluate(()=>{document.getElementById('spot-form-submit-btn').disabled=false;});await hide('modal-spot');
      await page.evaluate(()=>SulsulTravel.ExpenseEditor.openAdd());
      seen.expense=await closeWhile('modal-expense',()=>{SulsulTravel.ExpenseEditor.state.saving=true;});
      await page.evaluate(()=>{SulsulTravel.ExpenseEditor.state.saving=false;});await hide('modal-expense');
      await page.evaluate(()=>SulsulTravel.QuickCapsule.open());
      seen.capsule=await closeWhile('modal-quick-capsule',()=>{State.capsuleEditor.busy=true;});
      await page.evaluate(()=>{State.capsuleEditor.busy=false;});await hide('modal-quick-capsule');
      await page.evaluate(()=>{State.activityRecordEditor={saving:true,draft:{},savedDraft:'{}'};openModal('modal-activity-record');});
      seen.activity=await closeWhile('modal-activity-record',()=>{});await hide('modal-activity-record');
      await page.evaluate(()=>openMomentJournal(0));
      seen.moment=await closeWhile('modal-moment-record',()=>{State.momentRecordEditor.saving=true;});
      await page.evaluate(()=>{State.momentRecordEditor.saving=false;});await hide('modal-moment-record');
      await page.evaluate(()=>SulsulTravel.TripActions.confirmDelete('제목','대상','설명',()=>new Promise(resolve=>setTimeout(()=>resolve(true),50))));
      seen.confirmDelete=await closeWhile('modal-confirm-delete',()=>document.getElementById('confirm-delete-btn').onclick());
      await page.evaluate(()=>SulsulTravel.VisitMapUI.openQuickVisit({regionId:'kr-32-01'}));
      seen.visit=await closeWhile('modal-quick-visit',()=>{document.querySelector('#modal-quick-visit [data-on-click="visitMap.saveQuickVisit"]').click();return new Promise(resolve=>setTimeout(resolve,600));});
      await page.evaluate(()=>SulsulTravel.EssayUI.openEditor({draft:{title:'규칙 에세이',body:'본문'}}));
      seen.essay=await closeWhile('modal-essay-editor',()=>{document.querySelector('#modal-essay-editor [data-on-click="essay.save"]').click();return new Promise(resolve=>setTimeout(resolve,600));});
      await page.evaluate(()=>{const trip=getActiveTrip();State.pendingReplan={id:'p',tripId:trip.id,baseRevision:trip.revision-1,proposedDays:JSON.parse(JSON.stringify(trip.days))};openModal('modal-replan-review');});
      seen.replan=await closeWhile('modal-replan-review',()=>{document.getElementById('btn-apply-replan').click();return new Promise(resolve=>setTimeout(resolve,900));});await hide('modal-replan-review');
      await page.evaluate(()=>{SulsulTravel.VoucherImportUI.open();document.getElementById('voucher-input-text').value='KE703 ICN -> NRT 2030-05-01 09:00 ~ 11:20 예약번호: ABC123';});
      await page.locator('#btn-voucher-parse').click();
      seen.voucher=await closeWhile('modal-voucher-import',()=>SulsulTravel.VoucherImportUI.apply());
      const kept=toast=>({open:true,toast});
      assert.deepEqual(seen,{spot:kept('일정 저장을 마친 뒤 닫아 주세요.'),expense:kept('지출 저장을 마친 뒤 닫아 주세요.'),capsule:kept('캡슐 저장을 마친 뒤 닫아 주세요.'),activity:kept('일정 기록 저장을 마친 뒤 닫아 주세요.'),moment:kept('순간 기록 저장을 마친 뒤 닫아 주세요.'),
        confirmDelete:kept('삭제 처리를 마친 뒤 닫아 주세요.'),visit:kept('방문 기록 저장을 마친 뒤 닫아 주세요.'),essay:kept('에세이 저장을 마친 뒤 닫아 주세요.'),replan:kept('일정 조정 적용을 마친 뒤 닫아 주세요.'),voucher:kept('')});
      for(const id of ['modal-confirm-delete','modal-quick-visit','modal-essay-editor','modal-voucher-import'])assert.equal(await isOpen(id),false,id+'은 저장이 끝나면 닫힌다');
    });

    await check('작성 중이면 확인하고, 취소하면 남고, 비어 있으면 바로 닫힌다',async()=>{
      const forms=[
        ['modal-spot',()=>SulsulTravel.ScheduleTuning.openAddSpotModal(),'spot-form-title'],
        ['modal-create-trip',()=>SulsulTravel.CreateTrip.open(),'trip-form-title'],
        ['modal-expense',()=>SulsulTravel.ExpenseEditor.openAdd(),'exp-form-title'],
        ['modal-exchange',()=>SulsulTravel.ExchangeUI.open(),'exch-form-from-amount','1000'],
        ['modal-schedule-change',()=>SulsulTravel.ScheduleChangeUI.open(0,0),'schedule-change-reason'],
        ['modal-quick-visit',()=>SulsulTravel.VisitMapUI.openQuickVisit({regionId:'kr-32-01'}),'qv-one-line'],
        ['modal-essay-editor',()=>SulsulTravel.EssayUI.openEditor({}),'essay-oneline-input'],
        ['modal-plan-block-edit',()=>{const modal=document.getElementById('modal-plan-block-edit');modal.dataset.snapshot=SulsulTravel.PlanBlocks.editFormSnapshot();openModal('modal-plan-block-edit');},'plan-block-edit-notes']
      ];
      for(const [id,open,field,value='적던 글'] of forms){
        await page.evaluate(open);assert.equal(await isOpen(id),true,id+' 열기');
        assert.equal(await page.evaluate(id=>isModalFormDirty(id),id),false,id+' 처음에는 작성 중이 아니다');
        assert.equal(await close(id),false,id+' 비어 있으면 닫힌다');assert.deepEqual(dialogs,[],id);
        await page.evaluate(open);await page.evaluate(([field,value])=>{const element=document.getElementById(field);element.value=value;element.dispatchEvent(new Event('input',{bubbles:true}));},[field,value]);
        assert.equal(await page.evaluate(id=>isModalFormDirty(id),id),true,id+' 작성 중');
        accept=false;assert.equal(await close(id),true,id+' 취소하면 남는다');assert.deepEqual(dialogs,[ASK],id);
        accept=true;assert.equal(await close(id),false,id+' 확인하면 닫힌다');accept=false;assert.deepEqual(dialogs,[ASK],id);
      }
      // 순간 기록은 자기 문구로 묻는다. 일정 기록은 불러오는 중에도 작성 중으로 본다.
      await page.evaluate(()=>openMomentJournal(0));await page.locator('#moment-record-text').fill('적던 글');
      assert.equal(await close('modal-moment-record'),true);assert.deepEqual(dialogs,['작성 중인 순간 기록이 있습니다. 저장하지 않고 닫을까요?']);assert.equal(await close('modal-moment-record',true),false);assert.deepEqual(dialogs,[]);
      await page.evaluate(()=>{State.activityRecordEditor={draft:{text:'가'},savedDraft:'{}'};openModal('modal-activity-record');});
      assert.equal(await close('modal-activity-record'),true);assert.deepEqual(dialogs,[ASK]);await hide('modal-activity-record');
    });

    await check('연 직후의 두 번째 누름은 무시하고, 규칙이 없는 창은 바로 닫힌다',async()=>{
      await page.evaluate(()=>{openModal('modal-privacy');closeModal('modal-privacy');});assert.equal(await isOpen('modal-privacy'),true);
      assert.equal(await close('modal-privacy'),false);assert.deepEqual(dialogs,[]);assert.equal(await page.evaluate(()=>document.body.style.overflow),'');
    });

    await check('열 때 딸린 일을 한다',async()=>{
      const seen=await page.evaluate(()=>{
        const text=id=>document.getElementById(id).textContent;
        document.getElementById('demo-settings-status').textContent='옛 글';openModal('modal-settings');const settings=text('demo-settings-status')!=='옛 글';closeModal('modal-settings',true);
        document.getElementById('ai-chat-status-pill').textContent='옛 글';document.getElementById('ai-chat-welcome-msg').textContent='옛 글';openModal('modal-ai-chat');
        const chat=[text('ai-chat-status-pill'),text('ai-chat-welcome-msg')].every(value=>value!=='옛 글');closeModal('modal-ai-chat',true);
        document.getElementById('modal-route-map-title').textContent='옛 글';openModal('modal-route-map');const route=text('modal-route-map-title')!=='옛 글';closeModal('modal-route-map',true);
        return {settings,chat,route};
      });
      assert.deepEqual(seen,{settings:true,chat:true,route:true});
    });

    await check('닫을 때 딸린 일을 한다',async()=>{
      const seen=await page.evaluate(async()=>{
        const out={},wait=ms=>new Promise(resolve=>setTimeout(resolve,ms)),open=id=>!document.getElementById(id).classList.contains('sheet-closed');
        SulsulTravel.ExpenseEditor.openAdd();out.expenseHad=SulsulTravel.ExpenseEditor.state.sessionId!=null;closeModal('modal-expense',true);out.expense=SulsulTravel.ExpenseEditor.state.sessionId;
        SulsulTravel.QuickCapsule.open();const editor=State.capsuleEditor;let aborted=0;editor.recognition={abort(){aborted++;},stop(){}};closeModal('modal-quick-capsule',true);out.capsule=[aborted,editor.voiceDiscarded];
        State.activityRecordEditor={draft:{},savedDraft:'{}'};openModal('modal-activity-record');document.getElementById('activity-record-viewer').hidden=false;closeModal('modal-activity-record',true);out.activity=[State.activityRecordEditor,document.getElementById('activity-record-viewer').hidden];
        State.pendingReplan={id:'p'};openModal('modal-replan-review');closeModal('modal-replan-review',true);out.replan=State.pendingReplan;
        let resolved=null;SulsulTravel.CollaborationReview.mount?.();if(!document.getElementById('modal-collaboration-review')){const modal=document.createElement('div');modal.id='modal-collaboration-review';modal.className='sheet-container sheet-closed';document.body.append(modal);}
        State.collaborationReview={resolve:value=>{resolved=value;}};openModal('modal-collaboration-review');closeModal('modal-collaboration-review',true);out.review=[resolved,State.collaborationReview];
        openModal('modal-analytics');SulsulTravel.RouteMap.openGlobal('일본','modal-analytics');closeModal('modal-analytics',true);closeModal('modal-route-map',true);await wait(150);out.route=open('modal-analytics');closeModal('modal-analytics',true);
        return out;
      });
      assert.deepEqual(seen,{expenseHad:true,expense:null,capsule:[1,true],activity:[null,true],replan:null,review:[{applied:false},null],route:true});
    });

    await check('자기 닫기 절차가 있는 창은 그 절차로 닫힌다',async()=>{
      await page.evaluate(()=>SulsulTravel.PhotoOptimizationUI.open());const optimization=await page.evaluate(()=>{const {state}=SulsulTravel.PhotoOptimizationUI;state.phase='saving';closeModal('modal-photo-optimization');const kept=!document.getElementById('modal-photo-optimization').classList.contains('sheet-closed');state.phase='ready';closeModal('modal-photo-optimization');return [kept,state.phase];});
      assert.deepEqual(optimization,[true,'idle']);assert.equal(await isOpen('modal-photo-optimization'),false);
      const backup=await page.evaluate(()=>{const ui=SulsulTravel.TravelBackupUI;ui.ensureModal();openModal('modal-travel-backup');ui.state.busy=true;closeModal('modal-travel-backup');const kept=!document.getElementById('modal-travel-backup').classList.contains('sheet-closed');ui.state.busy=false;ui.state.pending={};closeModal('modal-travel-backup');return [kept,ui.state.pending];});
      assert.deepEqual(backup,[true,null]);assert.equal(await isOpen('modal-travel-backup'),false);
    });

    await check('페이지 오류가 없다',async()=>assert.deepEqual(errors,[]));
  }finally{await browser.close();server.close();}
  const passed=results.every(result=>result.passed);console.log(JSON.stringify({passed,results},null,2));if(!passed)process.exitCode=1;
})().catch(error=>{console.error(error);process.exitCode=1;});
