/* 공동 계획 비교·승인 (v2.4.5, 계획 4단계 36차: SulsulTravel.CollaborationReview).
 * 공동 계획은 비교와 사용자 승인, 로컬 저장 성공을 거친 뒤에만 연결한다.
 * 비교 창의 버튼은 data-on-click="collabReview.*" 동작으로 잇는다. 그래서 ui-actions.js 뒤에 불러온다.
 * 다른 곳이 부르는 이름은 전역으로 그대로 내보낸다: guardSharedTravelWrite(셸의 저장 경계), mountTravelCollaboration(공유 창),
 * requireSharedPlanEdit(일정을 바꾸는 모든 화면), cancelRemoteTravelReview(이 파일의 ModalRules 등록).
 * 검토 중인 비교는 셸의 State.collaborationReview에 둔다(셸의 closeModal·뒤로 가기가 이 값을 본다).
 * 셸의 State·getActiveTrip·showToast·TripRepository·openModal·closeModal·openTripWorkspace·renderActiveTripWorkspace는 부를 때 찾고,
 * 다른 모듈은 부를 때마다 root.SulsulTravel에서 찾는다(실록 146호). */
(function (root) {
  'use strict';
  const T = root.SulsulTravel = root.SulsulTravel || {};
  const ns = () => root.SulsulTravel;
  const $ = id => document.getElementById(id);
  const MODAL = 'modal-collaboration-review';

  function guardSharedTravelWrite({next,storedRaw,approvedRemoteTripId,approvedRecoveryRaw=null}) {
    if(storedRaw==null)return;
    let previous;
    try {
      previous=JSON.parse(storedRaw);
      if(!Array.isArray(previous))throw new Error('TRIPS_NOT_ARRAY');
      if(previous.some(trip=>!trip||typeof trip!=='object'||Array.isArray(trip)||typeof trip.id!=='string'||!trip.id))throw new Error('INVALID_TRIP');
      ns().TripAdapter?.normalizeTrips(previous);
    } catch (_) {
      // 복원 화면이 보존·확인한 손상 원문과 현재 원문이 정확히 같을 때만 교체한다.
      if(typeof approvedRecoveryRaw==='string' && approvedRecoveryRaw===storedRaw)return;
      const error=new Error('기존 여행 저장 문서가 손상되었습니다. 원문을 보존하고 백업 복원을 명시적으로 승인해 주세요.');
      error.code='RECOVERY_APPROVAL_REQUIRED';throw error;
    }
    if(!ns().CollaborationUI)return;
    for(const trip of next) {
      if(trip.id===approvedRemoteTripId || ns().CollaborationUI.canEditSharedTrip(trip))continue;
      const old=previous.find(item=>item.id===trip.id);if(!old)continue;
      const plan=ns().Collaboration.sanitizePlan;
      if(JSON.stringify(plan(old))!==JSON.stringify(plan(trip))) {
        const error=new Error('보기 전용 공동 계획입니다. 개인 기록은 저장할 수 있고, 계획을 바꾸려면 편집 초대를 요청하거나 별도 사본을 만드세요.');
        error.code='READ_ONLY_TRIP';throw error;
      }
    }
  }

  function mountTravelCollaboration() {
    ns().CollaborationUI.mount('travel-collaboration',{getTrip:getActiveTrip,onRemoteReview:reviewRemoteTravelPlan,onRoomLinked:()=>{renderActiveTripWorkspace();}});
  }

  function requireSharedPlanEdit() {
    if(ns().CollaborationUI.canEditSharedTrip(getActiveTrip()))return true;
    showToast('보기 전용 공동 계획입니다. 개인 기록은 남길 수 있어요. 계획 변경에는 편집 초대가 필요합니다.',6000);return false;
  }

  // 적용하는 동안에는 두 버튼을 막는다. v2.4.4는 두 번 누르면 같은 계획을 두 번 저장하려다 두 번째가 저장 충돌로 거절됐다.
  function setBusy(busy) {
    for(const id of ['collaboration-review-copy','collaboration-review-apply']){const button=$(id);if(button)button.disabled=busy;}
  }

  function reviewRemoteTravelPlan({remote,localTrip,link,source}) {
    if(State.collaborationReview)return Promise.resolve({applied:false});
    ns().TripTransfer.validateTrip(remote.body);
    let modal=$(MODAL);
    if(!modal){
      modal=document.createElement('div');modal.id=MODAL;modal.className='sheet-container sheet-closed';
      modal.innerHTML=`<div class="sheet-scrim" data-on-click="collabReview.close"></div>
      <section class="sheet-box sheet-scroll-layout sheet-fit" role="dialog" aria-modal="true" aria-labelledby="collaboration-review-title">
        <div class="sheet-sticky-header sheet-head"><div><h3 id="collaboration-review-title">공동 계획 비교</h3><p id="collaboration-review-meta"></p></div><button type="button" class="sheet-x" data-on-click="collabReview.close" aria-label="공동 계획 비교 닫기">${T.TravelSpirit.iconHtml('close')}</button></div>
        <div class="sheet-scroll-body ui-stack"><p class="ui-text">서버의 계획을 그대로 적용합니다. 개인 일기·사진·지출은 유지하며 자동 병합하지 않습니다.</p><div id="collaboration-review-diff"></div></div>
        <div class="sheet-sticky-actions sheet-column"><p id="collaboration-review-feedback" class="sheet-feedback" role="status"></p><button type="button" id="collaboration-review-apply" class="companion-button companion-primary" data-on-click="collabReview.apply">내 여행 일정에 적용</button><button type="button" id="collaboration-review-copy" class="companion-button" data-on-click="collabReview.copy">새 사본으로 가져오기</button></div>
      </section>`;
      document.body.append(modal);
    }
    const describe=trip=>`${trip?.title || '없음'} · ${(trip?.days || []).length}일 / ${(trip?.days || []).reduce((sum,day)=>sum+(day.spots || []).length,0)}개 일정`;
    const meta=$('collaboration-review-meta');meta.textContent=`서버 v${remote.revision} · ${link.role==='viewer'?'보기 전용':link.role==='owner'?'관리자':'함께 편집'}`;
    const body=$('collaboration-review-diff');body.replaceChildren();
    for(const [label,trip] of [['내 여행',localTrip],['서버 계획',remote.body]]){
      const section=document.createElement('section');section.className='collaboration-plan-comparison';const heading=document.createElement('h4');heading.textContent=`${label}: ${describe(trip)}`;section.append(heading);
      for(const day of trip?.days || []){
        const detail=document.createElement('details'),summary=document.createElement('summary');summary.textContent=`${day.date || '날짜 미정'} · ${day.city || ''} · ${day.title || ''}`;detail.append(summary);
        for(const spot of day.spots || []){const p=document.createElement('p');p.textContent=[spot.time || '시각 미정',spot.title || spot.name,spot.completed?'완료':spot.skipped?'건너뜀':'예정',spot.fixed?'고정':'',spot.desc || spot.memo || ''].filter(Boolean).join(' · ');detail.append(p);}
        section.append(detail);
      }
      for(const block of Object.values(trip?.planBlockMeta || {})){const p=document.createElement('p');p.textContent=[block.title,block.lodging,block.notes,(block.priorities || []).join(' · ')].filter(Boolean).join(' · ');section.append(p);}body.append(section);
    }
    $('collaboration-review-feedback').textContent=source==='invite'?'새 사본으로 가져오면 기존 여행의 일정은 바뀌지 않습니다.':'서버 계획 적용은 이 브라우저의 현재 일정을 교체합니다. 내 변경이 필요하면 취소 후 먼저 사본 파일을 보관하세요.';
    $('collaboration-review-apply').hidden=!localTrip;
    setBusy(false);
    return new Promise(resolve=>{
      State.collaborationReview={remote,localTripId:localTrip?.id,baseRevision:localTrip?.revision,link,resolve,applying:false,closed:false};openModal(MODAL);
      if(!ns().MobileNavigation?.active&&!history.state?.stCollaborationReview)history.pushState({...history.state,stCollaborationReview:true},'');
    });
  }

  async function applyRemoteTravelPlan(asCopy) {
    const review=State.collaborationReview;if(!review||review.applying)return false;
    review.applying=true;setBusy(true);
    try {
      const body=ns().TripTransfer.parse(JSON.stringify({format:'sulsul-trip',schemaVersion:1,trip:review.remote.body})).trip;
      const next=JSON.parse(JSON.stringify(State.trips));let target;
      if(asCopy || !review.localTripId){target={...body,id:`trip_${crypto.randomUUID()}`,revision:0,createdAt:new Date().toISOString(),journals:{},momentEntries:[],activityRecords:{},expenses:[],exchanges:[],appliedAiJobIds:[]};next.push(target);}
      else {
        target=next.find(trip=>trip.id===review.localTripId);
        if(!target || target.revision!==review.baseRevision)throw new Error('비교하는 동안 내 여행이 바뀌었습니다. 취소하고 다시 비교해 주세요.');
        const localRecords=new Map((target.days || []).flatMap(day=>(day.spots || []).filter(spot=>spot.id&&spot.recordId).map(spot=>[spot.id,spot.recordId])));
        const preserved={id:target.id,revision:target.revision,journals:target.journals,activityRecords:target.activityRecords,momentEntries:target.momentEntries,expenses:target.expenses,exchanges:target.exchanges,initialBalances:target.initialBalances,activeCurrencies:target.activeCurrencies,wallets:target.wallets};
        Object.assign(target,body,preserved);
        for(const day of target.days || [])for(const spot of day.spots || [])if(localRecords.has(spot.id))spot.recordId=localRecords.get(spot.id);
      }
      await TripRepository.saveAll(next,{bumpTripId:target.id,approvedRemoteTripId:target.id});
      State.collaborationReview=null;
      // 저장 중에 사용자가 이미 닫았으면 다시 닫지 않는다(셸의 closeModal이 뒤로 가기를 한 번 더 할 수 있다).
      if(!review.closed)closeModal(MODAL,true);
      openTripWorkspace(target.id);review.resolve({applied:true,tripId:target.id});showToast('검토한 공동 계획을 저장했습니다. 개인 기록은 유지했습니다.');return true;
    } catch(error) {
      review.applying=false;setBusy(false);
      if(review.closed){
        State.collaborationReview=null;review.resolve({applied:false});
        showToast(`공동 계획을 저장하지 못했습니다. 기존 여행은 유지됩니다. ${error.message || ''}`,7000);return false;
      }
      $('collaboration-review-feedback').textContent=`저장하지 못했습니다. 기존 여행과 비교 화면은 유지됩니다. ${error.message || ''}`;return false;
    }
  }

  function cancelRemoteTravelReview() {
    const review=State.collaborationReview;if(!review)return;
    // 저장이 이미 시작됐으면 멈출 수 없다. 창은 닫히지만 결과는 저장이 끝난 뒤 알린다.
    // v2.4.4는 여기서 바로 '적용 안 함'을 알려, 계획은 저장됐는데 공유 창이 '적용을 완료하지 않았습니다'를 띄우고 방에 연결하지 않았다.
    if(review.applying){review.closed=true;return;}
    State.collaborationReview=null;review.resolve({applied:false});
  }

  T.ModalRules.define(MODAL, {
    onClosing: () => {
      cancelRemoteTravelReview();
      if (!T.MobileNavigation?.active && !State.handlingCollaborationPop && history.state?.stCollaborationReview) history.back();
    }
  });

  T.UiActions.define('collabReview', {
    close: () => closeModal(MODAL),
    copy: () => applyRemoteTravelPlan(true),
    apply: () => applyRemoteTravelPlan(false)
  });

  T.CollaborationReview = Object.freeze({ review: reviewRemoteTravelPlan, apply: applyRemoteTravelPlan, cancel: cancelRemoteTravelReview, requireEdit: requireSharedPlanEdit, guardWrite: guardSharedTravelWrite, mount: mountTravelCollaboration });
  // 예전 전역 이름. 셸의 저장 경계·closeModal, 공유 창(trip-transfer-ui), 일정을 바꾸는 화면들이 부른다(경계 검사 UI02가 이 대입을 읽는다).
  root.guardSharedTravelWrite = guardSharedTravelWrite;
  root.mountTravelCollaboration = mountTravelCollaboration;
  root.requireSharedPlanEdit = requireSharedPlanEdit;
  root.cancelRemoteTravelReview = cancelRemoteTravelReview;
})(typeof window !== 'undefined' ? window : globalThis);
