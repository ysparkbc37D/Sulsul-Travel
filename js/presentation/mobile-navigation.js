/* 뒤로가기와 앱 종료 확인 (v2.4.6, 계획 4단계 37차: SulsulTravel.MobileNavigation).
 * 뒤로가기는 사진·편집창·상세·내 여행 순서로 복귀하며 마지막 화면에서 종료를 확인한다.
 * 종료 확인 창의 버튼은 data-on-click="appExit.*" 동작으로 잇는다. 그래서 ui-actions.js 뒤에 불러온다.
 * 경계 검사(lint UI02)는 동작 등록을 읽으려고 이 파일을 문서 없는 Node vm에서 불러온다. 그래서 문서·창 이벤트는 문서가 있을 때만 단다.
 * 종료를 눌렀는데 앱이 닫히지 않고 남으면, 안내 창을 어떤 방법으로 닫든(계속 사용·바깥·Esc) 앱이 가려졌다 다시 보이든
 * 뒤로가기 가드와 미저장 기록 경고를 다시 켠다. v2.4.5는 '계속 사용'으로 닫을 때만 다시 켜서, Esc로 닫거나 백그라운드에서
 * 돌아오면 가드가 꺼진 채 남고 새로고침·탭 닫기 때 미저장 회고를 경고 없이 잃었다.
 * 열어 둔 탭의 주소 칸에 받은 링크(#share=·#invite=)를 붙여 넣으면 브라우저는 앱을 새로 열지 않고 뒤로가기와 같은 popstate를 보낸다.
 * v3.0.2까지는 이것을 뒤로가기로 알고 종료 창을 띄웠다. 이제 링크로 알아보고 앱을 열 때와 같은 길로 연다(v3.0.3, 실록 208호).
 * 셸의 State·openModal·closeModal·showToast 등은 부를 때 찾고, 다른 모듈은 부를 때마다 root.SulsulTravel에서 찾는다(실록 146호). */
