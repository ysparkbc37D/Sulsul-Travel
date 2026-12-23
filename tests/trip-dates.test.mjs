/* 여행 기간과 하루 날짜 맞추기(domain/trip-dates.js), 지난 일정으로 만드는 새 여행과 공유 표시한 순간만 담은 사본(domain/trip-transfer.js), v2.8.3 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
require('../js/domain/trip-adapter.js');
const dates=require('../js/domain/trip-dates.js');
const transfer=require('../js/domain/trip-transfer.js');
const {momentFeedEntries,momentStrayEntries}=require('../js/presentation/moment-journal.js');
const day=(date,index,spots=[])=>({id:`d${index}`,dayNum:index+1,date,city:'오사카',title:`${index+1}일차`,spots});
const trip=(list=['2030-08-01','2030-08-02','2030-08-03','2030-08-04'],extra={})=>({id:'t',title:'가상 오사카',startDate:list[0],endDate:list.at(-1),durationDays:list.length,days:list.map(day),...extra});
const dayDates=value=>value.days.map(item=>item.date);

test('없는 날짜와 날짜가 아닌 값은 받지 않는다',()=>{
  for(const value of ['2030-02-30','2030-8-1','Day 1','',null,undefined,20300801]) assert.equal(dates.iso(value),'');
  assert.equal(dates.iso('2032-02-29'),'2032-02-29');
  assert.equal(dates.addDays('2030-12-31',1),'2031-01-01');
  assert.equal(dates.daysBetween('2030-02-28','2030-03-01'),1);
});

test('첫날이 출발일과 다르고 기간을 벗어날 때만 어긋난 것으로 본다',()=>{
  assert.equal(dates.mismatch(trip()),null);
  assert.equal(dates.mismatch(trip(undefined,{endDate:'2030-08-02'})),null,'기간보다 길게 짠 여행');
  assert.equal(dates.mismatch(trip(['2030-08-02','2030-08-03'],{startDate:'2030-08-01',endDate:'2030-08-05'})),null,'출발 다음 날부터 짠 여행');
  assert.equal(dates.mismatch(trip(['Day 1','Day 2'],{startDate:'2030-08-01',endDate:'2030-08-02'})),null,'날짜 없는 하루');
  assert.equal(dates.mismatch(trip(undefined,{startDate:'',endDate:''})),null);
  assert.equal(dates.mismatch({}),null);
  const found=dates.mismatch(trip(undefined,{startDate:'2030-09-10',endDate:'2030-09-13'}));
  assert.deepEqual(found,{start:'2030-09-10',end:'2030-09-13',first:'2030-08-01',last:'2030-08-04',signature:'2030-09-10/2030-09-13/2030-08-01/2030-08-04'});
});

test('출발일을 바꾸면 하루 날짜를 같은 간격으로 옮기고 거점 기간도 따라간다',()=>{
  const source=trip(['2030-08-01','2030-08-02','2030-08-05'],{planBlockMeta:{a:{title:'난바',startDate:'2030-08-01',endDate:'2030-08-02'},b:{notes:'날짜 없음'},c:{startDate:'Day 1'}}});
  const plan=dates.moveFor(source,{startDate:'2030-09-10',endDate:'2030-09-14'});
  assert.equal(plan.delta,40);assert.equal(plan.certain,true);assert.equal(plan.over,0);assert.deepEqual(plan.to,{first:'2030-09-10',last:'2030-09-14'});
  const target=structuredClone(source);dates.move(target,plan.delta);
  assert.deepEqual(dayDates(target),['2030-09-10','2030-09-11','2030-09-14']);
  assert.deepEqual(target.planBlockMeta,{a:{title:'난바',startDate:'2030-09-10',endDate:'2030-09-11'},b:{notes:'날짜 없음'},c:{startDate:'Day 1'}});
});

test('출발일이 그대로면 옮기지 않고, 어긋난 여행의 기간을 하루 날짜로 되돌려도 하루는 움직이지 않는다',()=>{
  assert.equal(dates.moveFor(trip(),{startDate:'2030-08-01',endDate:'2030-08-06'}),null);
  assert.equal(dates.moveFor(trip(),{startDate:'',endDate:''}),null);
  assert.equal(dates.moveFor(trip(['Day 1','Day 2'],{startDate:'',endDate:''}),{startDate:'2030-08-01',endDate:'2030-08-02'}),null);
  const broken=trip(undefined,{startDate:'2030-09-10',endDate:'2030-09-13'});
  assert.equal(dates.moveFor(broken,{startDate:'2030-08-01',endDate:'2030-08-04'}),null);
  assert.equal(dates.moveFor(broken,{startDate:'2030-09-11',endDate:'2030-09-14'}).delta,41);
});

test('길이가 달라지고 날짜가 겹치면 옮길지 분명하지 않다',()=>{
  const longer=dates.moveFor(trip(),{startDate:'2030-07-31',endDate:'2030-08-04'});
  assert.equal(longer.certain,false,'앞에 하루를 더한 것일 수 있다');assert.equal(longer.keepsMismatch,false);
  const shorter=dates.moveFor(trip(),{startDate:'2030-09-01',endDate:'2030-09-02'});
  assert.equal(shorter.certain,true);assert.equal(shorter.over,2,'남는 날은 세어 알린다');
});

test('거점에서 하루 날짜를 고치면 같았던 쪽의 여행 기간만 따라간다',()=>{
  const before=trip(),target=structuredClone(before);
  dates.move(target,40);
  assert.equal(dates.follow(target,before),true);
  assert.deepEqual([target.startDate,target.endDate,target.durationDays],['2030-09-10','2030-09-13',4]);
  const wide=trip(undefined,{endDate:'2030-08-10'}),last=structuredClone(wide);last.days[3].date='2030-08-06';
  assert.equal(dates.follow(last,wide),false,'돌아오는 날을 따로 정한 여행');
  const same=trip();assert.equal(dates.follow(structuredClone(same),same),false);
});

test('거점이 둘인 여행을 하나씩 옮겨도 다 옮기면 기간이 맞는다',()=>{
  for(const order of [[0,1],[1,0]]){const value=trip();
    for(const block of order){const before=structuredClone(value);for(const index of [block*2,block*2+1])value.days[index].date=dates.addDays(value.days[index].date,40);dates.follow(value,before);assert.equal(dates.mismatch(value),null);}
    assert.deepEqual([value.startDate,value.endDate,value.durationDays,...dayDates(value)],['2030-09-10','2030-09-13',4,'2030-09-10','2030-09-11','2030-09-12','2030-09-13']);}
});

test('날짜 사본으로 되돌리면 없던 필드는 다시 없어지고 그 사이 고친 내용은 남는다',()=>{
  const source=trip(undefined,{planBlockMeta:{a:{startDate:'2030-08-01'}}}),saved=dates.capture(source),target=structuredClone(source);
  dates.move(target,3);Object.assign(target,{startDate:'2030-08-04',isBucketlist:false,dateMismatchKept:'x'});target.days[0].title='고친 제목';target.planBlockMeta.a.endDate='2030-08-09';
  dates.restore(target,saved);
  assert.deepEqual(dayDates(target),dayDates(source));assert.equal(target.startDate,'2030-08-01');assert.equal('isBucketlist' in target,false);assert.equal('dateMismatchKept' in target,false);
  assert.deepEqual(target.planBlockMeta,{a:{startDate:'2030-08-01'}});assert.equal(target.days[0].title,'고친 제목');
});

const moment=(id,visibility,extra={})=>({id,source:'manual',date:'2030-08-01',time:'10:00',dayIndex:0,text:`글 ${id}`,photos:['data:image/png;base64,AA=='],photoThumbnails:[],mediaIds:['media-1'],coverIndex:0,visibility,originalText:'다듬기 전 비밀',...extra});
const full=()=>trip(undefined,{currency:'JPY',budget:1000000,activeCurrencies:['KRW','JPY'],status:'completed',completedAt:'2030-08-05T00:00:00Z',isSample:true,importedShareId:'s',planRevision:3,planHistory:[{}],
  bookingStatuses:{hotel:true},initialBalances:{JPY:50000},checklist:[{id:'c',text:'여권',checked:true}],planBlockMeta:{a:{lodging:'가상 호텔',status:'completed',startDate:'2030-08-01',endDate:'2030-08-04'}},
  journals:{0:{text:'비밀 일기',photos:[],date:'2030-08-01'}},activityRecords:{r:{id:'r',text:'비밀 일정 기록',photos:[],coverIndex:0,context:{title:'성',date:'2030-08-01'}}},
  momentEntries:[moment('p','private'),moment('s','shared',{activityLink:{spotId:'s1',title:'성',date:'2030-08-01',recordId:'r',secret:'연결 비밀'}}),moment('old',undefined)],
  expenses:[{id:'e',title:'비밀 지출',curr:'KRW',amount:1,krw:1,date:'2030-08-01'}],exchanges:[{id:'x',memo:'비밀 환전'}],
  days:[{...day('2030-08-01',0),spots:[{id:'s1',title:'성',time:'10:00',memo:'예약 번호 A1',completed:true,completedAt:'x',visitedAt:'y',recordId:'r'},{id:'s2',title:'지운 곳',removed:true},{id:'s3',title:'바뀐 곳',replacedBySpotId:'s4'},{id:'s4',title:'바꾼 곳',replacesSpotId:'s3'},{id:'s5',title:'취소한 곳',cancelled:true,cancelReason:'비',skipped:true},{id:'s6',title:'나중에',deferred:true}]},day('2030-08-02',1),day('2030-08-03',2),day('2030-08-04',3)]});

test('지난 일정으로 만든 새 여행은 일정·거점·준비물만 가져오고 지난 기록과 완료 표시를 두고 온다',()=>{
  const source=full(),before=JSON.stringify(source),copy=transfer.planCopy(source,{id:'n',title:'새 계획',startDate:'2031-03-30'});
  assert.equal(JSON.stringify(source),before);
  assert.deepEqual([copy.id,copy.title,copy.startDate,copy.endDate,copy.isBucketlist,copy.budget],['n','새 계획','2031-03-30','2031-04-02',false,1000000]);
  assert.deepEqual(dayDates(copy),['2031-03-30','2031-03-31','2031-04-01','2031-04-02']);
  assert.deepEqual(copy.days[0].spots.map(spot=>spot.title),['성','바꾼 곳','취소한 곳','나중에']);
  for(const spot of copy.days[0].spots){assert.equal(spot.completed,false);for(const key of ['completedAt','visitedAt','skipped','cancelled','cancelReason','removed','replacesSpotId','recordId'])assert.equal(key in spot,false,`${spot.title} ${key}`);}
  assert.equal(copy.days[0].spots[3].deferred,true);
  assert.deepEqual([copy.planBlockMeta.a.lodging,copy.planBlockMeta.a.startDate,copy.planBlockMeta.a.endDate,copy.planBlockMeta.a.status],['가상 호텔','2031-03-30','2031-04-02',undefined]);
  assert.deepEqual(copy.checklist.map(item=>item.checked),[false]);
  assert.deepEqual([copy.expenses.length,copy.exchanges.length,Object.keys(copy.journals).length,copy.momentEntries.length,Object.keys(copy.activityRecords||{}).length],[0,0,0,0,0]);
  assert.doesNotMatch(JSON.stringify(copy),/비밀/);
  for(const key of ['status','completedAt','isSample','importedShareId','planRevision','planHistory','bookingStatuses','initialBalances'])assert.equal(copy[key]==null||copy[key]==='',true,key);
  assert.deepEqual(copy.activeCurrencies,['KRW','JPY']);
});
test('출발일을 비우면 날짜 미정으로 두고, 출발 다음 날부터 짠 여행은 그 간격을 지킨다',()=>{
  const none=transfer.planCopy(full(),{id:'n',title:'언젠가'});
  assert.deepEqual([none.startDate,none.endDate,none.isBucketlist],['','',true]);assert.deepEqual(dayDates(none),['Day 1','Day 2','Day 3','Day 4']);
  assert.equal(none.planBlockMeta.a.startDate,undefined);
  const late=transfer.planCopy(trip(['2030-08-02','2030-08-03'],{startDate:'2030-08-01',endDate:'2030-08-04'}),{id:'n',title:'늦게',startDate:'2031-01-01'});
  assert.deepEqual([late.startDate,late.endDate,...dayDates(late)],['2031-01-01','2031-01-04','2031-01-02','2031-01-03']);
  const undated=transfer.planCopy(trip(['Day 1','Day 2'],{startDate:'',endDate:''}),{id:'n',title:'날짜 없던 여행',startDate:'2031-01-01'});
  assert.deepEqual([undated.startDate,undated.endDate,...dayDates(undated)],['2031-01-01','2031-01-02','2031-01-01','2031-01-02']);
});

test('공유 표시한 순간만 고르면 그 순간의 글과 사진만 담고 원문·일정 기록·일기는 보내지 않는다',()=>{
  const source=full();source.completedAt=undefined;delete source.planHistory;delete source.planRevision;
  const payload=transfer.create(source,{journals:'shared'});
  assert.deepEqual(payload.scope,{journals:false,moments:'shared',finances:false});
  assert.deepEqual(payload.trip.momentEntries.map(entry=>entry.id),['s']);
  assert.deepEqual(payload.trip.momentEntries[0].photos,['data:image/png;base64,AA==']);
  assert.doesNotMatch(JSON.stringify(payload),/비밀|media-1|글 p|글 old|"recordId"/);
  assert.deepEqual(Object.keys(payload.trip.activityRecords||{}),[]);assert.deepEqual(payload.trip.journals,{});
  assert.deepEqual(transfer.parse(JSON.stringify(payload)).trip.momentEntries.map(entry=>entry.text),['글 s']);
  assert.deepEqual(transfer.create(source,{}).trip.momentEntries,[]);
  assert.equal(transfer.create(source,{journals:true}).trip.momentEntries.length,3);
  assert.equal(transfer.sharedMoments({}).length,0);
});

test('일정에 없는 날짜의 기록을 따로 모은다',()=>{
  const value=trip(undefined,{momentEntries:[moment('in','private'),moment('before','private',{date:'2030-07-30'})],activityRecords:{a:{id:'a',context:{date:'2030-08-02'},text:'',photos:[]},b:{id:'b',context:{},text:'',photos:[]}}});
  assert.deepEqual(momentStrayEntries(value).map(item=>item.id),['before','b']);
  assert.deepEqual(momentFeedEntries(value,0).map(item=>item.id),['in']);
  dates.move(value,40);
  assert.deepEqual(momentStrayEntries(value).map(item=>item.id),['before','in','a','b']);
  assert.deepEqual(momentStrayEntries({}),[]);assert.deepEqual(momentStrayEntries(null),[]);
});
