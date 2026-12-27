/* 일정을 글로 만들기(domain/trip-text.js)와 여행 사본 링크 담기·꺼내기(domain/share-link.js), v2.8.4 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
globalThis.LZString=require('../vendor/lz-string/lz-string.min.js');
require('../js/domain/trip-adapter.js');require('../js/domain/trip-dates.js');require('../js/domain/live-itinerary.js');require('../js/domain/country-catalog.js');require('../js/domain/place-coords.js');require('../js/domain/trip-cities.js');require('../js/domain/trip-zone.js');require('../js/domain/trip-starter.js');
const transfer=require('../js/domain/trip-transfer.js'),text=require('../js/domain/trip-text.js'),link=require('../js/domain/share-link.js');
const NOTES=['오전 일찍 가면 줄이 짧고 사진 찍기 좋은 시간대입니다.','현지인이 많이 찾는 식당으로 대표 메뉴를 함께 나눠 먹기 좋습니다.','해 질 무렵에 도착하면 야경까지 이어서 볼 수 있습니다.'];
const trip=(days=2,perDay=3,extra={})=>({id:'trip_1700000000000',title:'가상 오사카',startDate:'2030-08-01',endDate:`2030-08-${String(days).padStart(2,'0')}`,durationDays:days,countries:['일본'],cities:['오사카'],currency:'JPY',timeZone:'Asia/Bangkok',
  days:Array.from({length:days},(_,d)=>({id:`d${d}`,dayNum:d+1,date:`2030-08-${String(d+1).padStart(2,'0')}`,city:'오사카',title:`${d+1}일차 시내 둘러보기`,planBlockId:'b1',
    spots:Array.from({length:perDay},(_,s)=>({id:`spot_ai_1700000000000_${d+1}_${s}`,time:`${String(9+s).padStart(2,'0')}:00`,title:`가상 장소 ${d+1}-${s+1}`,cat:'tour',desc:`${NOTES[(d+s)%3]} ${d*7+s}`,tip:`가상 팁 ${d}-${s}`,cost:1200+s,completed:false,fixed:false,recordId:null}))})),
  planBlockMeta:{b1:{title:'난바',lodging:'가상 호텔 1203호'}},checklist:[],expenses:[],journals:{},...extra});

test('하루 글에는 날짜·장소·시간만 담고 메모와 비용은 고를 때만 넣는다',()=>{
  const value=trip(),plain=text.build(value,{dayIndex:0});
  assert.equal(plain.text,'[가상 오사카]\n1일차 8월 1일(목) 오사카 · 시내 둘러보기\n09:00 가상 장소 1-1\n10:00 가상 장소 1-2\n11:00 가상 장소 1-3\n\n시각은 현지 기준입니다.');
  assert.deepEqual([plain.spots,plain.left,plain.notes,plain.costs],[3,0,true,true]);
  const memo=text.build(value,{dayIndex:0,memo:true}).text;
  assert.match(memo,/09:00 가상 장소 1-1\n {2}- 오전 일찍 가면[^\n]+\n {2}- 가상 팁 0-0\n10:00/);assert.match(memo,/\n숙소: 가상 호텔 1203호\n/);assert.doesNotMatch(memo,/비용/);
  for(const timeZone of ['Asia/Tokyo','Asia/Seoul','없는/시간대',undefined]) assert.doesNotMatch(text.build({...value,timeZone},{dayIndex:0}).text,/현지 기준/,String(timeZone));
  assert.match(text.build({...value,timeZone:'America/New_York'},{dayIndex:0}).text,/현지 기준/);
  // 만든 여행에는 시간대가 적혀 있지 않다. 도시로 안다(v2.8.8).
  const paris={...value,timeZone:undefined,countries:['프랑스'],days:value.days.map(day=>({...day,city:'파리'}))};assert.match(text.build(paris,{dayIndex:0}).text,/현지 기준/);assert.match(text.build(paris).text,/현지 기준/);
  const cost=text.build(value,{dayIndex:0,cost:true}).text;
  assert.match(cost,/ {2}- 예상 비용 1,200원/);assert.doesNotMatch(cost,/팁|1203호|오전 일찍/);
});

test('지우거나 취소·보류한 일정은 빼고 몇 개인지 알린다',()=>{
  const value=trip(1,6);['removed','cancelled','skipped','deferred'].forEach((key,index)=>{value.days[0].spots[index+1][key]=true;});value.days[0].spots[5].completed=true;
  const {text:result,spots,left}=text.build(value,{dayIndex:0});
  assert.deepEqual([spots,left],[2,4]);assert.match(result,/1-1\n14:00 가상 장소 1-6/);assert.doesNotMatch(result,/1-[2345]/);
});

test('전체 글은 기간과 날마다의 일정을 담고 빈 날과 날짜 없는 날도 읽힌다',()=>{
  const value=trip(3,1);value.days[1].spots=[];
  const whole=text.build(value).text;
  assert.match(whole,/^\[가상 오사카\]\n2030년 8월 1일\(목\) ~ 8월 3일\(토\) · 3일 일정\n\n1일차/);assert.match(whole,/2일차 8월 2일\(금\) 오사카 · 시내 둘러보기\n아직 정한 일정이 없습니다\./);
  const undated=trip(1,1,{startDate:'',endDate:'',timeZone:'Asia/Seoul'});undated.days[0].date='Day 1';undated.days[0].title='오사카 · Day 1';undated.days[0].spots[0].time='';
  assert.equal(text.build(undated).text,'[가상 오사카]\n1일 일정\n\n1일차 오사카\n시간 미정 가상 장소 1-1');
  const overYear=trip(2,1,{startDate:'2030-12-31',endDate:'2031-01-01'});assert.match(text.build(overYear).text,/2030년 12월 31일\(화\) ~ 2031년 1월 1일\(수\)/);
  assert.deepEqual(text.build({title:'빈 여행',days:[]}),{text:'',spots:0,left:0,notes:false,costs:false});
  assert.equal(text.build(value,{dayIndex:9}).text,'');
});

test('줄바꿈이 든 제목과 메모도 한 줄로 담는다',()=>{
  const value=trip(1,1);value.days[0].spots[0].title='가상\n장소';value.days[0].spots[0].desc='첫 줄\n\n둘째 줄';value.days[0].spots[0].memo='첫 줄 둘째 줄';
  assert.match(text.build(value,{dayIndex:0,memo:true}).text,/09:00 가상 장소\n {2}- 첫 줄 둘째 줄\n {2}- 가상 팁/);
});

const room=2000-'https://sulsul-travel.vercel.app/#share='.length;
const roundTrip=async(payload,options)=>{const {packed,fits}=await link.pack(payload,room,options);return {packed,fits,parsed:transfer.parse(await link.unpack(packed))};};

test('짧은 여행은 예전 형식 그대로 담아 옛 버전도 연다',async()=>{
  const payload=transfer.create(trip(1,2),{},'2.8.4'),{packed,fits,parsed}=await roundTrip(payload);
  assert.equal(fits,true);assert.doesNotMatch(packed,/^Z\./);
  assert.equal(JSON.parse(LZString.decompressFromEncodedURIComponent(packed)).shareId,payload.shareId);
  assert.deepEqual(parsed.trip.days[0].spots.map(spot=>spot.title),['가상 장소 1-1','가상 장소 1-2']);
});

test('긴 여행은 줄인 형식으로 담고 빈 칸 말고는 그대로 돌아온다',async()=>{
  const payload=transfer.create(trip(5,6),{},'2.8.4'),{packed,fits,parsed}=await roundTrip(payload);
  assert.match(packed,/^Z\.[\w-]+\.e$/);assert.equal(fits,true);
  assert.ok(LZString.compressToEncodedURIComponent(JSON.stringify(payload)).length>room,'예전 형식으로는 한도를 넘는 여행이다');
  const filled=structuredClone(payload.trip);filled.days.forEach(day=>day.spots.forEach(spot=>{delete spot.completed;delete spot.fixed;delete spot.recordId;}));
  assert.deepEqual(parsed.trip,filled);
});

test('설명·메모·팁을 뺀 링크에는 시간·장소·날짜가 남는다',async()=>{
  const payload=transfer.create(trip(5,8),{},'2.8.4'),{parsed}=await roundTrip(payload,{brief:true});
  assert.equal(parsed.trip.days.length,5);
  assert.deepEqual(Object.keys(parsed.trip.days[0].spots[0]).sort(),['cat','cost','id','time','title']);
  assert.equal(payload.trip.days[0].spots[0].tip,'가상 팁 0-0','원본은 바꾸지 않는다');
});
test('메모를 뺀 링크에는 거점 카드의 위험·예약 메모와 지출 메모도 없다. 숙소와 금액은 남는다',async()=>{
  const source=trip(2,2);source.planBlockMeta={pb:{title:'가상 거점',lodging:'가상 숙소',notes:'객실 비밀번호 9999',risk:'가상 위험',bookingNote:'예약 A1'}};
  source.expenses=[{id:'e',title:'가상 저녁',amount:100,curr:'KRW',krw:100,type:'expense',cat:'meal',date:'2030-01-01',memo:'카드 끝자리 1234',photos:[]}];
  const payload=transfer.create(source,{finances:true},'2.8.8'),{parsed}=await roundTrip(payload,{brief:true}),sent=JSON.stringify(parsed);
  for(const hidden of ['비밀번호','가상 위험','예약 A1','1234'])assert.equal(sent.includes(hidden),false,hidden);
  assert.deepEqual([parsed.trip.planBlockMeta.pb,parsed.trip.expenses[0].amount],[{title:'가상 거점',lodging:'가상 숙소'},100]);assert.equal(payload.trip.planBlockMeta.pb.notes,'객실 비밀번호 9999');
});

test('잘리거나 바뀐 링크와 모르는 글은 열지 않는다',async()=>{
  const {packed}=await link.pack(transfer.create(trip(5,6),{},'2.8.4'),room),broken=/잘렸거나 손상/;
  for(const cut of [1,2,3,40,packed.length-3]) await assert.rejects(link.unpack(packed.slice(0,-cut)),broken,`뒤 ${cut}자가 잘림`);
  const at=Math.floor(packed.length/2),other=packed[at]==='A'?'B':'A';
  await assert.rejects(link.unpack(packed.slice(0,at)+other+packed.slice(at+1)),broken,'가운데 한 자가 바뀜');
  await assert.rejects(link.unpack(packed.slice(0,at)+packed.slice(at+20)),broken,'가운데가 빠짐');
  for(const bad of ['Z.','Z..e','Z.%%%.e','!!!']) await assert.rejects(link.unpack(bad),broken);
  await assert.rejects(link.unpack('a'.repeat(250001)),/너무 큽니다/);
});

test('초기 base64 링크도 계속 연다',async()=>{
  const json=JSON.stringify({format:'sulsul-trip',schemaVersion:1,trip:trip(1,1)});
  assert.equal(await link.unpack(encodeURIComponent(btoa(unescape(encodeURIComponent(json))))),json);
});

test('자료가 크면 압축을 해 보지 않고, 압축 기능이 없는 브라우저는 예전 형식으로 길이만 알린다',async()=>{
  assert.deepEqual(await link.pack(transfer.create(trip(1,1,{wishlist:'가'.repeat(100001)}),{},'2.8.4'),room),{packed:'',fits:false});
  const keep=globalThis.CompressionStream;globalThis.CompressionStream=undefined;
  try {
    const {packed,fits}=await link.pack(transfer.create(trip(5,8),{},'2.8.4'),room);assert.equal(fits,false);assert.doesNotMatch(packed,/^Z\./);assert.ok(packed.length>room);
    await assert.rejects(link.unpack('Z.abcd.e'),/브라우저를 업데이트/);
  } finally { globalThis.CompressionStream=keep; }
});

test('옛 버전은 줄인 링크를 빈 글로 읽어 손상 안내를 보인다',async()=>{
  const {packed}=await link.pack(transfer.create(trip(5,6),{},'2.8.4'),room);
  assert.equal(LZString.decompressFromEncodedURIComponent(packed),'');assert.throws(()=>atob(decodeURIComponent(packed)));
});

test('손대지 않은 기본 준비물은 표시만 실어 줄이고, 받으면 원래 목록으로 돌아온다 (v3.0.3)',async()=>{
  const starter=globalThis.SulsulTravel.TripStarter.checklist(trip(1,1)).map(item=>({...item,checked:false}));
  const payload=transfer.create(trip(1,1,{checklist:starter}),{},'3.0.3');
  const {packed}=await link.pack(payload,room);
  const raw=await link.unpack(packed);
  assert.equal(JSON.parse(raw).checklist,undefined);
  assert.equal(JSON.parse(raw).starterList,undefined);
  const parsed=transfer.parse(raw);
  assert.deepEqual(parsed.trip.checklist,starter);
  // 압축 전 직렬화 안에는 starterList 표시가 들어 있고 기본 준비물 글은 빠진다.
  const slimmed=await (async()=>{const keep=globalThis.LZString;let seen='';globalThis.LZString={compressToEncodedURIComponent:t=>{seen=t;return keep.compressToEncodedURIComponent(t);},decompressFromEncodedURIComponent:keep.decompressFromEncodedURIComponent};try{await link.pack(payload,room);}finally{globalThis.LZString=keep;}return seen;})();
  assert.equal(JSON.parse(slimmed).starterList,true);
  assert.deepEqual(JSON.parse(slimmed).trip.checklist,[]);
  // 사용자가 하나라도 체크하거나 항목을 바꾸면 생략하지 않고 그대로 보낸다.
  const changed=starter.map((item,i)=>i===0?{...item,checked:true}:item);
  const changedRaw=await link.unpack((await link.pack(transfer.create(trip(1,1,{checklist:changed}),{},'3.0.3'),room)).packed);
  assert.deepEqual(JSON.parse(changedRaw).trip.checklist,changed);
});