(function(root){
  'use strict';
  const T=root.SulsulTravel=root.SulsulTravel||{};
  let active=false,handling=false,departing=false,activated=false,refreshing=false,approvedExit=false,resumeOnShow=false,token='',exitTimer;
  const modalOrder=[];
  const marker='stAppNavigation';
  const EXIT_MODAL='modal-app-exit';
  const isOpen=id=>{const element=document.getElementById(id);return !!element&&!element.classList.contains('sheet-closed');};
  function state(kind){
    const next={...(root.history.state||{})};
    for(const key of ['stActivitySheet','stMomentSheet','stCollaborationReview','stRoute','blockId'])delete next[key];
    return {...next,[marker]:{kind,token,activated}};
  }
  // 첫 터치에 가드를 다시 쌓느라 기본 기록으로 돌아올 때, 브라우저가 기본 기록의 옛 스크롤 위치(맨 위)를 되살려
  // 내려 둔 화면이 튀었다(v2.6.8에서 고침). 기본 기록만 'manual'로 두고, 새로고침 때 위치가 남도록 가드는 'auto'로 둔다.
  function arm(){
    root.history.scrollRestoration='manual';
    root.history.pushState(state('guard'),'');
    root.history.scrollRestoration='auto';
  }
  // 앱 안의 기록은 기본 기록과 그 위의 가드 둘이다. 공유·초대 주소를 지울 때 현재 기록만 바꾸면
  // 기본 기록에 남은 옛 주소가 뒤로가기나 첫 터치의 가드 교체 뒤 다시 나타난다. 그래서 앱이 정한
  // 주소를 기억해 두고, 기본 기록으로 돌아올 때마다 가드를 다시 쌓기 전에 그 주소로 맞춘다.
  let appUrl=null;
  const here=()=>root.location.pathname+root.location.search+root.location.hash;
  function replaceUrl(url){
    root.history.replaceState(root.history.state,'',url);
    appUrl=here();
    return true;
  }
  function syncUrl(){
    if(appUrl!==null&&here()!==appUrl)root.history.replaceState(root.history.state,'',appUrl);
  }
  // 앱의 표시가 없는 기록에 받은 링크가 있으면 사용자가 주소를 바꾼 것이다. 표시가 있으면 앱이 쌓은 기록으로 돌아온 것이다.
  let arriving='';
  const linkIn=event=>!event.state?.[marker]&&/^#(?:share|invite)=./.test(root.location.hash)?root.location.hash:'';
  // 새로 생긴 기록에서 가드로 돌아온 뒤 부른다. 그래야 뒤로가기를 한 번 더 누르지 않는다.
  async function receive(hash){
    replaceUrl(root.location.pathname+root.location.search+hash);
    // 열린 창은 ✕로 닫을 때와 같은 절차로 닫는다. 적던 내용을 버리지 않겠다고 하면 링크는 주소에 남기고 멈춘다.
    for(let id=topModal();id;id=topModal()){
      if(T.ModalRules.get(id).closeViewer?.())continue;
      root.closeModal(id,false,{fromNavigation:true});
      if(isOpen(id)){root.showToast('적던 창을 먼저 저장하거나 닫아 주세요. 그다음 새로 고치면 받은 링크를 엽니다.',6000);return false;}
    }
    return T.ReceivedLink.openAddress();
  }
  function start(){
    if(active)return true;
    clearTimeout(exitTimer);departing=false;approvedExit=false;resumeOnShow=false;
    const existing=root.history.state?.[marker];
    token=existing?.token||root.crypto?.randomUUID?.()||String(Date.now());
    activated=Boolean(existing?.activated);
    if(existing?.kind!=='guard'){
      root.history.replaceState(state('base'),'');
      arm();
    }
    active=true;
    return true;
  }
  function opened(id){
    const index=modalOrder.indexOf(id);if(index>=0)modalOrder.splice(index,1);
    modalOrder.push(id);
  }
  function closed(id){
    const index=modalOrder.indexOf(id);if(index>=0)modalOrder.splice(index,1);
    // 종료하지 못했다는 안내를 '계속 사용' 말고 다른 길(Esc·셸의 closeModal)로 닫아도 앱에 남은 것이다. 가드와 미저장 경고를 다시 켠다.
    if(id===EXIT_MODAL&&!active&&!departing)start();
  }
  function topModal(){
    const tracked=[...modalOrder].reverse().find(isOpen);
    return tracked||[...document.querySelectorAll('.sheet-container:not(.sheet-closed)')].pop()?.id;
  }
  function pendingTravelRecords(){
    if(typeof State==='undefined')return false;
    if(Object.values(State.journalPhotoDrafts||{}).some(draft=>draft?.photos?.length))return true;
    const adapter=root.SulsulTravel?.TripAdapter,saved=new Map();
    if(!adapter)return Object.keys(State.journalTextDrafts||{}).length>0;
    for(const trip of State.trips||[])for(let index=0;index<(trip.days||[]).length;index++)saved.set(adapter.journalDraftKey(trip,index),adapter.getJournalEntry(trip,index)?.text||'');
    for(const [key,text] of Object.entries(State.journalTextDrafts||{}))if(text!=null&&text!==(saved.get(key)||''))return true;
    const input=document.getElementById('journal-text-input');
    if(input?.dataset.tripId){
      const trip=(State.trips||[]).find(item=>item.id===input.dataset.tripId),index=trip?.days?.findIndex(day=>day.id===input.dataset.dayId);
      if(trip&&index>=0&&input.value!==(adapter.getJournalEntry(trip,index)?.text||''))return true;
    }
    return false;
  }
  function ensureExitModal(){
    let modal=document.getElementById(EXIT_MODAL);if(modal)return modal;
    modal=document.createElement('div');modal.id=EXIT_MODAL;modal.className='sheet-container sheet-closed';
    modal.innerHTML=`<div class="sheet-scrim" data-on-click="appExit.cancel"></div>
      <section class="sheet-box sheet-scroll-layout sheet-fit" role="dialog" aria-modal="true" aria-labelledby="app-exit-title">
        <div class="sheet-sticky-header sheet-head"><div><h3 id="app-exit-title">앱을 종료할까요?</h3></div><button type="button" class="sheet-x" data-on-click="appExit.cancel" aria-label="종료 창 닫기">${T.TravelSpirit.iconHtml('close')}</button></div>
        <div class="sheet-scroll-body"><p id="app-exit-description" class="ui-text">저장된 여행 기록은 이 기기에 남습니다.</p></div>
        <div class="sheet-sticky-actions sheet-row"><button type="button" class="companion-button" id="app-exit-cancel" data-on-click="appExit.cancel">계속 사용</button><button type="button" class="companion-button companion-primary" id="app-exit-confirm" data-on-click="appExit.confirm">앱 종료</button></div>
      </section>`;
    document.body.append(modal);return modal;
  }
  function requestExit(){
    ensureExitModal();
    approvedExit=false;
    document.getElementById('app-exit-title').textContent='앱을 종료할까요?';
    document.getElementById('app-exit-description').textContent=pendingTravelRecords()?'아직 저장하지 않은 하루 기록·사진이 있습니다. 돌아가서 저장하거나 파일로 보관해 주세요. 종료하면 미저장 내용이 사라집니다.':'저장된 여행 기록은 이 기기에 남습니다.';
    document.getElementById('app-exit-confirm').hidden=false;
    document.getElementById('app-exit-confirm').style.display='';
    root.openModal(EXIT_MODAL);
    document.getElementById('app-exit-cancel').focus({preventScroll:true});
  }
  function cancelExit(){
    clearTimeout(exitTimer);
    approvedExit=false;
    if(!active)start();
    root.closeModal(EXIT_MODAL,true);
    refreshGuardFromInteraction();
    return true;
  }
  function unavailableExit(){
    // 앱이 가려진 채(백그라운드로 내려감)라면 안내를 띄우지 않는다. 다시 보일 때 가드와 미저장 경고를 다시 켠다.
    // v2.4.5는 여기서 그냥 돌아가, 다시 연 앱이 가드 없이 남고 미저장 기록 경고도 꺼져 있었다.
    if(document.visibilityState==='hidden'){resumeOnShow=true;return;}
    ensureExitModal();
    document.getElementById('app-exit-title').textContent='종료를 확인했습니다';
    document.getElementById('app-exit-description').textContent='이 브라우저는 앱에서 창을 직접 닫는 기능을 지원하지 않습니다. 휴대폰 뒤로가기 또는 브라우저의 탭 닫기로 종료해 주세요. 계속 사용하려면 아래 버튼을 누르세요.';
    document.getElementById('app-exit-confirm').hidden=true;
    document.getElementById('app-exit-confirm').style.display='none';
    root.openModal(EXIT_MODAL);
  }
  function confirmExit(){
    if(!active||departing)return false;
    root.closeModal(EXIT_MODAL,true);
    departing=true;approvedExit=true;
    // 가드에서 원래 문서로 한 단계 돌아간 뒤, 이전 문서나 시스템 종료를 허용한다.
    root.history.back();
    return true;
  }
  // 맨 위 창의 큰 사진 → 창 → 큰 계획 상세 → 홈 → 종료 확인 순서로 하나씩 닫는다. 창은 ✕·Esc와 같은 절차(ModalRules)로 닫으므로 여기에는 창 이름을 적지 않는다(v2.8.1).
  function goBack(){
    const modal=topModal();
    if(modal){
      if(T.ModalRules.get(modal).closeViewer?.())return 'photo';
      return root.closeModal(modal,false,{fromNavigation:true})===false?'busy':'modal';
    }
    const detail=document.getElementById('plan-block-detail-page');
    if(detail&&!detail.classList.contains('hidden')){root.SulsulTravel.PlanBlocks.hideDetail();return 'detail';}
    if(typeof State!=='undefined'&&State.currentView==='workspace'){root.switchView('hub');return 'hub';}
    requestExit();return 'exit';
  }
  function refreshGuardFromInteraction(){
    if(!active||activated||refreshing||departing||handling||!root.navigator.userActivation?.isActive||root.history.state?.[marker]?.kind!=='guard')return;
    // 첫 터치 뒤 활성화된 상태로 같은 가드만 교체한다. 사용자 조작 전 히스토리를
    // 건너뛰는 모바일 브라우저 정책에 대비하며, 화면 복귀나 이력 증가는 일으키지 않는다.
    activated=true;refreshing=true;root.history.back();
  }
  function activateGuard(event){if(event.isTrusted&&!isOpen(EXIT_MODAL))refreshGuardFromInteraction();}
  function onPopState(event){
    if(!active)return;
    event.stopImmediatePropagation();
    const link=departing?'':linkIn(event);
    if(link){arriving=link;root.history.back();return;}
    if(!departing)syncUrl();
    if(arriving&&event.state?.[marker]?.kind==='guard'){
      const hash=arriving;arriving='';
      receive(hash).catch(error=>{console.warn('[받은 링크]',error);root.showToast('받은 링크를 열지 못했습니다. ‘받은 링크로 열기’에 붙여 넣어 주세요.',6000);});
      return;
    }
    if(refreshing){refreshing=false;arm();return;}
    if(departing){
      active=false;departing=false;
      // 일반 브라우저 탭은 보안상 close()가 거절될 수 있다. 이 경우 가드를 다시 넣지 않는다.
      root.close();
      root.history.back();
      exitTimer=setTimeout(unavailableExit,600);
      return;
    }
    if(event.state?.[marker]?.kind==='guard')return;
    arm();
    if(handling)return;
    handling=true;
    Promise.resolve(goBack()).catch(error=>{console.warn('[뒤로가기]',error);root.showToast('이 화면에서 닫기 버튼을 눌러 주세요. 입력은 그대로 유지됩니다.');}).finally(()=>{handling=false;});
  }
  function onBeforeUnload(event){
    if(approvedExit)return;
    const expenseForm=root.SulsulTravel?.ExpenseEditor?.state,expensePending=!!expenseForm&&(expenseForm.saving||isOpen('modal-expense')&&root.isModalFormDirty?.('modal-expense'));
    if(expensePending||pendingTravelRecords()){event.preventDefault();event.returnValue='';}
  }
  // 종료하지 못한 채 가려졌던 앱이 다시 보이면 가드와 미저장 경고를 다시 켠다.
  function onVisibilityChange(){
    if(document.visibilityState!=='visible'||!resumeOnShow)return;
    resumeOnShow=false;
    if(!active&&!departing)start();
  }
  if(root.document){
    root.addEventListener('pointerdown',activateGuard,true);
    root.addEventListener('keydown',activateGuard,true);
    root.addEventListener('popstate',onPopState,true);
    root.addEventListener('beforeunload',onBeforeUnload);
    root.addEventListener('pagehide',()=>clearTimeout(exitTimer));
    root.addEventListener('pageshow',event=>{if(event.persisted&&!active)start();});
    root.document.addEventListener('visibilitychange',onVisibilityChange);
  }
  T.UiActions.define('appExit',{
    cancel:()=>cancelExit(),
    confirm:()=>confirmExit()
  });
  T.MobileNavigation=Object.freeze({get active(){return active;},start,opened,closed,goBack,requestExit,cancelExit,confirmExit,pendingTravelRecords,replaceUrl,topModal});
})(typeof window!=='undefined'?window:globalThis);
