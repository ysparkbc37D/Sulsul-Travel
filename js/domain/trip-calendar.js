/* 일정을 달력 파일(.ics, RFC 5545)로 만든다 (v2.8.6, SulsulTravel.TripCalendar). DOM과 저장소에 의존하지 않는다.
 * 알림은 넣지 않는다. 휴대폰 달력의 기본 알림에 맡긴다.
 * 시각은 여행지 시각이다. 그대로 적으면 한국에서 넣은 달력이 9시를 한국 9시로 읽으므로, 여행지 시간대를 알면 UTC로 바꿔 적는다.
 *   시간대는 domain/trip-zone.js가 정한다(v2.8.8). 비행처럼 도시를 건너는 일정은 끝나는 곳의 시간대로 끝 시각을 읽는다.
 *   모르면 시간대 없이 적고 화면에 알린다.
 * 같은 일정은 UID가 같아 다시 넣으면 달력이 새로 만들지 않고 고친다. */
(function (root) {
  'use strict';
  const T = root.SulsulTravel = root.SulsulTravel || {};
  const line = value => String(value ?? '').replace(/\s+/g, ' ').trim();
  const zoning = () => T.TripZone;

  const escapeText = value => String(value ?? '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r\n|\r|\n/g, '\\n');
  // 한 줄은 75바이트를 넘지 않아야 한다. 한글이 가운데서 잘리지 않게 글자 단위로 나눈다.
  function fold(text) {
    const encoder = new TextEncoder(), rows = [];
    let row = '', size = 0;
    for (const char of text) {
      const bytes = encoder.encode(char).length;
      if (size + bytes > 75) { rows.push(row); row = ' '; size = 1; }
      row += char;
      size += bytes;
    }
    return [...rows, row].join('\r\n');
  }
  const stamp = at => new Date(at).toISOString().replace(/[-:]|\.\d{3}/g, '');
  const local = at => stamp(at).replace('Z', '');
  const dateOnly = at => stamp(at).slice(0, 8);

  /* 옵션: zones 여행지 시간대를 쓸지(기본 참), untimed 시각이 없는 일정도 하루 종일로 넣을지(기본 참), notes 메모·팁도 넣을지(기본 거짓).
   * 결과: {text, events:[{dayIndex, date, time, title, zone}], undated 날짜가 없어 뺀 일정 수, unknown 시간대를 모르는 일정 수, untimed 시각이 없는 일정 수} */
  function build(trip, { zones = true, untimed = true, notes = false, now = Date.now() } = {}) {
    const events = [], blocks = [], count = { undated: 0, unknown: 0, untimed: 0 };
    const sequence = Number.isSafeInteger(trip?.planRevision) ? trip.planRevision : 0;
    (Array.isArray(trip?.days) ? trip.days : []).forEach((day, dayIndex) => {
      const date = T.TripDates.iso(day.date), base = date ? Date.parse(`${date}T00:00:00Z`) : NaN;
      for (const spot of (day.spots || []).filter(item => T.LiveItinerary.active(item))) {
        if (!date) { count.undated += 1; continue; }
        const at = T.ScheduleOverlap.range(spot), title = line(spot.title || spot.name) || '이름 없는 일정';
        if (!at) { count.untimed += 1; if (!untimed) continue; }
        const zone = at && zones ? zoning().zoneFor(trip, day, spot) : '', span = zone ? zoning().span(trip, day, spot, at) : null;
        if (at && zones && !zone) count.unknown += 1;
        const time = at ? [`DTSTART:${span ? stamp(span.start) : local(base + at.start * 60000)}`, at.end === null ? '' : `DTEND:${span ? stamp(span.end) : local(base + at.end * 60000)}`]
          : [`DTSTART;VALUE=DATE:${dateOnly(base)}`, `DTEND;VALUE=DATE:${dateOnly(base + 86400000)}`, 'TRANSP:TRANSPARENT'];
        const place = line(spot.address) || line(spot.city || day.city || day.loc), note = notes ? T.TripText.notesOf(spot).join('\n') : '';
        blocks.push(['BEGIN:VEVENT', `UID:${escapeText(`${trip.id}-${spot.id}`)}@sulsul-travel`, `DTSTAMP:${stamp(now)}`, `SEQUENCE:${sequence}`, ...time,
          `SUMMARY:${escapeText(title)}`, place ? `LOCATION:${escapeText(place)}` : '', note ? `DESCRIPTION:${escapeText(note)}` : '', 'END:VEVENT']);
        events.push({ dayIndex, date, time: at ? line(spot.time) : '', title, zone });
      }
    });
    const rows = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Sulsul Travel//Itinerary//KO', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
      `X-WR-CALNAME:${escapeText(line(trip?.title) || '여행')}`, ...blocks.flat(), 'END:VCALENDAR'].filter(Boolean);
    return { text: `${rows.map(fold).join('\r\n')}\r\n`, events, ...count };
  }

  const api = Object.freeze({ build });
  T.TripCalendar = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
