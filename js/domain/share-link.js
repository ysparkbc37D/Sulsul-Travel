/* 여행 사본을 주소에 담고 꺼낸다 (v2.8.4). DOM과 저장소에 의존하지 않는다. LZString과 CompressionStream은 부를 때 찾는다.
 * 주소는 두 가지다.
 *  - 예전 형식: LZString. 짧은 여행은 그대로 이 형식을 쓴다. 옛 버전과 옛 브라우저도 계속 열 수 있다.
 *  - 줄인 형식: 'Z.' + deflate + '.e'. 예전 형식으로 한도를 넘는 여행에만 쓴다. 길이가 절반쯤 된다.
 *    'Z'로 시작하면 옛 버전의 LZString은 빈 글로 읽어, 영어 오류 대신 '링크가 잘렸거나 손상되었습니다'를 보인다.
 *    끝의 '.e'가 없으면 메신저가 주소를 자른 것이고, 압축에 든 검사값이 중간이 바뀐 주소를 찾아낸다.
 * 빈 칸(빈 글·없음·거짓)은 일정과 하루에서만 뺀다. 여행의 목록 칸은 다른 화면이 있다고 보고 쓰므로 그대로 둔다.
 * 앱이 넣어 준 준비 목록을 고치지 않았으면 목록 대신 표시(starterList)만 싣는다(v3.0.3). 받는 쪽이 같은 목록을 만든다. 380자쯤 줄어
 * 예시 일정을 채운 3~5일 여행도 메모를 빼면 링크에 든다. 표시를 모르는 옛 버전은 준비 목록이 빈 여행으로 연다. */
