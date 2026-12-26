/* 기존 화면도 안정 ID 명령을 통하도록 연결한다. 기록 저장과 계획 변경은 별개다. */
async function commitLiveSchedule(command,expectedRevision,label='일정을 변경했습니다.') {
  if(!requireSharedPlanEdit())return false;
  const active=getActiveTrip(),tripId=command.tripId||active?.id;
  if(!active||active.id!==tripId){showToast('편집하던 여행으로 돌아가 다시 저장해 주세요.');return false;}
  let result,domainError;
  const saved=await commitTripCommand({tripId,expectedRevision:expectedRevision??active.revision,change:trip=>{try{result=SulsulTravel.LiveItinerary.apply(trip,command);}catch(error){domainError=error;throw error;}}});
  if(!saved){if(domainError)showToast(domainError.message);return false;}
  State.lastLiveScheduleChange=result;
  refreshScheduleViews();
  if(label)showToast(label);
  return true;
}
function syncLiveSpotPosition(){
  const trip=getActiveTrip(),modal=document.getElementById('modal-spot');
  const day=trip?.days[Number(document.getElementById('spot-form-day')?.value)];
  const select=document.getElementById('spot-form-anchor');if(!select||!day)return;
  const previous=select.value;
  select.replaceChildren();
  for(const spot of day.spots||[]){
    if(spot.id===modal.dataset.editSpotId||!SulsulTravel.LiveItinerary.active(spot))continue;
    const option=document.createElement('option');option.value=spot.id;option.textContent=[spot.time||'시간 미정',spot.title].join(' · ');select.append(option);
  }
  if([...select.options].some(option=>option.value===previous))select.value=previous;
  modal.dataset.targetDayId=day.id;
  const pos=document.getElementById('spot-form-position')?.value;
  select.disabled=!['before','after'].includes(pos);
}
function liveSpotPlacement(position,anchorId){
  if(position==='keep')return {};
  return {position,anchorId:['before','after'].includes(position)?anchorId:undefined};
}
let submittingLiveSpot=false;
// keepOpen이면 창을 닫지 않고 다음 일정을 바로 적게 한다(v2.8.6). 새 일정을 넣을 때만 쓴다.
async function submitLiveSpot({keepOpen=false}={}){
  if(submittingLiveSpot)return false;
  const trip=getActiveTrip(),session=document.getElementById('modal-spot').dataset;
  if(!trip||trip.id!==session.tripId){showToast('편집하던 여행으로 돌아가 다시 저장해 주세요.');return false;}
  const day=trip.days[Number(document.getElementById('spot-form-day').value)],title=document.getElementById('spot-form-title').value.trim();
  let time=document.getElementById('spot-form-time').value.trim(),overnight='';
  if(!title){showToast('활동명을 입력해 주세요.');return false;}
  if(!day||!SulsulTravel.LiveItinerary.validTime(time,{allowEmpty:true})){showToast('시간은 비워 두거나 09:30, 09:30~10:00, +1일 00:30 형식으로 입력해 주세요.');return false;}
  // 손대지 않은 시각은 저장된 모양 그대로 둔다(v2.9.3). 새로 적은 시각만 앞뒤를 확인하고 '09:00~09:30' 모양으로 맞춘다.
  const previous=session.editSpotId?trip.days.flatMap(item=>item.spots||[]).find(item=>item.id===session.editSpotId):undefined,savedTime=previous?.time;
  if(time!==String(savedTime??'').trim()){
    // 밤을 넘기는 '23:00~01:00'은 +1일을 붙여 저장하고, 저장한 뒤 알린다(v2.9.5).
    const settled=SulsulTravel.LiveItinerary.settleTime(time,{crosses:SulsulTravel.TripZone.crosses(trip,day,{title,city:previous?.city})});
    if(settled.reversed){showToast('끝 시각이 시작 시각과 같거나 빨라요. 다음 날까지라면 끝에 +1일을 붙여 주세요.',4000);return false;}
    time=settled.time;
    if(settled.overnight)overnight='끝나는 때는 다음 날로 적었어요('+time+').';
  }
  // 목록에 없는 종류(식사·교통 등)로 저장된 일정은 종류를 바꾸지 않았으면 원래 값을 그대로 둔다(v2.9.4).
  const picked=document.getElementById('spot-form-cat').value,savedCat=session.editSpotId?session.savedCat:undefined;
  const cat=savedCat&&savedCat!==picked&&SulsulTravel.TripAdapter.normalizeSpotCategory(savedCat)===picked?savedCat:picked;
  // 종류를 바꾸지 않았으면 예시 일정이 달아 둔 표시(성·정원)를 그대로 둔다(v3.0.2). v3.0.1까지는 메모만 고쳐도 종류의 표시로 바뀌었다.
  const sameKind=previous?.typeIcon&&session.replacement!=='true'&&SulsulTravel.TripAdapter.normalizeSpotCategory(previous.cat||'tour')===picked;
  const typeIcon=sameKind?previous.typeIcon:SulsulTravel.SavedMarks.forCategory(cat);
  const changes={title,time,cat,typeIcon,desc:document.getElementById('spot-form-memo').value.trim(),tip:document.getElementById('spot-form-tip').value.trim(),cost:document.getElementById('spot-form-cost').value.trim(),fixed:document.getElementById('spot-form-fixed').checked};
  // 주소를 적지 않은 일정에 빈 칸을 만들지 않는다. 지운 것은 빈 글로 남긴다.
  const address=document.getElementById('spot-form-address').value.trim(),before=session.editSpotId&&trip.days.flatMap(item=>item.spots||[]).find(item=>item.id===session.editSpotId)?.address;
  if(address||before)changes.address=address;
  const position=document.getElementById('spot-form-position').value;
  const placement=liveSpotPlacement(position,document.getElementById('spot-form-anchor').value);
  const editing=!!session.editSpotId,replacement=session.replacement==='true';
  const command={tripId:trip.id,type:replacement?'replace':editing?'update':'insert',dayId:session.sourceDayId||day.id,targetDayId:day.id,itemId:session.editSpotId||undefined,...placement};
  if(editing&&!replacement)command.changes=changes;
  else command.item={...changes,completed:false};
  const submitBtn=document.getElementById('spot-form-submit-btn');
  SulsulTravel.PlanTimeline.expand([day.id]);
  submittingLiveSpot=true;
  if(submitBtn)submitBtn.disabled=true;
  try{
    if(!await commitLiveSchedule(command,Number(session.baseRevision),''))return false;
  }finally{
    submittingLiveSpot=false;
    if(submitBtn)submitBtn.disabled=false;
  }
  const saved=getActiveTrip(),savedId=State.lastLiveScheduleChange.itemId;
  const overlap=SulsulTravel.ScheduleOverlap.text(SulsulTravel.ScheduleOverlap.find(saved.days.find(item=>item.id===day.id)).get(savedId));
  if(keepOpen&&!editing){
    SulsulTravel.ScheduleTuning.readyNextSpot(saved,position==='after'?savedId:'');
    showToast(['‘'+title+'’을(를) 넣었습니다. 이어서 적어 주세요.',overnight,overlap].filter(Boolean).join(' '),4000);
    return true;
  }
  closeModal('modal-spot',true);
  if(overnight||overlap){showToast(['일정을 저장했습니다.',overnight,overlap].filter(Boolean).join(' '),6000);return true;}
  showToast(replacement?'대체 일정을 저장했습니다. 원래 기록은 그대로 남습니다.':editing?'일정을 수정했습니다. 기존 순서와 다른 날짜는 유지합니다.':'새 일정을 넣었습니다. 되돌리기에서 취소할 수 있습니다.');
  return true;
}
