/* 일정 기록은 완료 상태와 독립적으로 보존한다. 카드에는 대표사진 하나만 표시한다. */
function activityEntries(trip) { return Object.values(trip?.activityRecords || {}); }
function activityLocation(trip, recordId) {
  for (const [dayIndex, day] of (trip?.days || []).entries()) {
    const spotIndex = (day.spots || []).findIndex(s => s.recordId === recordId);
    if (spotIndex >= 0) return {day, dayIndex, spot:day.spots[spotIndex], spotIndex};
  }
  return null;
}
function activityContext(day, spot) {
  return {title:spot.title || '일정', date:day.date || '', city:day.city || '', time:spot.time || ''};
}
function activityRecordContext(record, location) {
  const fallback=location?activityContext(location.day,location.spot):{title:'일정 기록',date:'',city:'',time:''},saved=record?.context;
  // 계획의 이동·이름 변경으로 이미 남긴 순간의 날짜와 장소를 바꾸지 않는다.
  return {title:saved?.title || fallback.title,date:saved?.date ?? fallback.date,city:saved?.city ?? fallback.city,time:saved?.time ?? fallback.time};
}
function activityPhotoSource(record, index, thumbnail = false) {
  return SulsulTravel.MediaRepository ? SulsulTravel.MediaRepository.photoSource(record,index,{thumbnail}) : SulsulTravel.TripTransfer.safePhoto(record?.photos?.[index]);
}
function activityCardHtml(spot, dayIndex, spotIndex) {
  const record = getActiveTrip()?.activityRecords?.[spot.recordId];
  const photo = record?.photos?.[record.coverIndex || 0];
  return `<button type="button" class="activity-record-card" data-on-click="activityJournal.open" data-day="${Number(dayIndex)}" data-spot="${Number(spotIndex)}" aria-label="${escapeHtml(spot.title || '일정')} 기록 ${record ? '보기' : '남기기'}">
    ${photo ? `<img class="activity-cover" src="${escapeHtml(activityPhotoSource(record,record.coverIndex || 0,true))}" alt="일정 대표사진" loading="lazy">` : '<span class="activity-record-icon"><i class="fa-solid fa-book-open" aria-hidden="true"></i></span>'}
    <span class="activity-record-copy"><strong>${record ? '이 순간의 기록' : '사진 · 짧은 글 남기기'}</strong><span>${escapeHtml(record?.text || (record?.photos?.length ? '사진으로 남긴 순간' : '완료 전에도 기록할 수 있어요'))}</span>${record?.photos?.length ? `<small>사진 ${record.photos.length}장 · 기록 열기</small>` : ''}</span>
    <i class="fa-solid fa-chevron-right" aria-hidden="true"></i></button>`;
}
function activityEditorDirty() {
  const editor = State.activityRecordEditor;
  return !!editor && (editor.loading || JSON.stringify(editor.draft) !== editor.savedDraft);
}
function setActivityFeedback(message) {
  const element=document.getElementById('activity-record-feedback');if(element)element.textContent = message;
}
function rememberActivityText() {
  const editor = State.activityRecordEditor;
  if (editor) editor.draft.text = document.getElementById('activity-record-text').value;
}
function openActivityJournal(dayIndex, spotIndex, event) {
  event?.stopPropagation();
  const trip = getActiveTrip(), day = trip?.days?.[dayIndex], spot = day?.spots?.[spotIndex];
  if (!spot) return;
  openActivityRecordEditor(trip, spot.recordId || `record_${crypto.randomUUID()}`, {day,dayIndex,spot,spotIndex});
}
function openArchivedActivityRecord(index) {
  const trip = getActiveTrip(), record = activityEntries(trip)[index];
  if (record) openActivityRecordEditor(trip, record.id, activityLocation(trip,record.id));
}
function openActivityRecordEditor(trip, recordId, location) {
  const previous = State.activityRecordEditor;
  if (previous && activityEditorDirty()) {
    if (previous.tripId === trip.id && previous.recordId === recordId) { openModal('modal-activity-record'); return; }
    if (!confirm('저장하지 않은 일정 기록이 있습니다. 다른 기록을 열까요?')) return;
  }
  const record = trip.activityRecords?.[recordId];
  const draft = {text:record?.text || '',photos:[...(record?.photos || [])],photoThumbnails:[...(record?.photoThumbnails || [])],mediaIds:[...(record?.mediaIds || [])],coverIndex:record?.coverIndex || 0};
  State.activityRecordEditor = {tripId:trip.id,recordId,draft,savedDraft:JSON.stringify(draft),baseRecord:JSON.stringify(record || null),
    context:activityRecordContext(record,location),
    sourceSpot:location?.spot,sourceIdentity:location ? JSON.stringify(location.spot) : null,loading:false,saving:false,aiBusy:false};
  document.getElementById('activity-record-title').textContent = State.activityRecordEditor.context.title;
  document.getElementById('activity-record-meta').textContent = [State.activityRecordEditor.context.date,State.activityRecordEditor.context.time,State.activityRecordEditor.context.city].filter(Boolean).join(' · ');
  document.getElementById('activity-record-text').value = draft.text;
  document.getElementById('activity-record-original').textContent = record?.originalText || '';
  document.getElementById('activity-record-original-wrap').hidden = !record?.originalText;
  closeActivityPhotoViewer();
  const footer=document.querySelector('.activity-sheet-footer');
  if(footer && !document.getElementById('activity-record-delete')) {
    const button=document.createElement('button');button.type='button';button.id='activity-record-delete';button.className='companion-button';button.dataset.onClick='activityJournal.remove';button.textContent='기록 삭제';footer.prepend(button);
  }
  if(document.getElementById('activity-record-delete'))document.getElementById('activity-record-delete').hidden=!record;
  setActivityFeedback(record ? '저장된 기록입니다. 수정 후 저장해 주세요.' : '사진만, 글만 남겨도 좋아요. 일정 완료 여부는 바뀌지 않습니다.');
  renderActivityPhotos(); openModal('modal-activity-record');
  if (!SulsulTravel.MobileNavigation?.active && !history.state?.stActivitySheet) history.pushState({...history.state,stActivitySheet:true},'');
}
function renderActivityPhotos() {
  const editor = State.activityRecordEditor; if (!editor) return;
  document.getElementById('activity-record-photos').innerHTML = editor.draft.photos.map((p,index)=>`<div class="activity-photo-tile">
    <button type="button" data-on-click="activityJournal.viewPhoto" data-index="${index}" aria-label="사진 ${index + 1} 크게 보기"><img src="${escapeHtml(activityPhotoSource(editor.draft,index,true))}" alt="사진 ${index + 1}"></button>
    <button type="button" class="activity-cover-choice" data-on-click="activityJournal.setCover" data-index="${index}" aria-pressed="${index===editor.draft.coverIndex?'true':'false'}">${index===editor.draft.coverIndex?'대표사진':'대표로 선택'}</button>
    <button type="button" class="activity-remove-photo" data-on-click="activityJournal.removePhoto" data-index="${index}" aria-label="사진 ${index + 1} 삭제"><i class="fa-solid fa-trash-can" aria-hidden="true"></i></button></div>`).join('');
  const busy = Boolean(editor.loading || editor.saving);
  document.getElementById('activity-photo-add').disabled = busy;
  document.getElementById('activity-record-save').disabled = busy;
  document.getElementById('activity-record-ai').disabled = busy || editor.aiBusy;
  const remove=document.getElementById('activity-record-delete');if(remove)remove.disabled=busy;
}
function setActivityCover(index) { const editor=State.activityRecordEditor;if(editor&&!editor.loading&&!editor.saving&&index>=0&&index<editor.draft.photos.length){editor.draft.coverIndex=index;renderActivityPhotos();} }
function closeActivityPhotoViewer() {
  const viewer=document.getElementById('activity-record-viewer');if(viewer)viewer.hidden=true;
  State.activityPhotoRequest=(State.activityPhotoRequest || 0)+1;
  if(State.activityPhotoUrl)SulsulTravel.mediaRepository?.release(State.activityPhotoUrl);State.activityPhotoUrl=null;
}
async function viewActivityPhoto(index) {
  const editor=State.activityRecordEditor;
  const source=State.activityRecordEditor?.draft.photos[index]; if (!source) return;
  closeActivityPhotoViewer();
  const request=State.activityPhotoRequest=(State.activityPhotoRequest || 0)+1;
  document.getElementById('activity-record-full-photo').src=activityPhotoSource(editor.draft,index);
  document.getElementById('activity-record-viewer').hidden=false;
  if(SulsulTravel.mediaRepository){const url=await SulsulTravel.mediaRepository.resolve(editor.draft,index);if(State.activityPhotoRequest===request&&State.activityRecordEditor===editor&&!document.getElementById('activity-record-viewer').hidden){State.activityPhotoUrl=url;document.getElementById('activity-record-full-photo').src=url;}else SulsulTravel.mediaRepository.release(url);}
}
function removeActivityPhoto(index) {
  const editor=State.activityRecordEditor;if(!editor||editor.loading||editor.saving||index<0||index>=editor.draft.photos.length)return;
  if (!confirm('이 사진을 기록에서 제외할까요? 저장하면 반영됩니다.')) return;
  const draft=State.activityRecordEditor.draft;
  draft.photos.splice(index,1);
  draft.photoThumbnails.splice(index,1);draft.mediaIds.splice(index,1);
  draft.coverIndex=index===draft.coverIndex?0:Math.max(0,draft.coverIndex-(index<draft.coverIndex?1:0));
  closeActivityPhotoViewer();
  renderActivityPhotos();
}
async function compressActivityPhoto(file) { return (await SulsulTravel.mediaRepository.prepare(file,{store:false})).source; }
async function addActivityPhotos(event) {
  const editor=State.activityRecordEditor,files=Array.from(event.target.files || []);event.target.value='';
  if (!editor || editor.loading || editor.saving || !files.length) return;
  if (editor.draft.photos.length+files.length>8) {setActivityFeedback('한 일정에 사진은 최대 8장까지 남길 수 있어요.');return;}
  editor.loading=true;renderActivityPhotos();setActivityFeedback('사진을 준비하고 있습니다…');
  try {
    const photos=[];
    for (const file of files) photos.push(await SulsulTravel.mediaRepository.prepare(file,{tripId:editor.tripId}));
    while(editor.draft.photoThumbnails.length<editor.draft.photos.length)editor.draft.photoThumbnails.push(null);
    while(editor.draft.mediaIds.length<editor.draft.photos.length)editor.draft.mediaIds.push(null);
    editor.draft.photos.push(...photos.map(p=>p.source));editor.draft.photoThumbnails.push(...photos.map(p=>p.thumbnail));editor.draft.mediaIds.push(...photos.map(p=>p.mediaId));
    if (State.activityRecordEditor===editor) setActivityFeedback('사진이 준비되었습니다. 기록 저장을 눌러 보관하세요.');
  } catch (error) {if(State.activityRecordEditor===editor)setActivityFeedback(error.message);}
  finally {editor.loading=false;if(State.activityRecordEditor===editor)renderActivityPhotos();}
}
function resolveActivityEditorTarget(trip,editor) {
  const located=activityLocation(trip,editor.recordId);if(located)return located;
  if (trip.activityRecords?.[editor.recordId]) return null;
  const spots=(trip.days || []).flatMap((day,dayIndex)=>(day.spots || []).map((spot,spotIndex)=>({day,dayIndex,spot,spotIndex})));
  const same=spots.find(x=>x.spot===editor.sourceSpot);if(same)return same;
  const candidates=spots.filter(x=>JSON.stringify(x.spot)===editor.sourceIdentity);
  if(candidates.length===1)return candidates[0];
  throw new Error('일정이 변경되어 연결할 수 없습니다. 글 파일로 보관한 뒤 해당 일정을 다시 열어 주세요.');
}
async function saveActivityRecord({quiet=false}={}) {
  const editor=State.activityRecordEditor;if(!editor || editor.loading || editor.saving)return false;
  rememberActivityText();
  if(!editor.draft.text.trim() && !editor.draft.photos.length){setActivityFeedback('짧은 글 또는 사진을 먼저 남겨 주세요.');return false;}
  editor.saving=true;renderActivityPhotos();
  try {
    const trip=State.trips.find(t=>t.id===editor.tripId);
    if(!trip)throw new Error('여행을 찾지 못했습니다. 글 파일로 먼저 보관해 주세요.');
    if(JSON.stringify(trip.activityRecords?.[editor.recordId] || null)!==editor.baseRecord)throw new Error('다른 화면에서 기록이 변경되었습니다. 현재 글을 파일로 보관한 뒤 다시 열어 주세요.');
    const target=resolveActivityEditorTarget(trip,editor);
    const context=activityRecordContext(trip.activityRecords?.[editor.recordId] || {context:editor.context},target);
    await commitTripRecord(trip.id,copy=>{
      if(target)copy.days[target.dayIndex].spots[target.spotIndex].recordId=editor.recordId;
      copy.activityRecords=copy.activityRecords || {};
      copy.activityRecords[editor.recordId]={...copy.activityRecords[editor.recordId],id:editor.recordId,...editor.draft,context,updatedAt:new Date().toISOString()};
    });
    editor.baseRecord=JSON.stringify(State.trips.find(t=>t.id===trip.id).activityRecords[editor.recordId]);
    editor.savedDraft=JSON.stringify(editor.draft);SulsulTravel.DraftRecovery?.sync('activity');editor.context=context;
  } catch(error) {setActivityFeedback((typeof isStorageWriteFailure==='function'&&isStorageWriteFailure(error))?'저장 공간이 부족합니다. 초안은 이 창에 남아 있습니다. 글 파일로 보관하거나 공간 확보 후 다시 저장해 주세요.':error.message);return false;}
  finally {editor.saving=false;if(State.activityRecordEditor===editor)renderActivityPhotos();}
  // 저장 결과는 저장소가 결정한다. 화면 일부의 오류로 이미 보관한 글을 실패 처리하지 않는다.
  if(document.getElementById('activity-record-delete'))document.getElementById('activity-record-delete').hidden=false;
  const refreshed=refreshActivitySurfaces();
  setActivityFeedback(refreshed?'기록을 저장했습니다. 일정 완료 여부는 그대로입니다.':'기록은 저장되었습니다. 일부 화면을 갱신하지 못했습니다. 작성 중인 글을 보관한 뒤 화면을 다시 열어 주세요.');
  if(!quiet)showToast('사진과 글을 일정 기록에 저장했습니다.');
  return true;
}
async function deleteActivityRecord() {
  const editor=State.activityRecordEditor;if(!editor||editor.loading||editor.saving)return false;
  rememberActivityText();
  if(!confirm('이 일정 기록의 글과 사진을 삭제할까요? 일정 완료 여부는 그대로이며, 지운 직후 10초 동안 되돌릴 수 있습니다.'))return false;
  const spotIds=[];let removed=null;
  editor.saving=true;renderActivityPhotos();
  try {
    const trip=State.trips.find(t=>t.id===editor.tripId);
    if(!trip||JSON.stringify(trip.activityRecords?.[editor.recordId]||null)!==editor.baseRecord)throw new Error('기록이 변경되었습니다. 다시 열어 확인한 뒤 삭제해 주세요.');
    await commitTripRecord(trip.id,copy=>{
      removed=copy.activityRecords?.[editor.recordId]||null;delete (copy.activityRecords||{})[editor.recordId];
      (copy.days||[]).forEach(day=>(day.spots||[]).forEach(spot=>{if(spot.recordId===editor.recordId){spotIds.push(spot.id);delete spot.recordId;}}));
    });
  }catch(error){setActivityFeedback('삭제하지 못했습니다. 기존 기록과 작성 중인 글은 그대로입니다. '+(error.message||''));return false;}
  finally{editor.saving=false;if(State.activityRecordEditor===editor)renderActivityPhotos();}
  closeModal('modal-activity-record',true);refreshActivitySurfaces();
  if(!removed){showToast('일정 기록을 삭제했습니다.');return true;}
  const {tripId,recordId}=editor;
  SulsulTravel.UndoDelete.offer({message:'일정 기록을 삭제했습니다.',restore:async()=>{
    if(!await commitTrip(tripId,copy=>{
      copy.activityRecords=copy.activityRecords||{};if(copy.activityRecords[recordId])throw new Error('같은 기록이 이미 있습니다.');
      copy.activityRecords[recordId]=removed;
      // 그사이 새 기록을 쓴 일정의 연결은 바꾸지 않는다.
      (copy.days||[]).forEach(day=>(day.spots||[]).forEach(spot=>{if(spot.id&&spotIds.includes(spot.id)&&!spot.recordId)spot.recordId=recordId;}));
    }))return false;
    refreshActivitySurfaces();return true;
  }});
  return true;
}
function downloadActivityText() {
  rememberActivityText();const editor=State.activityRecordEditor;if(!editor)return;
  downloadTravelFile(`${editor.context.title}\n${editor.context.date} ${editor.context.time}\n\n${editor.draft.text}`,'sulsul-activity.txt','text/plain;charset=utf-8');
}
function refreshActivitySurfaces({rememberJournal=true}={}) {
  if(!getActiveTrip())return true;
  const failed=[];
  const refresh=(name,run)=>{try{run();}catch(error){failed.push(name);console.warn(`[기록 화면 갱신] ${name}`,error);}};
  // 일정 기록 저장으로 하루 회고 입력창을 다시 그리기 전에 미저장 글을 먼저 기억한다.
  if(rememberJournal&&SulsulTravel.JournalTab)refresh('하루 회고 초안',()=>SulsulTravel.JournalTab.rememberDraft());
  refresh('시간표',()=>SulsulTravel.PlanTimeline.render());refresh('큰 계획',()=>SulsulTravel.PlanBlocks.render());refresh('오늘',()=>renderTodayTab());
  if(State.activePlanBlockId)refresh('구간 상세',()=>SulsulTravel.PlanBlocks.renderDetail());
  refresh('여행 기록',()=>SulsulTravel.JournalTab.render());
  refresh('기록 통계',()=>{
    // 작업 화면 첫 렌더와 같은 공통 기록 모델로 센다(빈 항목 제외).
    const summary=SulsulTravel.TravelRecords.summary(getActiveTrip()),element=document.getElementById('stat-ws-diaries');
    if(element)element.textContent=`${summary.count}편 / ${summary.photoCount}장`;
  });
  refresh('누적 통계',()=>SulsulTravel.LifetimeAnalytics.render());
  State.recordSurfaceErrors=failed;
  return failed.length===0;
}
async function generateActivityEssay() {
  const editor=State.activityRecordEditor;if(!editor || editor.aiBusy || editor.loading || editor.saving)return;
  rememberActivityText();if(!editor.draft.text.trim()){setActivityFeedback('AI가 다듬을 글을 먼저 적어 주세요.');return;}
  if(!await saveActivityRecord({quiet:true}))return;
  const trip=State.trips.find(t=>t.id===editor.tripId),sourceText=editor.draft.text;
  editor.aiBusy=true;renderActivityPhotos();
  setActivityFeedback('원문을 저장했습니다. AI 제안을 준비하고 있습니다…');
  try {
    const result=await startAiDraftJob({id:`activity:${editor.recordId}:${Date.now()}`,tripId:trip.id,targetId:editor.recordId,kind:'activity-journal',baseRevision:trip.revision || 0,
      input:{recordId:editor.recordId,sourceText,prompt:`당신은 여행 에세이 편집자입니다. 아래 원문만 자연스러운 1인칭 한국어 1~2문단으로 다듬으세요. 원문에 없는 장소, 사건, 인물, 감정, 금액은 만들지 마세요. 사진을 분석했다고 말하지 마세요.\n원문: ${sourceText}`}});
    if(State.activityRecordEditor===editor)setActivityFeedback(result?.state==='awaiting_review'?'AI 제안을 확인하고 적용해 주세요.':'AI 제안을 만들지 못했습니다. 저장된 원문은 그대로입니다.');
  }catch(_){if(State.activityRecordEditor===editor)setActivityFeedback('AI 연결을 확인해 주세요. 저장된 원문은 그대로입니다.');}
  finally {editor.aiBusy=false;if(State.activityRecordEditor===editor)renderActivityPhotos();}
}
async function applyActivityAiDraft(job) {
  const trip=State.trips.find(t=>t.id===job.tripId),record=trip?.activityRecords?.[job.input.recordId];
  const editor=State.activityRecordEditor;
  if(!record || record.text!==job.input.sourceText || (editor?.recordId===record.id && editor.tripId===trip.id && activityEditorDirty()))return 'conflict';
  const result=await TripRepository.applyDraft({tripId:job.tripId,baseRevision:job.baseRevision,jobId:job.id,mutate:copy=>{
    const entry=copy.activityRecords[job.input.recordId];entry.originalText=entry.originalText || job.input.sourceText;entry.text=job.draft.text;entry.aiDraftAcceptedAt=new Date().toISOString();entry.updatedAt=entry.aiDraftAcceptedAt;
  }});
  if(result.status==='applied'){
    if(editor?.recordId===record.id && editor.tripId===trip.id){const accepted=State.trips.find(t=>t.id===trip.id).activityRecords[record.id];editor.draft.text=accepted.text;editor.savedDraft=JSON.stringify(editor.draft);editor.baseRecord=JSON.stringify(accepted);document.getElementById('activity-record-text').value=accepted.text;document.getElementById('activity-record-original').textContent=accepted.originalText;document.getElementById('activity-record-original-wrap').hidden=false;SulsulTravel.DraftRecovery?.sync('activity');}
  }
  return result.status;
}
function activityArchiveHtml(trip) {
  const records=activityEntries(trip);if(!records.length)return '';
  return `<section class="activity-archive"><h3>일정마다 남긴 순간 <span>${records.length}</span></h3>${records.map((record,index)=>{
    const location=activityLocation(trip,record.id),context=activityRecordContext(record,location);
    const photo=record.photos?.[record.coverIndex || 0];
    return `<button type="button" class="activity-record-card" data-on-click="activityJournal.openArchive" data-index="${Number(index)}">${photo?`<img class="activity-cover" src="${escapeHtml(activityPhotoSource(record,record.coverIndex || 0,true))}" alt="일정 대표사진" loading="lazy">`:''}<span class="activity-record-copy"><small>${escapeHtml(context.date)} · ${escapeHtml(context.time)}${location?'':' · 일정 변경 전 기록'}</small><strong>${escapeHtml(context.title)}</strong><span>${escapeHtml(record.text || '사진으로 남긴 순간')}</span></span></button>`;
  }).join('')}</section>`;
}
function activityReportHtml(trip) {
  const records=activityEntries(trip);if(!records.length)return '';
  return `<section class="activity-report"><h2>일정별 여행 기록 · ${records.length}편</h2>${records.map(record=>{
    const location=activityLocation(trip,record.id),context=activityRecordContext(record,location);
    return `<article><h3>${escapeHtml(context.title)}</h3><p>${escapeHtml([context.date,context.time,context.city,location?(location.spot.completed?'방문 완료':'완료 전 기록'):'일정 변경 전 기록'].filter(Boolean).join(' · '))}</p><p class="activity-report-text">${escapeHtml(record.text)}</p>${record.originalText?`<p class="activity-report-text">AI 다듬기 전 원문: ${escapeHtml(record.originalText)}</p>`:''}<div class="activity-report-photos">${(record.photos || []).map(p=>`<img src="${escapeHtml(SulsulTravel.TripTransfer.safePhoto(p))}" alt="일정 기록 사진">`).join('')}</div></article>`;
  }).join('')}</section>`;
}
if(typeof window!=='undefined'){
  window.SulsulTravel=window.SulsulTravel || {};
  window.SulsulTravel.ActivityJournal=Object.freeze({
    entries:activityEntries,
    location:activityLocation,
    cardHtml:activityCardHtml,
    archiveHtml:activityArchiveHtml,
    reportHtml:activityReportHtml,
    open:openActivityJournal,
    openArchive:openArchivedActivityRecord,
    save:saveActivityRecord,
    remove:deleteActivityRecord,
    closeViewer:closeActivityPhotoViewer
  });
  // 앱이 꺼졌을 때 되살릴 글(v2.8.2)
  window.SulsulTravel.DraftRecovery?.define('activity',{modal:'modal-activity-record',label:'일정 기록',
    read:()=>{
      const editor=State.activityRecordEditor;if(!editor)return null;rememberActivityText();
      if(!editor.draft.text.trim()||!activityEditorDirty())return null;
      return {tripId:editor.tripId,recordId:editor.recordId,spotId:editor.sourceSpot?.id || '',text:editor.draft.text,photoCount:editor.draft.photos.length};
    },
    restore:data=>{
      const trip=State.trips.find(item=>item.id===data.tripId);if(!trip)return false;
      const archived=activityEntries(trip).findIndex(record=>record.id===data.recordId);
      let dayIndex=-1,spotIndex=-1;(trip.days || []).forEach((day,di)=>(day.spots || []).forEach((spot,si)=>{if(spotIndex<0&&(spot.recordId===data.recordId||(data.spotId&&spot.id===data.spotId))){dayIndex=di;spotIndex=si;}}));
      if(archived<0&&spotIndex<0)return false;
      openTripWorkspace(trip.id);switchTab('journal');
      if(archived>=0)openArchivedActivityRecord(archived);else openActivityJournal(dayIndex,spotIndex);
      document.getElementById('activity-record-text').value=data.text;rememberActivityText();return true;
    }});
  window.SulsulTravel.ModalRules?.define('modal-activity-record',{
    busy:()=>State.activityRecordEditor?.saving&&'일정 기록 저장을 마친 뒤 닫아 주세요.',
    dirty:()=>activityEditorDirty(),
    closeViewer:window.SulsulTravel.ModalRules.viewer('activity-record-viewer',()=>closeActivityPhotoViewer()),
    onClosed:()=>{
      closeActivityPhotoViewer();State.activityRecordEditor=null;
      if(!window.SulsulTravel.MobileNavigation?.active&&!State.handlingActivityPop&&history.state?.stActivitySheet)history.back();
    }
  });
  if(window.SulsulTravel.UiActions)window.SulsulTravel.UiActions.define('activityJournal',{
    open:(el,ev)=>openActivityJournal(Number(el.dataset.day),Number(el.dataset.spot),ev),
    openArchive:el=>openArchivedActivityRecord(Number(el.dataset.index)),
    viewPhoto:el=>viewActivityPhoto(Number(el.dataset.index)),
    setCover:el=>setActivityCover(Number(el.dataset.index)),
    removePhoto:el=>removeActivityPhoto(Number(el.dataset.index)),
    closeViewer:()=>closeActivityPhotoViewer(),
    addPhotoClick:()=>document.getElementById('activity-photo-input')?.click(),
    addPhotos:(_,ev)=>addActivityPhotos(ev),
    rememberText:()=>rememberActivityText(),
    aiEssay:()=>generateActivityEssay(),
    downloadText:()=>downloadActivityText(),
    save:()=>saveActivityRecord(),
    remove:()=>deleteActivityRecord()
  });
}
