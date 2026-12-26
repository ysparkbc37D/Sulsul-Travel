/* PDF와 기록 화면에서 동일한 원문/승인문·사진 선택 및 파일 내보내기를 사용한다. */
(function (root) {
  'use strict';
  const story = root.SulsulTravel?.TravelStory || (typeof require === 'function' ? require('../domain/travel-story.js') : null);
  const mounts = new WeakMap();
  function filename(title,extension) {
    return `${String(title || '여행').replace(/[<>:"/\\|?*\u0000-\u001f]/g,'_').trim().slice(0,80) || '여행'}_여행이야기.${extension}`;
  }
  function prepareExport(tripOrModel,format = 'markdown',selection = {}) {
    if (!story) throw new Error('여행 이야기 모듈을 먼저 불러와 주세요.');
    const model = tripOrModel?.schemaVersion === 1 && Array.isArray(tripOrModel.timeline) && tripOrModel.manifest ? tripOrModel : story.build(tripOrModel,selection);
    const markdown = format === 'markdown' || format === 'md';
    return {content:markdown ? story.toMarkdown(model) : story.toText(model),filename:filename(model.cover.title,markdown ? 'md' : 'txt'),mimeType:markdown ? 'text/markdown;charset=utf-8' : 'text/plain;charset=utf-8',model};
  }
  function download(tripOrModel,format = 'markdown',selection = {},environment = root) {
    const result = prepareExport(tripOrModel,format,selection);
    if (!environment.document || !environment.URL?.createObjectURL || !environment.Blob) throw new Error('이 화면에서 파일 다운로드를 사용할 수 없습니다.');
    const blob = new environment.Blob([result.content],{type:result.mimeType});
    const url = environment.URL.createObjectURL(blob);
    const anchor = environment.document.createElement('a');
    anchor.href=url;anchor.download=result.filename;
    try { environment.document.body.appendChild(anchor);anchor.click(); }
    finally {
      anchor.remove();
      // 브라우저가 링크를 읽은 다음 Blob URL을 해제한다.
      environment.setTimeout(() => environment.URL.revokeObjectURL(url),1000);
    }
    return result;
  }
  // 에세이는 고를 때만 들어간다. 비공개로 표시한 글인지 함께 보인다.
  function essayPickHtml(essays, selection) {
    if (!essays.length) return '';
    const chosen = new Set(selection.essayIds || []);
    return `<fieldset class="travel-story-essay-pick"><legend>함께 넣을 에세이</legend>${essays.map(essay => `<label><input type="checkbox" data-story-essay="${story.escapeHtml(essay.id)}"${chosen.has(String(essay.id)) ? ' checked' : ''}><span>${story.escapeHtml(essay.title)}<small>${story.escapeHtml([essay.date,essay.visibility === 'private' ? '비공개로 표시한 글' : ''].filter(Boolean).join(' · '))}</small></span></label>`).join('')}</fieldset>`;
  }
  function controlsHtml(selection = {}, essays = []) {
    const approved = selection.textMode === 'approved';
    return `<div class="travel-story-controls"><label class="travel-story-mode">출력할 글 <select class="ui-field" data-story-text-mode aria-label="여행 이야기 원문 또는 승인문 선택"><option value="original"${approved ? '' : ' selected'}>내가 쓴 원문</option><option value="approved"${approved ? ' selected' : ''}>내가 승인한 AI 문장 먼저</option></select></label><label class="ui-check"><input type="checkbox" data-story-photos${selection.includePhotos === false ? '' : ' checked'}> <span>사진 포함</span></label>${essayPickHtml(essays,selection)}<div class="ui-pair"><button type="button" class="ui-btn" data-story-download="markdown">블로그용 파일(.md)</button><button type="button" class="ui-btn" data-story-download="text">글만 저장(.txt)</button></div><p class="ui-note" data-story-feedback role="status" aria-live="polite">승인문이 없는 기록은 원문으로 출력합니다.</p></div>`;
  }
  function mountControls(container,tripOrGetter,options = {}) {
    if (!container) return null;
    mounts.get(container)?.destroy();
    const getTrip = typeof tripOrGetter === 'function' ? tripOrGetter : () => tripOrGetter;
    const essaysOf = () => typeof options.essays === 'function' ? options.essays(getTrip() || {}) : [];
    const essays = essaysOf(), known = new Set(essays.map(essay => String(essay.id)));
    let selection = {textMode:options.textMode === 'approved' ? 'approved' : 'original',includePhotos:options.includePhotos !== false,essayIds:(options.essayIds || []).filter(id => known.has(String(id)))};
    container.innerHTML=controlsHtml(selection,essays);
    const buildOptions = () => ({...selection,photoSource:options.photoSource,essays:essaysOf()});
    const getModel = () => story.build(getTrip() || {},buildOptions());
    const feedback = message => { const target=container.querySelector('[data-story-feedback]');if(target)target.textContent=message; };
    const onChange = event => {
      if (!event.target?.matches?.('[data-story-text-mode], [data-story-photos], [data-story-essay]')) return;
      const essayChanged = event.target.matches('[data-story-essay]');
      selection={textMode:container.querySelector('[data-story-text-mode]')?.value === 'approved' ? 'approved' : 'original',includePhotos:!!container.querySelector('[data-story-photos]')?.checked,
        essayIds:Array.from(container.querySelectorAll?.('[data-story-essay]') || []).filter(input => input.checked).map(input => input.dataset.storyEssay)};
      if (typeof options.onChange === 'function') options.onChange(getModel(),{...selection});
      if (essayChanged) feedback(selection.essayIds.length ? `에세이 ${selection.essayIds.length}편을 지출 부록 앞에 넣습니다.` : '에세이를 넣지 않습니다.');
      else feedback(selection.textMode === 'approved' ? '사용자가 승인한 AI 문장만 선택합니다. 승인문이 없는 기록은 원문으로 출력합니다.' : '직접 남긴 원문을 출력합니다.');
    };
    const onClick = event => {
      const button = event.target?.closest?.('[data-story-download]');
      if (!button || !container.contains(button)) return;
      try {
        const result = download(getModel(),button.getAttribute('data-story-download'));
        feedback(`${result.filename} 파일을 저장했습니다.`);
        if (typeof options.onDownload === 'function') options.onDownload(result);
      } catch(error) { feedback(error.message || '파일을 만들지 못했습니다. 다시 시도해 주세요.'); }
    };
    container.addEventListener('change',onChange);container.addEventListener('click',onClick);
    const control = {getModel,getSelection:() => ({...selection}),destroy:() => {container.removeEventListener('change',onChange);container.removeEventListener('click',onClick);mounts.delete(container);}};
    mounts.set(container,control);
    return control;
  }
  const api = {mountControls,mount:mountControls,controlsHtml,prepareExport,download};
  root.SulsulTravel=root.SulsulTravel || {};
  root.SulsulTravel.TravelStoryUI=api;
  if (typeof module !== 'undefined' && module.exports) module.exports=api;
})(typeof window !== 'undefined' ? window : globalThis);
