import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const VoucherParser = createRequire(import.meta.url)('../js/domain/voucher-parser.js');

test('VoucherParser API와 KIND_META는 고정되어 있고 항공편 바우처(편명·노선·날짜·시각·PNR)를 정확히 파싱한다', () => {
  assert.equal(Object.isFrozen(VoucherParser), true);
  assert.equal(Object.isFrozen(VoucherParser.KIND_META), true);

  const raw = '대한항공 항공권 확인서\nKE703 ICN -> NRT\n2030-05-01 09:00 ~ 11:20\n예약번호: ABC123';
  const items = VoucherParser.parseText(raw);
  assert.equal(items.length, 1);
  assert.equal(items[0].kind, 'flight');
  assert.equal(items[0].spotKind, 'transit');
  assert.equal(items[0].date, '2030-05-01');
  assert.equal(items[0].time, '09:00 ~ 11:20');
  assert.equal(items[0].confirmationCode, 'ABC123');
  assert.match(items[0].title, /KE703/);
  assert.match(items[0].title, /ICN → NRT/);
});

test('숙소 바우처(체크인·체크아웃·영문 날짜·확인번호)와 복수 바우처 구분을 처리한다', () => {
  const raw = [
    'Hotel: Shinjuku Grand Hotel',
    'Check-in: 02 May 2030 15:00',
    'Check-out: 04 May 2030',
    'Confirmation: HTL9988',
    '',
    '---',
    '',
    '노선: 도쿄 -> 교토 신칸센',
    '2030년 5월 4일 10:30',
    '예약번호: JR7741'
  ].join('\n');

  const items = VoucherParser.parseText(raw);
  assert.equal(items.length, 2);
  assert.equal(items[0].kind, 'lodging');
  assert.equal(items[0].spotKind, 'lodging');
  assert.equal(items[0].date, '2030-05-02');
  assert.equal(items[0].endDate, '2030-05-04');
  assert.equal(items[0].confirmationCode, 'HTL9988');
  assert.match(items[0].title, /Shinjuku Grand Hotel 체크인/);

  assert.equal(items[1].kind, 'train');
  assert.equal(items[1].date, '2030-05-04');
  assert.equal(items[1].time, '10:30');
  assert.equal(items[1].confirmationCode, 'JR7741');
});

test('한 줄로 이어 적은 확인서에서 이름과 들어가는 시각만 뽑는다 (v3.0.1)', () => {
  // 창의 보기 글 그대로다. 예전에는 줄 전체가 일정 이름이 되고 시각이 '15:00 ~ 11:00'으로 적혔다.
  const [flight, hotel, tour] = VoucherParser.parseText('KE703 ICN -> NRT 2030-05-01 09:00 ~ 11:20 예약번호: ABC123\n\n신주쿠 그랜드 호텔 체크인 2030-05-01 15:00 체크아웃 2030-05-03 11:00 예약번호 H-991\n\n가상 시티 투어 2030-05-02 10:00');
  assert.equal(flight.time, '09:00 ~ 11:20');
  assert.deepEqual([hotel.title, hotel.date, hotel.endDate, hotel.time], ['신주쿠 그랜드 호텔 체크인', '2030-05-01', '2030-05-03', '15:00']);
  assert.match(hotel.memo, /체크아웃: 2030-05-03 11:00/);
  assert.deepEqual([tour.title, tour.time], ['가상 시티 투어', '10:00']);
});

test('mapToTripDays는 날짜 일치 일차를 찾고 기간 밖 날짜는 Day 1로 안전하게 폴백하며 원본을 변형하지 않는다', () => {
  const trip = {
    startDate: '2030-05-01',
    days: [
      { id: 'd1', date: '2030-05-01', city: '도쿄', spots: [] },
      { id: 'd2', date: '2030-05-02', city: '도쿄', spots: [] },
      { id: 'd3', date: '2030-05-03', city: '교토', spots: [] }
    ]
  };
  const before = JSON.stringify(trip);
  const items = VoucherParser.parseText('KE703 ICN -> NRT 2030-05-02 09:00\n\n투어명: 시부야 스카이 2030-05-10 18:00');
  const mapped = VoucherParser.mapToTripDays(items, trip);
  assert.equal(JSON.stringify(trip), before);
  assert.equal(mapped[0].dayIndex, 1);
  assert.equal(mapped[0].matchedByDate, true);
  assert.equal(mapped[1].dayIndex, 0);
  assert.equal(mapped[1].matchedByDate, false);
});

test('HTML 태그가 포함된 입력을 안전하게 정제하고 buildSpotFromVoucher가 고정(fixed: true) 일정을 만든다', () => {
  const items = VoucherParser.parseText('호텔명: <script>alert(1)</script>명동 스테이 호텔\n2030-05-01 15:00');
  assert.equal(items.length, 1);
  assert.equal(items[0].title.includes('<script>'), false);
  const spot = VoucherParser.buildSpotFromVoucher(items[0]);
  assert.equal(spot.fixed, true);
  assert.equal(spot.kind, 'lodging');
  assert.equal(spot.source, 'voucher');
  assert.equal(spot.title.includes('<'), false);
});

test('오후·AM/PM·한국어 시각을 24시간으로 읽고, 애매한 시각과 예약 아닌 대화는 짐작하거나 자동 선택하지 않는다 (v3.0.3)', () => {
  const [hotelPm, hotelKo, dinner] = VoucherParser.parseText([
    'Hotel: Harbor Inn\nCheck-in: 02 May 2030 3:00 PM\nConfirmation: PM1234',
    '숙소명: 바다 스테이 호텔\n2030-05-03 오후 3:00',
    '상품명: 저녁 크루즈 예약\n2030-05-04 저녁 7시 30분'
  ].join('\n\n'));
  assert.equal(hotelPm.time, '15:00');
  assert.equal(hotelPm.timeMissing, false);
  assert.equal(hotelKo.time, '15:00');
  assert.equal(dinner.time, '19:30');

  const [midnight] = VoucherParser.parseText('예약 투어 2030-05-05 오전 12시 반');
  assert.equal(midnight.time, '00:30');
  assert.equal(midnight.timeMissing, false);

  const [vague] = VoucherParser.parseText('투어 예약 2030-05-06 7시');
  assert.equal(vague.timeMissing, true);

  const [chat] = VoucherParser.parseText('내일 저녁 7시에 만나요');
  assert.equal(chat.unsure, true);
  assert.equal(chat.selected, false);
});
