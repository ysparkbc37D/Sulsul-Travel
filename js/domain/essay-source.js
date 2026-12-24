/* 여행 기록에서 에세이에 담을 글과 사진을 고르고 엮는다 (v2.8.5). DOM과 저장소에 의존하지 않고 원래 기록을 바꾸지 않는다.
 * v2.8.4까지 '에세이로 옮겨 쓰기'는 하루 회고만 옮겨, 순간 기록으로 남긴 날은 본문이 비고 사진이 0장이었다.
 * 기록을 읽는 기준은 공통 기록 모델(TravelRecords)과 같다. 화면에 보이는 글(승인한 AI 문장이 있으면 그 문장)을 옮긴다.
 *
 * 묶음 {key, dayIndex, heading, date, city, title, items}
 * 항목 {id, kind, kindLabel, time, place, text, photoCount, entry} · entry는 화면이 사진을 풀 때 쓰는 원본 항목이다. 고치지 않는다. */
(function (root) {
  'use strict';
  const T = root.SulsulTravel = root.SulsulTravel || {};
  const line = value => String(value ?? '').replace(/\s+/g, ' ').trim();
  const body = value => String(value ?? '').replace(/\r\n/g, '\n').trim();
  const photoKey = (item, index) => `${item.id}#${index}`;

  function itemOf(record) {
    const link = record.entry.activityLink, context = record.entry.context;
    return {
      id: record.sourceId, kind: record.kind, kindLabel: T.TravelRecords.KIND_LABELS[record.kind],
      time: record.time || record.scheduledTime || '', place: line(context?.title || link?.title || record.location?.title),
      text: body(record.text), photoCount: record.photoCount, entry: record.entry
    };
  }
  // 시각 순서. 하루 회고는 그날의 끝에 둔다. 시각이 없는 기록은 남긴 순서를 지킨다.
  function inOrder(items) {
    const at = item => item.kind === 'reflection' ? '99' : item.time || '98';
    return items.map((item, index) => ({ item, index })).sort((a, b) => at(a.item).localeCompare(at(b.item)) || a.index - b.index).map(({ item }) => item);
  }

  /* 여행의 날마다 옮길 수 있는 기록을 모은다. 옮길 것이 없는 날은 빼고, 일정에 없는 날짜의 기록은 날짜 자리에 끼운다.
   * drafts: {하루 순번: 아직 저장하지 않은 하루 회고 글}. 화면에 보이는 글을 옮기도록 저장한 글보다 먼저 쓴다. */
  function groups(trip, { drafts = {} } = {}) {
    const days = Array.isArray(trip?.days) ? trip.days : [], byKey = new Map();
    const dateText = date => T.TripText.dateText(date);
    const groupOf = (dayIndex, archiveDate) => {
      const key = dayIndex >= 0 ? `day-${dayIndex}` : `date-${archiveDate || 'none'}`;
      if (!byKey.has(key)) {
        const day = days[dayIndex] || {}, date = dayIndex >= 0 ? day.date || '' : archiveDate || '', city = line(day.city || day.loc);
        byKey.set(key, { key, dayIndex, date, city, title: T.TripText.dayTitle(day), items: [],
          heading: [dayIndex >= 0 ? `${Number(day.dayNum) || dayIndex + 1}일차` : '', dateText(date) || (dayIndex >= 0 ? '' : '날짜를 모르는 기록'), city].filter(Boolean).join(' · ') });
      }
      return byKey.get(key);
    };
    const waiting = new Map(Object.entries(drafts).filter(([, text]) => typeof text === 'string').map(([index, text]) => [Number(index), body(text)]));
    for (const record of T.TravelRecords.list(trip || {}, { textMode: 'approved' })) {
      const item = itemOf(record);
      if (item.kind === 'reflection' && waiting.has(record.dayIndex)) { item.text = waiting.get(record.dayIndex); waiting.delete(record.dayIndex); }
      if (item.text || item.photoCount) groupOf(record.dayIndex, record.archiveDate).items.push(item);
    }
    for (const [dayIndex, text] of waiting) {
      if (text && days[dayIndex]) groupOf(dayIndex).items.push({ id: `reflection:draft-${dayIndex}`, kind: 'reflection', kindLabel: T.TravelRecords.KIND_LABELS.reflection, time: '', place: '', text, photoCount: 0, entry: { photos: [] } });
    }
    const list = [...byKey.values()].map(group => ({ ...group, items: inOrder(group.items) }));
    const planned = list.filter(group => group.dayIndex >= 0).sort((a, b) => a.dayIndex - b.dayIndex);
    for (const group of list.filter(item => item.dayIndex < 0).sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999'))) {
      const at = group.date ? planned.findIndex(other => other.date && other.date > group.date) : -1;
      planned.splice(at < 0 ? planned.length : at, 0, group);
    }
    return planned;
  }

  /* 고른 기록을 글 하나로 엮는다. 여러 날이면 날마다 날짜와 도시를 앞에 적는다.
   * texts: 고른 항목의 id 모음, photos: photoKey 모음, labels: 시각과 장소를 적을지.
   * 결과: {text, texts 고른 글 수, photos [{entry, index}], firstLine 첫 글의 첫 줄, day 초안의 날짜·도시·제목} */
  function compose(trip, list, { texts = new Set(), photos = new Set(), labels = true } = {}) {
    const chosen = list.map(group => ({ group,
      items: group.items.filter(item => item.text && texts.has(item.id)),
      photos: group.items.flatMap(item => Array.from({ length: item.photoCount }, (_, index) => index).filter(index => photos.has(photoKey(item, index))).map(index => ({ entry: item.entry, index })))
    })).filter(day => day.items.length || day.photos.length);
    const written = chosen.filter(day => day.items.length);
    const blocks = written.flatMap(({ group, items }) => [
      ...(written.length > 1 ? [[T.TripText.dateText(group.date), group.city].filter(Boolean).join(' ')].filter(Boolean) : []),
      ...items.map(item => [labels ? [item.time, item.place].filter(Boolean).join(' ') : '', item.text].filter(Boolean).join('\n'))
    ]);
    const first = chosen[0]?.group, cities = [...new Set(chosen.map(({ group }) => group.city))];
    return {
      text: blocks.join('\n\n'), texts: written.reduce((sum, day) => sum + day.items.length, 0),
      photos: chosen.flatMap(day => day.photos),
      firstLine: (written[0]?.items[0].text || '').split('\n').find(value => value.trim())?.trim() || '',
      // 여러 날을 담으면 그 여행의 이름을 제목으로 삼고, 도시가 하나일 때만 지역을 잇는다.
      day: first ? { date: first.date, city: cities.length === 1 ? cities[0] : '', title: chosen.length > 1 ? line(trip?.title) : first.title } : null
    };
  }

  const api = Object.freeze({ groups, compose, photoKey });
  T.EssaySource = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