(function (root) {
  'use strict';
  const T = root.SulsulTravel = root.SulsulTravel || {};
  const HEAD = 'Z.', TAIL = '.e';
  const MAX_PACKED = 250000;           // 받는 쪽이 읽어 볼 주소 길이
  const MAX_SOURCE = 100000;           // 이보다 큰 자료는 어떻게 줄여도 링크 한도에 들지 않는다. 압축하느라 화면을 멈추지 않는다.
  const MAX_OUTPUT = 20 * 1024 * 1024; // 풀었을 때의 한도(여행 파일과 같다)
  const NOTE_FIELDS = ['desc', 'description', 'memo', 'tip'];
  const PRIVATE_NOTES = [...NOTE_FIELDS, 'notes', 'risk', 'bookingNote']; // 거점 카드의 위험·예약 메모까지
  const BROKEN = '링크가 잘렸거나 손상되었습니다. 여행 파일을 요청해 주세요.';

  const blank = value => value === '' || value === null || value === undefined || value === false;
  const dropBlank = (value, extra = []) => Object.fromEntries(Object.entries(value).filter(([key, item]) => !blank(item) && !extra.includes(key)));
  const without = (value, names) => Object.fromEntries(Object.entries(value).filter(([key]) => !names.includes(key)));
  const mapValues = (value, change) => Object.fromEntries(Object.entries(value || {}).map(([key, item]) => [key, change(item)]));
  // 돌려보내는 사본에 적은 '고친 칸'에서도 메모 칸을 뺀다. 담지 않은 메모를 고쳤다고 적으면 받는 쪽이 헷갈린다.
  function briefTrail(trail) {
    const strip = group => Object.fromEntries(Object.entries(mapValues(group, item => without(item, PRIVATE_NOTES))).filter(([, item]) => Object.keys(item).length));
    const { spots, blocks, ...rest } = trail, left = { spots: strip(spots), blocks: strip(blocks) };
    return { ...rest, ...Object.fromEntries(Object.entries(left).filter(([, group]) => Object.keys(group).length)) };
  }
  /* brief: 적어 둔 글을 모두 뺀다. 일정의 설명·메모·팁, 거점 카드의 위험·예약 메모, 지출 메모까지다(v2.8.8). 시간·장소·날짜·숙소는 남는다.
   * v2.8.7까지는 일정의 글만 빼서, '메모를 뺀 링크'에 거점 카드 메모와 지출 메모가 그대로 갔다. */
  function slim(payload, { brief = false } = {}) {
    const trip = payload.trip, days = (trip.days || []).map(day => ({ ...dropBlank(day), spots: (day.spots || []).map(spot => dropBlank(spot, brief ? NOTE_FIELDS : [])) }));
    if (!brief) return { ...payload, trip: { ...trip, days } };
    // 받는 쪽이 빈 메모를 '지웠다'로 읽지 않게 뺐다고 적는다(v2.8.7).
    return { ...payload, brief: true, ...(payload.trail ? { trail: briefTrail(payload.trail) } : {}), trip: { ...trip, days,
      ...(trip.planBlockMeta ? { planBlockMeta: mapValues(trip.planBlockMeta, meta => without(meta, PRIVATE_NOTES)) } : {}),
      ...(trip.expenses ? { expenses: trip.expenses.map(expense => without(expense, PRIVATE_NOTES)) } : {}) } };
  }

  const LIST_KEYS = ['text', 'urgent', 'checked'];
  const starterList = trip => (T.TripStarter?.checklist(trip) || []).map(item => ({ ...item, checked: false }));
  function untouchedList(trip) {
    const list = trip.checklist, made = starterList(trip);
    return Array.isArray(list) && made.length > 0 && list.length === made.length
      && made.every((item, index) => list[index]?.text === item.text && !!list[index].urgent === !!item.urgent && !list[index].checked && Object.keys(list[index]).every(key => LIST_KEYS.includes(key)));
  }
  const dropList = payload => untouchedList(payload.trip) ? { ...payload, starterList: true, trip: { ...payload.trip, checklist: [] } } : payload;
  function restoreList(text) {
    if (!text.includes('"starterList":true')) return text;
    const { starterList: marked, ...payload } = JSON.parse(text);
    return JSON.stringify(marked === true && payload.trip ? { ...payload, trip: { ...payload.trip, checklist: starterList(payload.trip) } } : payload);
  }

  const supported = () => typeof root.CompressionStream === 'function' && typeof root.DecompressionStream === 'function';
  function toBase64Url(bytes) {
    let binary = '';
    for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  const fromBase64Url = text => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), char => char.charCodeAt(0));
  // 스트림에 바이트를 흘려보내고 나온 것을 모은다. 한도를 넘으면 멈춘다.
  async function pipe(stream, bytes, limit) {
    const writer = stream.writable.getWriter();
    const written = writer.write(bytes).then(() => writer.close());
    written.catch(() => {}); // 읽는 쪽에서 같은 오류를 받는다
    const reader = stream.readable.getReader(), parts = [];
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > limit) { reader.cancel().catch(() => {}); throw new Error('링크에 담긴 내용이 너무 큽니다. 여행 파일로 전달받아 주세요.'); }
      parts.push(value);
    }
    const all = new Uint8Array(size);
    parts.reduce((offset, part) => { all.set(part, offset); return offset + part.length; }, 0);
    return all;
  }

  const legacy = text => root.LZString.compressToEncodedURIComponent(text);
  /* 여행 사본을 주소에 넣을 글로 바꾼다. room은 주소의 앞부분을 뺀 남은 자리다.
   * 결과: {packed, fits}. 자료가 너무 커서 해 보지 않았으면 packed가 빈 글이다. */
  async function pack(payload, room, options = {}) {
    const text = JSON.stringify(dropList(slim(payload, options)));
    if (text.length > MAX_SOURCE) return { packed: '', fits: false };
    const old = legacy(text);
    if (old.length <= room || !supported()) return { packed: old, fits: old.length <= room };
    const packed = HEAD + toBase64Url(await pipe(new root.CompressionStream('deflate'), new TextEncoder().encode(text), MAX_OUTPUT)) + TAIL;
    return { packed, fits: packed.length <= room };
  }

  // 주소에서 꺼낸 글을 여행 사본의 JSON으로 되돌린다. 세 형식(줄인 것·LZString·초기 base64)을 모두 읽는다.
  async function unpack(packed) {
    if (packed.length > MAX_PACKED) throw new Error('링크가 너무 큽니다. 여행 파일로 전달받아 주세요.');
    if (packed.startsWith(HEAD)) {
      if (!packed.endsWith(TAIL) || packed.length <= HEAD.length + TAIL.length) throw new Error(BROKEN);
      if (!supported()) throw new Error('이 브라우저는 짧게 줄인 링크를 열지 못합니다. 브라우저를 업데이트하거나 여행 파일을 요청해 주세요.');
      let bytes;
      try { bytes = fromBase64Url(packed.slice(HEAD.length, -TAIL.length)); } catch (_) { throw new Error(BROKEN); }
      try { return restoreList(new TextDecoder('utf-8', { fatal: true }).decode(await pipe(new root.DecompressionStream('deflate'), bytes, MAX_OUTPUT))); }
      catch (error) { throw /너무 큽니다/.test(error?.message || '') ? error : new Error(BROKEN); }
    }
    let json = root.LZString.decompressFromEncodedURIComponent(packed);
    if (!json) { try { json = decodeURIComponent(escape(atob(decodeURIComponent(packed)))); } catch (_) {} }
    if (!json) throw new Error(BROKEN);
    try { return restoreList(json); } catch (_) { throw new Error(BROKEN); }
  }

  const api = Object.freeze({ pack, unpack, slim, supported });
  T.ShareLink = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
