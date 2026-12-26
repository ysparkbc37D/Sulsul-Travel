/* 하루에 여러 순간을 남기는 독립 기록. 기존 하루 회고/일정 기록을 이동하거나 덮어쓰지 않는다. */
function momentEntries(trip) { return Array.isArray(trip?.momentEntries) ? trip.momentEntries : []; }
function momentLocalDateTime(trip, now = new Date()) {
  const options={year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'};
  let parts;
  try { parts=new Intl.DateTimeFormat('en-CA',{...options,...(trip?.timeZone?{timeZone:trip.timeZone}:{})}).formatToParts(now); }
  catch (_) { parts=new Intl.DateTimeFormat('en-CA',options).formatToParts(now); }
  const value=type=>parts.find(p=>p.type===type)?.value || '';
  return {date:`${value('year')}-${value('month')}-${value('day')}`,time:`${value('hour')}:${value('minute')}`};
}
function momentFeedEntries(trip, dayIndex) {
  const day=trip?.days?.[dayIndex], date=day?.date;
  const moments=momentEntries(trip).filter(entry=>date?entry.date===date:entry.dayIndex===dayIndex).map(entry=>({type:'moment',entry,time:entry.time || '',id:entry.id}));
  const activities=Object.values(trip?.activityRecords || {}).filter(record=>{
    if(record.context?.date)return !!date&&record.context.date===date;
    const location=typeof activityLocation==='function'?activityLocation(trip,record.id):null;
    return !!location&&location.dayIndex===dayIndex;
  }).map(entry=>({type:'activity',entry,time:entry.context?.time || '',id:entry.id}));
  return [...moments,...activities].sort((a,b)=>(a.time || '24:00').localeCompare(b.time || '24:00') || (a.entry.createdAt || a.entry.updatedAt || '').localeCompare(b.entry.createdAt || b.entry.updatedAt || '') || a.id.localeCompare(b.id));
}
/* 일정의 어느 날에도 속하지 않는 기록. 여행 전날에 남겼거나 나중에 여행 날짜를 옮긴 경우다.
 * 날마다의 목록에는 나오지 않아 v2.8.2까지는 기록 탭에서 찾을 수 없었다(실록 188호). 날짜는 고치지 않고 따로 보인다. */
function momentStrayEntries(trip) {
  const shown=new Set((trip?.days || []).flatMap((_,index)=>momentFeedEntries(trip,index).map(item=>`${item.type}:${item.id}`)));
  const moments=momentEntries(trip).map(entry=>({type:'moment',entry,date:entry.date || '',time:entry.time || '',id:entry.id}));
  const activities=Object.values(trip?.activityRecords || {}).map(entry=>({type:'activity',entry,date:entry.context?.date || '',time:entry.context?.time || '',id:entry.id}));
  return [...moments,...activities].filter(item=>!shown.has(`${item.type}:${item.id}`)).sort((a,b)=>(a.date || '9999').localeCompare(b.date || '9999') || (a.time || '24:00').localeCompare(b.time || '24:00'));
}
function momentPhotoSource(record,index,thumbnail=false) { return SulsulTravel.MediaRepository.photoSource(record,index,{thumbnail}); }
function momentCardHtml(item) {
  const entry=item.entry,index=entry.coverIndex || 0,photo=momentPhotoSource(entry,index,true),label=item.type==='activity'?(entry.context?.title || '일정 기록'):(entry.activityLink?.title || '여행의 순간');
  const kind=item.type==='activity'?'일정 기록':entry.activityLink?'일정에 연결한 순간':'자유로운 순간';
  const metaHtml=escapeHtml([item.date,item.time || '시각 미기록',kind,item.type==='moment'&&entry.visibility==='shared'?'공유 표시':''].filter(Boolean).join(' · '));
  const idHtml=item.type==='moment'?`data-moment-id="${escapeHtml(entry.id)}"`:`data-activity-id="${escapeHtml(entry.id)}"`;
  const coverHtml=photo?`<img class="activity-cover" src="${escapeHtml(photo)}" alt="${escapeHtml(label)} 대표사진" loading="lazy">`:`<span class="activity-record-icon">${SulsulTravel.TravelSpirit.iconHtml('pencil')}</span>`;
  return `<button type="button" class="activity-record-card moment-feed-card" ${idHtml} aria-label="${escapeHtml(label)} 기록 보기">${coverHtml}<span class="activity-record-copy"><small>${metaHtml}</small><strong>${escapeHtml(label)}</strong><span>${escapeHtml(entry.text || '사진으로 남긴 순간')}</span>${entry.photos?.length?`<small>사진 ${Number(entry.photos.length)}장</small>`:''}</span>${SulsulTravel.TravelSpirit.iconHtml('next')}</button>`;
}
function mountMomentJournalFeed(containerOrId, dayIndex = State.activeJournalDay) {
  const container=typeof containerOrId==='string'?document.getElementById(containerOrId):containerOrId,trip=getActiveTrip();if(!container||!trip)return;
  const day=trip.days?.[dayIndex],feed=momentFeedEntries(trip,dayIndex),stray=momentStrayEntries(trip);
  const listHtml=feed.length?`<div class="moment-feed-list">${feed.map(momentCardHtml).join('')}</div>`:`<p class="moment-feed-empty">${escapeHtml(day?.date || '')} 첫 순간을 남겨 보세요. 일정 완료 전에도 기록할 수 있어요.</p>`;
  const strayHtml=stray.length?`<details class="moment-stray"><summary>일정에 없는 날짜의 기록 ${Number(stray.length)}개 ${SulsulTravel.TravelSpirit.iconHtml('down')}</summary><p>여행 전후에 남겼거나, 여행 날짜를 옮기기 전에 남긴 기록이에요. 남긴 날짜는 그대로 둡니다.</p><div class="moment-feed-list">${stray.map(momentCardHtml).join('')}</div></details>`:'';
  const strayOpen=!!container.querySelector('.moment-stray')?.open;
  container.classList.add('moment-feed');
  container.innerHTML=`<div class="moment-feed-heading"><div><h3>이날 남긴 순간 <span>${Number(feed.length)}</span></h3><p>글 한 줄, 사진 한 장이면 돼요.</p></div><button type="button" class="companion-button companion-primary" data-moment-add>${SulsulTravel.TravelSpirit.iconHtml('pencil')} 순간 기록</button></div>${listHtml}${strayHtml}`;
  if(strayOpen&&stray.length)container.querySelector('.moment-stray').open=true;
  container.onclick=event=>{
    const add=event.target.closest('[data-moment-add]'),entry=event.target.closest('[data-moment-id]'),activity=event.target.closest('[data-activity-id]');
    if(add)openMomentJournal(dayIndex,null,event);
    else if(entry)openMomentJournal(dayIndex,entry.dataset.momentId,event);
    else if(activity){const index=activityEntries(trip).findIndex(record=>record.id===activity.dataset.activityId);if(index>=0)openArchivedActivityRecord(index);}
  };
}
function ensureMomentJournalModal() {
  if(document.getElementById('modal-moment-record'))return;
  const modal=document.createElement('div');modal.id='modal-moment-record';modal.className='sheet-container sheet-closed';
  const {iconHtml}=SulsulTravel.TravelSpirit;
  modal.innerHTML=`<div class="sheet-scrim" data-on-click="momentJournal.close"></div>
    <section class="sheet-box sheet-scroll-layout" role="dialog" aria-modal="true" aria-labelledby="moment-record-title">
      <div class="sheet-sticky-header sheet-head"><div><h3 id="moment-record-title">순간 기록</h3><p id="moment-record-meta"></p></div><button type="button" class="sheet-x" data-on-click="momentJournal.close" aria-label="순간 기록 닫기">${iconHtml('close')}</button></div>
      <div class="sheet-scroll-body ui-stack">
        <div class="ui-part"><div class="ui-line"><label for="moment-record-text">기억하고 싶은 순간</label><button type="button" id="moment-record-ai" class="ui-link" data-on-click="momentJournal.aiEssay">${iconHtml('spark')} AI로 다듬기</button></div>
          <textarea id="moment-record-text" class="ui-field" rows="6" maxlength="20000" data-on-input="momentJournal.rememberDraft" placeholder="맛있었던 한 입, 만난 사람, 잊고 싶지 않은 장면… 한 줄도 좋아요."></textarea></div>
        <details id="moment-record-original-wrap" class="ui-more" hidden><summary>${iconHtml('plus')} AI 다듬기 전 원문</summary><p id="moment-record-original"></p></details>
        <div class="ui-part"><div class="ui-line"><h4>사진 <small>글 없이 사진만 남겨도 돼요.</small></h4><button type="button" id="moment-photo-add" class="ui-link" data-on-click="momentJournal.addPhotoClick">${iconHtml('camera')} 사진 추가</button></div>
          <input id="moment-photo-input" type="file" accept="image/*" multiple hidden data-on-change="momentJournal.addPhotos"><div id="moment-record-photos" class="activity-photo-grid"></div></div>
        <details id="moment-record-more"><summary id="moment-record-summary"></summary>
          <div class="ui-pair"><div class="ui-part"><label for="moment-record-date">날짜</label><input id="moment-record-date" class="ui-field" type="date" data-on-change="momentJournal.rememberDraft"></div><div class="ui-part"><label for="moment-record-time">시각</label><input id="moment-record-time" class="ui-field" type="time" data-on-change="momentJournal.rememberDraft"></div></div>
          <div class="ui-part"><label for="moment-record-link">일정 연결 <small>선택</small></label><select id="moment-record-link" class="ui-field" data-on-change="momentJournal.rememberDraft"></select></div>
          <div class="ui-part"><label for="moment-record-visibility">공유할 때</label><select id="moment-record-visibility" class="ui-field" data-on-change="momentJournal.rememberDraft"><option value="private">나만 보기</option><option value="shared">공유 표시</option></select><p class="ui-note">표시만으로 보내지는 않아요. 여행 사본을 보낼 때 ‘공유 표시한 순간만’을 고르면 이 글과 사진이 함께 갑니다.</p></div></details>
      </div>
      <div class="sheet-sticky-actions"><p id="moment-record-feedback" class="sheet-feedback" role="status" aria-live="polite"></p><div class="sheet-row"><button type="button" id="moment-record-delete" class="companion-button is-danger is-narrow" data-on-click="momentJournal.remove" aria-label="기록 삭제">${iconHtml('trash')}</button><button type="button" class="companion-button" data-on-click="momentJournal.downloadDraft">글 파일 보관</button><button type="button" id="moment-record-save" class="companion-button companion-primary" data-on-click="momentJournal.save">기록 저장</button></div></div>
      <div id="moment-record-viewer" class="sheet-viewer" hidden><button type="button" class="companion-button" data-on-click="momentJournal.closeViewer">사진 닫기</button><img id="moment-record-full-photo" alt="선택한 순간 사진 크게 보기"></div>
    </section>`;
  // 공통 AI 검토 시트가 DOM에서 뒤에 있어 승인 버튼이 순간 편집 시트 위에 뜬다.
  const review=document.getElementById('modal-ai-draft-review');
  if(review?.parentNode)review.parentNode.insertBefore(modal,review);else document.body.appendChild(modal);
}
/* 지금 있을 만한 일정(v2.8.8). 오늘 일정 가운데 시작한 지 3시간이 안 된 가장 늦은 것, 없으면 30분 안에 시작할 것. 없으면 -1.
 * 새 순간을 열 때 미리 연결해 둔다. 창 아래 한 줄에 보이고 바꿀 수 있다. */
function momentNearbySpot(day,now) {
  const minutes=text=>{const match=/^(\d{2}):(\d{2})/.exec(String(text || ''));return match?Number(match[1])*60+Number(match[2]):null;};
  const at=minutes(now?.time);let best=-1,bestStart=-1,soon=-1,soonStart=Infinity;
  if(!day?.date||day.date!==now?.date||at===null)return -1;
  (day.spots || []).forEach((spot,index)=>{const start=minutes(spot.time);if(start===null)return;if(start<=at&&at-start<=180&&start>=bestStart){best=index;bestStart=start;}else if(start>at&&start-at<=30&&start<soonStart){soon=index;soonStart=start;}});
  return best>=0?best:soon;
}
// 접어 둔 날짜·시각·연결·공유를 한 줄로 보인다.
function renderMomentSummary() {
  const draft=State.momentRecordEditor?.draft,summary=document.getElementById('moment-record-summary');if(!draft||!summary)return;
  const [,month,day]=(draft.date || '').split('-').map(Number);
  summary.textContent=[[month&&day?`${month}월 ${day}일`:'날짜 미정',draft.time].filter(Boolean).join(' '),draft.activityLink?`${draft.activityLink.title}에 연결`:'일정 연결 없음',draft.visibility==='shared'?'공유 표시':'나만 보기'].join(' · ');
}
function setMomentFeedback(message) { const element=document.getElementById('moment-record-feedback');if(element)element.textContent=message; }
function momentEditorDirty() {
  if(typeof State==='undefined')return false;
  const editor=State.momentRecordEditor;
  if(!editor)return false;rememberMomentDraft();
  return editor.loading || JSON.stringify(editor.draft)!==editor.savedDraft;
}
function rememberMomentDraft() {
  const editor=State.momentRecordEditor;if(!editor)return;
  const text=document.getElementById('moment-record-text'),date=document.getElementById('moment-record-date'),time=document.getElementById('moment-record-time'),link=document.getElementById('moment-record-link');
  if(!text)return;
  editor.draft.text=text.value;editor.draft.date=date.value;editor.draft.time=time.value;
  editor.draft.visibility=document.getElementById('moment-record-visibility').value;
  editor.draft.activityLink=editor.linkOptions?.[link.value] || null;
  const trip=State.trips.find(t=>t.id===editor.tripId),dayIndex=trip?.days?.findIndex(day=>day.date===date.value);
  editor.draft.dayIndex=dayIndex>=0?dayIndex:editor.initialDayIndex;renderMomentSummary();
}
function openMomentJournal(dayIndex = State.activeJournalDay, entryId = null, event) {
  event?.stopPropagation();const trip=getActiveTrip();if(!trip)return;
  ensureMomentJournalModal();const previous=State.momentRecordEditor;
  if(previous&&momentEditorDirty()){
    if(previous.tripId===trip.id&&entryId&&previous.entryId===entryId){openModal('modal-moment-record');return;}
    if(!confirm('저장하지 않은 순간 기록이 있습니다. 다른 기록을 열까요?'))return;
  }
  closeMomentPhotoViewer();
  const entry=entryId?momentEntries(trip).find(item=>item.id===entryId):null;if(entryId&&!entry){showToast('기록을 찾지 못했습니다.');return;}
  const day=trip.days?.[dayIndex],local=momentLocalDateTime(trip);
  const draft={date:entry?.date || (/^\d{4}-\d{2}-\d{2}$/.test(day?.date || '')?day.date:local.date),time:entry?.time ?? local.time,dayIndex:entry?.dayIndex ?? dayIndex,text:entry?.text || '',photos:[...(entry?.photos || [])],photoThumbnails:[...(entry?.photoThumbnails || [])],mediaIds:[...(entry?.mediaIds || [])],coverIndex:entry?.coverIndex || 0,activityLink:entry?.activityLink || null,visibility:entry?.visibility==='shared'?'shared':'private'};
  const linkOptions={};
  (trip.days || []).forEach((linkDay,di)=>(linkDay.spots || []).forEach((spot,si)=>{linkOptions[`${di}:${si}`]={dayIndex:di,spotIndex:si,title:spot.title || '일정',date:linkDay.date || '',time:spot.time || '',city:linkDay.city || '',...(spot.recordId?{recordId:spot.recordId}:{}),...(spot.id?{spotId:spot.id}:{})};}));
  let selected='';const near=entry?-1:momentNearbySpot(day,local);
  if(near>=0){selected=`${dayIndex}:${near}`;draft.activityLink=linkOptions[selected];}
  else if(draft.activityLink){selected=Object.keys(linkOptions).find(key=>{const item=linkOptions[key],saved=draft.activityLink;return saved.recordId?item.recordId===saved.recordId:saved.spotId?item.spotId===saved.spotId:item.dayIndex===saved.dayIndex&&item.spotIndex===saved.spotIndex&&item.title===saved.title;}) || 'archived';if(selected==='archived')linkOptions.archived=draft.activityLink;}
  State.momentRecordEditor={tripId:trip.id,entryId:entry?.id || `moment_${crypto.randomUUID()}`,draft,savedDraft:JSON.stringify(draft),baseEntry:JSON.stringify(entry || null),initialDayIndex:dayIndex,linkOptions,loading:false,saving:false,aiBusy:false};
  document.getElementById('moment-record-title').textContent=entry?'순간 기록 수정':'새 순간 남기기';
  document.getElementById('moment-record-meta').textContent=[draft.date,day?.city].filter(Boolean).join(' · ');
  document.getElementById('moment-record-date').value=draft.date;document.getElementById('moment-record-time').value=draft.time;document.getElementById('moment-record-text').value=draft.text;
  document.getElementById('moment-record-visibility').value=draft.visibility;
  document.getElementById('moment-record-link').innerHTML='<option value="">일정 없이 기록</option>'+Object.entries(linkOptions).map(([key,item])=>`<option value="${escapeHtml(key)}">${key==='archived'?'변경 전 일정 · ':''}${escapeHtml([item.date,item.time,item.title].filter(Boolean).join(' · '))}</option>`).join('');document.getElementById('moment-record-link').value=selected;
  document.getElementById('moment-record-original').textContent=entry?.originalText || '';document.getElementById('moment-record-original-wrap').hidden=!entry?.originalText;document.getElementById('moment-record-delete').hidden=!entry;
  setMomentFeedback('한 줄 또는 사진만 저장할 수 있어요. 기존 하루 회고는 그대로 남습니다.');document.getElementById('moment-record-more').open=false;renderMomentSummary();renderMomentPhotos();openModal('modal-moment-record');
  if(!SulsulTravel.MobileNavigation?.active&&!history.state?.stMomentSheet)history.pushState({...history.state,stMomentSheet:true},'');
  document.getElementById('moment-record-text').focus({preventScroll:true});
}
function closeMomentPhotoViewer() {
  const viewer=document.getElementById('moment-record-viewer');if(viewer)viewer.hidden=true;
  State.momentPhotoRequest=(State.momentPhotoRequest || 0)+1;
  if(State.momentPhotoUrl)SulsulTravel.mediaRepository.release(State.momentPhotoUrl);State.momentPhotoUrl=null;
}
function closeMomentJournal(force = false, { fromHistory = false } = {}) {
  const modal=document.getElementById('modal-moment-record');if(!modal||modal.classList.contains('sheet-closed'))return true;
  if(!force&&State.momentRecordEditor?.saving){showToast('순간 기록 저장을 마친 뒤 닫아 주세요.');return false;}
  if(!force&&momentEditorDirty()&&!confirm('작성 중인 순간 기록이 있습니다. 저장하지 않고 닫을까요?'))return false;
  closeMomentPhotoViewer();modal.classList.add('sheet-closed');State.momentRecordEditor=null;
  if(!document.querySelector('.sheet-container:not(.sheet-closed)'))document.body.style.overflow=document.getElementById('plan-block-detail-page')?.classList.contains('hidden')?'':'hidden';
  SulsulTravel.MobileNavigation?.closed('modal-moment-record');
  SulsulTravel.ModalFocus?.closed('modal-moment-record');SulsulTravel.DraftRecovery?.closed('modal-moment-record');if(!SulsulTravel.MobileNavigation?.active&&!fromHistory&&history.state?.stMomentSheet)history.back();return true;
}
function renderMomentPhotos() {
  const editor=State.momentRecordEditor;if(!editor)return;
  document.getElementById('moment-record-photos').innerHTML=editor.draft.photos.map((_,index)=>`<div class="activity-photo-tile"><button type="button" data-on-click="momentJournal.viewPhoto" data-index="${index}" aria-label="사진 ${index + 1} 크게 보기"><img src="${escapeHtml(momentPhotoSource(editor.draft,index,true))}" alt="순간 사진 ${index + 1}"></button><button type="button" class="activity-cover-choice" data-on-click="momentJournal.setCover" data-index="${index}" aria-pressed="${index===editor.draft.coverIndex?'true':'false'}">${index===editor.draft.coverIndex?'대표사진':'대표로 선택'}</button><button type="button" class="activity-remove-photo" data-on-click="momentJournal.removePhoto" data-index="${index}" aria-label="사진 ${index + 1} 삭제">×</button></div>`).join('');
  const busy=Boolean(editor.loading||editor.saving);
  ['moment-photo-add','moment-record-save','moment-record-delete'].forEach(id=>document.getElementById(id).disabled=busy);
  document.getElementById('moment-record-ai').disabled=busy||editor.aiBusy;
}
function setMomentCover(index) { const editor=State.momentRecordEditor;if(editor&&!editor.loading&&!editor.saving&&index>=0&&index<editor.draft.photos.length){editor.draft.coverIndex=index;renderMomentPhotos();} }
function removeMomentPhoto(index) {
  const editor=State.momentRecordEditor;if(!editor||editor.loading||editor.saving||!confirm('이 사진을 순간 기록에서 제외할까요? 저장하면 반영됩니다.'))return;
  const draft=editor.draft;draft.photos.splice(index,1);draft.photoThumbnails.splice(index,1);draft.mediaIds.splice(index,1);draft.coverIndex=index===draft.coverIndex?0:Math.max(0,draft.coverIndex-(index<draft.coverIndex?1:0));closeMomentPhotoViewer();renderMomentPhotos();
}
async function viewMomentPhoto(index) {
  const editor=State.momentRecordEditor;if(!editor?.draft.photos[index])return;
  closeMomentPhotoViewer();const viewer=document.getElementById('moment-record-viewer'),image=document.getElementById('moment-record-full-photo');viewer.hidden=false;image.src=momentPhotoSource(editor.draft,index);
  const request=State.momentPhotoRequest;
  const url=await SulsulTravel.mediaRepository.resolve(editor.draft,index);
  if(State.momentPhotoRequest===request&&State.momentRecordEditor===editor&&!viewer.hidden){State.momentPhotoUrl=url;image.src=url;}else SulsulTravel.mediaRepository.release(url);
}
async function addMomentPhotos(event) {
  const editor=State.momentRecordEditor,files=Array.from(event.target.files || []);event.target.value='';if(!editor||editor.loading||editor.saving||!files.length)return;
  if(editor.draft.photos.length+files.length>8){setMomentFeedback('한 순간에 사진은 최대 8장까지 남길 수 있어요.');return;}
  editor.loading=true;renderMomentPhotos();setMomentFeedback('사진의 비율을 유지해 보관본과 썸네일을 준비하고 있습니다…');
  try {
    const prepared=[];for(const file of files)prepared.push(await SulsulTravel.mediaRepository.prepare(file,{tripId:editor.tripId}));
    while(editor.draft.photoThumbnails.length<editor.draft.photos.length)editor.draft.photoThumbnails.push(null);while(editor.draft.mediaIds.length<editor.draft.photos.length)editor.draft.mediaIds.push(null);
    editor.draft.photos.push(...prepared.map(photo=>photo.source));editor.draft.photoThumbnails.push(...prepared.map(photo=>photo.thumbnail));editor.draft.mediaIds.push(...prepared.map(photo=>photo.mediaId));
    if(State.momentRecordEditor===editor)setMomentFeedback('사진이 준비되었습니다. 기록 저장을 눌러 보관하세요.');
  }catch(error){if(State.momentRecordEditor===editor)setMomentFeedback(error.message || '사진을 준비하지 못했습니다. 원본 파일은 다시 선택할 수 있어요.');}
  finally{editor.loading=false;if(State.momentRecordEditor===editor)renderMomentPhotos();}
}
function refreshMomentSurfaces() {
  if(typeof refreshActivitySurfaces==='function')return refreshActivitySurfaces();
  try{if(SulsulTravel.JournalTab){SulsulTravel.JournalTab.rememberDraft();SulsulTravel.JournalTab.render();}return true;}
  catch(error){console.warn('[순간 기록 화면 갱신]',error);return false;}
}
async function saveMomentRecord({quiet=false}={}) {
  const editor=State.momentRecordEditor;if(!editor||editor.loading||editor.saving)return false;rememberMomentDraft();
  if(!editor.draft.text.trim()&&!editor.draft.photos.length){setMomentFeedback('한 줄의 글 또는 사진을 먼저 남겨 주세요.');return false;}
  if(!/^\d{4}-\d{2}-\d{2}$/.test(editor.draft.date)||!Number.isFinite(new Date(`${editor.draft.date}T12:00:00`).getTime())){document.getElementById('moment-record-more').open=true;setMomentFeedback('기록 날짜를 확인해 주세요.');return false;}
  if(editor.draft.time&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(editor.draft.time)){document.getElementById('moment-record-more').open=true;setMomentFeedback('기록 시각을 확인해 주세요.');return false;}
  if(!['private','shared'].includes(editor.draft.visibility)){setMomentFeedback('공유 표시를 확인해 주세요.');return false;}
  editor.saving=true;renderMomentPhotos();
  try {
    const trip=State.trips.find(t=>t.id===editor.tripId);if(!trip)throw new Error('여행을 찾지 못했습니다. 글 파일로 먼저 보관해 주세요.');
    const current=momentEntries(trip).find(entry=>entry.id===editor.entryId);if(JSON.stringify(current || null)!==editor.baseEntry)throw new Error('다른 화면에서 이 순간 기록이 변경되었습니다. 글 파일로 보관한 뒤 다시 열어 주세요.');
    const now=new Date().toISOString(),entry={...current,...editor.draft,id:editor.entryId,createdAt:current?.createdAt || now,updatedAt:now};
    await commitTripRecord(trip.id,copy=>{
      copy.momentEntries=momentEntries(copy);
      const index=copy.momentEntries.findIndex(item=>item.id===editor.entryId);
      if(index>=0)copy.momentEntries[index]=entry;else copy.momentEntries.push(entry);
    });editor.baseEntry=JSON.stringify(momentEntries(State.trips.find(t=>t.id===trip.id)).find(entry=>entry.id===editor.entryId));editor.savedDraft=JSON.stringify(editor.draft);SulsulTravel.DraftRecovery?.sync('moment');
  }catch(error){setMomentFeedback((typeof isStorageWriteFailure==='function'&&isStorageWriteFailure(error))?'저장 공간이 부족합니다. 글과 사진 초안은 이 창에 남아 있습니다. 글 파일로 보관하거나 공간 확보 후 다시 저장해 주세요.':error.message);return false;}
  finally{editor.saving=false;if(State.momentRecordEditor===editor)renderMomentPhotos();}
  document.getElementById('moment-record-delete').hidden=false;document.getElementById('moment-record-title').textContent='순간 기록 수정';
  const refreshed=refreshMomentSurfaces();setMomentFeedback(refreshed?'이 순간을 기기에 저장했습니다. 다른 기록은 그대로 남아 있습니다.':'이 순간은 저장되었습니다. 일부 화면을 갱신하지 못했습니다. 작성 중인 글을 보관한 뒤 화면을 다시 열어 주세요.');if(!quiet)showToast('순간 기록을 저장했습니다.');return true;
}
async function deleteMomentRecord() {
  const editor=State.momentRecordEditor;if(!editor||editor.loading||editor.saving)return false;rememberMomentDraft();
  if(!confirm('이 순간의 글과 사진을 삭제할까요? 다른 순간과 하루 회고는 그대로이며, 지운 직후 10초 동안 되돌릴 수 있습니다.'))return false;
  let removed=null,at=0;
  editor.saving=true;renderMomentPhotos();
  try {
    const trip=State.trips.find(t=>t.id===editor.tripId),entry=momentEntries(trip).find(item=>item.id===editor.entryId);if(!trip||JSON.stringify(entry || null)!==editor.baseEntry)throw new Error('기록이 변경되었습니다. 다시 열어 확인한 뒤 삭제해 주세요.');
    await commitTripRecord(trip.id,copy=>{const list=momentEntries(copy);at=list.findIndex(item=>item.id===editor.entryId);removed=list[at]||null;copy.momentEntries=list.filter(item=>item.id!==editor.entryId);});
  }catch(error){setMomentFeedback('삭제하지 못했습니다. 기존 기록과 작성 중인 글은 그대로입니다. '+(error.message || ''));return false;}
  finally{editor.saving=false;if(State.momentRecordEditor===editor)renderMomentPhotos();}
  closeMomentJournal(true);refreshMomentSurfaces();
  if(removed)SulsulTravel.TripActions.offerListItem({tripId:editor.tripId,field:'momentEntries',item:removed,index:at,message:'순간 기록을 삭제했습니다.',refresh:refreshMomentSurfaces});
  else showToast('순간 기록을 삭제했습니다.');
  return true;
}
function downloadMomentDraft() { rememberMomentDraft();const editor=State.momentRecordEditor;if(editor)downloadTravelFile(`${editor.draft.date} ${editor.draft.time}\n\n${editor.draft.text}`,`술술-순간-${editor.draft.date}.txt`,'text/plain;charset=utf-8'); }
async function generateMomentEssay() {
  const editor=State.momentRecordEditor;if(!editor||editor.loading||editor.saving||editor.aiBusy)return;rememberMomentDraft();
  if(!editor.draft.text.trim()){setMomentFeedback('AI가 다듬을 글을 먼저 적어 주세요.');return;}
  if(!await saveMomentRecord({quiet:true}))return;
  const trip=State.trips.find(t=>t.id===editor.tripId),sourceText=editor.draft.text;editor.aiBusy=true;renderMomentPhotos();setMomentFeedback('원문을 저장했습니다. AI 제안을 준비하고 있습니다…');
  try {
    const result=await startAiDraftJob({id:`moment:${editor.entryId}:${Date.now()}`,tripId:trip.id,targetId:editor.entryId,kind:'moment-journal',baseRevision:trip.revision || 0,input:{entryId:editor.entryId,sourceText,prompt:`당신은 여행 에세이 편집자입니다. 아래 원문만 자연스러운 1인칭 한국어로 다듬으세요. 짧은 글은 짧게 유지하세요. 원문에 없는 장소, 사건, 인물, 감정, 금액은 만들지 마세요. 사진을 분석했다고 말하지 마세요.\n원문: ${sourceText}`}});
    if(State.momentRecordEditor===editor)setMomentFeedback(result?.state==='awaiting_review'?'AI 제안을 비교하고 승인하면 적용됩니다.':'AI 제안을 만들지 못했습니다. 저장된 원문은 그대로입니다.');
  }catch(_){if(State.momentRecordEditor===editor)setMomentFeedback('AI 연결을 확인해 주세요. 저장된 원문은 그대로입니다.');}
  finally{editor.aiBusy=false;if(State.momentRecordEditor===editor)renderMomentPhotos();}
}
async function applyMomentAiDraft(job) {
  const trip=State.trips.find(t=>t.id===job.tripId),entry=momentEntries(trip).find(item=>item.id===job.input.entryId),editor=State.momentRecordEditor;
  if(!entry||entry.text!==job.input.sourceText||(editor?.entryId===entry.id&&editor.tripId===trip.id&&momentEditorDirty()))return 'conflict';
  const result=await TripRepository.applyDraft({tripId:trip.id,baseRevision:job.baseRevision,jobId:job.id,mutate:copy=>{
    const record=copy.momentEntries.find(item=>item.id===entry.id);record.originalText=record.originalText || job.input.sourceText;record.text=job.draft.text;record.aiDraftAcceptedAt=new Date().toISOString();record.updatedAt=record.aiDraftAcceptedAt;
  }});
  if(result.status==='applied'){
    const accepted=momentEntries(State.trips.find(t=>t.id===trip.id)).find(item=>item.id===entry.id);
    if(editor?.entryId===entry.id&&editor.tripId===trip.id){editor.draft.text=accepted.text;editor.savedDraft=JSON.stringify(editor.draft);editor.baseEntry=JSON.stringify(accepted);document.getElementById('moment-record-text').value=accepted.text;document.getElementById('moment-record-original').textContent=accepted.originalText;document.getElementById('moment-record-original-wrap').hidden=false;SulsulTravel.DraftRecovery?.sync('moment');}
    refreshMomentSurfaces();
  }
  return result.status;
}
if(typeof window!=='undefined'){
  if(typeof window.addEventListener==='function'){
    window.addEventListener('keydown',event=>{
      const modal=document.getElementById('modal-moment-record');if(event.key!=='Escape'||!modal||modal.classList.contains('sheet-closed'))return;
      if(document.getElementById('modal-ai-draft-review')&&!document.getElementById('modal-ai-draft-review').classList.contains('sheet-closed'))return;
      event.preventDefault();event.stopImmediatePropagation();if(!document.getElementById('moment-record-viewer').hidden)closeMomentPhotoViewer();else closeMomentJournal();
    },true);
    window.addEventListener('popstate',async event=>{
      if(SulsulTravel.MobileNavigation?.active)return;
      const modal=document.getElementById('modal-moment-record');if(!modal||modal.classList.contains('sheet-closed'))return;
      event.stopImmediatePropagation();
      if(!document.getElementById('moment-record-viewer').hidden){closeMomentPhotoViewer();history.pushState({...history.state,stMomentSheet:true},'');return;}
      const review=document.getElementById('modal-ai-draft-review');if(review&&!review.classList.contains('sheet-closed')){await rejectActiveAiDraft();history.pushState({...history.state,stMomentSheet:true},'');return;}
      if(!closeMomentJournal(false,{fromHistory:true}))history.pushState({...history.state,stMomentSheet:true},'');
    },true);
    window.addEventListener('beforeunload',event=>{if(momentEditorDirty()){event.preventDefault();event.returnValue='';}});
  }
  window.SulsulTravel=window.SulsulTravel || {};
  window.SulsulTravel.MomentJournal={entries:momentEntries,feedEntries:momentFeedEntries,strayEntries:momentStrayEntries,localDateTime:momentLocalDateTime,nearbySpot:momentNearbySpot,mount:mountMomentJournalFeed,open:openMomentJournal,close:closeMomentJournal,save:saveMomentRecord,remove:deleteMomentRecord};
  window.SulsulTravel.ModalRules?.define('modal-moment-record',{closeAlwaysWith:force=>closeMomentJournal(force),closeViewer:window.SulsulTravel.ModalRules.viewer('moment-record-viewer',()=>closeMomentPhotoViewer())});
  // 앱이 꺼졌을 때 되살릴 글(v2.8.2)
  window.SulsulTravel.DraftRecovery?.define('moment',{modal:'modal-moment-record',label:'순간 기록',
    read:()=>{
      const editor=State.momentRecordEditor;if(!editor||!document.getElementById('moment-record-text'))return null;rememberMomentDraft();
      const {draft}=editor;if(!draft.text.trim()||JSON.stringify(draft)===editor.savedDraft)return null;
      return {tripId:editor.tripId,entryId:editor.baseEntry==='null'?'':editor.entryId,dayId:State.trips.find(trip=>trip.id===editor.tripId)?.days?.[editor.initialDayIndex]?.id || '',text:draft.text,date:draft.date,time:draft.time,visibility:draft.visibility,link:document.getElementById('moment-record-link').value,photoCount:draft.photos.length};
    },
    restore:data=>{
      const trip=State.trips.find(item=>item.id===data.tripId);if(!trip)return false;
      openTripWorkspace(trip.id);switchTab('journal');
      const dayIndex=Math.max(0,(trip.days || []).findIndex(day=>day.id===data.dayId));
      // 고치던 기록이 그사이 지워졌으면 새 기록으로 연다.
      openMomentJournal(dayIndex,momentEntries(trip).some(item=>item.id===data.entryId)?data.entryId:null);
      for(const [id,value] of [['text',data.text],['date',data.date],['time',data.time],['visibility',data.visibility]])document.getElementById('moment-record-'+id).value=value;
      const link=document.getElementById('moment-record-link');if([...link.options].some(option=>option.value===data.link))link.value=data.link;
      rememberMomentDraft();return !!State.momentRecordEditor;
    }});
  if(window.SulsulTravel.UiActions)window.SulsulTravel.UiActions.define('momentJournal',{
    close:()=>closeMomentJournal(),
    rememberDraft:()=>rememberMomentDraft(),
    aiEssay:()=>generateMomentEssay(),
    addPhotoClick:()=>document.getElementById('moment-photo-input')?.click(),
    addPhotos:(_,event)=>addMomentPhotos(event),
    remove:()=>deleteMomentRecord(),
    downloadDraft:()=>downloadMomentDraft(),
    save:()=>saveMomentRecord(),
    closeViewer:()=>closeMomentPhotoViewer(),
    viewPhoto:el=>viewMomentPhoto(Number(el.dataset.index)),
    setCover:el=>setMomentCover(Number(el.dataset.index)),
    removePhoto:el=>removeMomentPhoto(Number(el.dataset.index))
  });
}
if(typeof module!=='undefined'&&module.exports)module.exports={momentEntries,momentFeedEntries,momentStrayEntries,momentLocalDateTime,momentNearbySpot};
