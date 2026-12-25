/* 같은 여행의 새 판 알아보기와 바뀐 곳만 반영하기(SulsulTravel.TripUpdate, v2.8.7)를 검사한다. 모두 가상 자료다.
 * 보내고 받는 일은 실제 사본 계약(TripTransfer.create·parse)을 거친다. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const load=createRequire(import.meta.url);
const adapter=load('../js/domain/trip-adapter.js');load('../js/domain/expense-split.js');load('../js/domain/currency-wallets.js');load('../js/domain/live-itinerary.js');const shares=load('../js/domain/share-base.js');
const update=load('../js/domain/trip-update.js'),transfer=load('../js/domain/trip-transfer.js'),link=load('../js/domain/share-link.js');
const VER='v2.8.7';
const spot=(id,time,title,extra={})=>({id,time,title,cat:'tour',completed:false,...extra});
const original=()=>adapter.normalizeTrip({id:'trip_a',title:'가상 오사카',startDate:'2030-08-01',endDate:'2030-08-03',durationDays:3,currency:'JPY',budget:1000000,countries:['일본'],cities:['오사카'],revision:0,
  days:[1,2,3].map(n=>({id:'d'+n,dayNum:n,date:'2030-08-0'+n,city:'오사카',title:`${n}일차`,planBlockId:'pb_a_0',spots:[spot(`s${n}1`,'09:00',`가상 성 ${n}`,{memo:`메모 ${n}`}),spot(`s${n}2`,'12:00',`가상 식당 ${n}`),spot(`s${n}3`,'15:00',`가상 공원 ${n}`)]})),
  planBlockMeta:{pb_a_0:{title:'오사카 3일',lodging:'가상 호텔'}},checklist:[{id:'c1',text:'여권'}],expenses:[],journals:{},momentEntries:[]});
const send=(trip,options={},extra={})=>({...transfer.parse(JSON.stringify(transfer.create(trip,options,VER))),...extra});
let clock=Date.parse('2030-07-01T00:00:00Z');
const receive=payload=>adapter.normalizeTrip({...update.accept({...structuredClone(payload.trip),id:'trip_imp_b',title:payload.trip.title+' (공유받음)',importedShareId:payload.shareId,revision:0},payload,{now:clock+=60000})});
const edit=(trip,change)=>{const copy=structuredClone(trip);change(copy);return copy;};
const find=(trip,id)=>trip.days.flatMap(d=>d.spots).find(s=>s.id===id);
const brief=result=>result.changes.map(c=>`${c.id}${c.checked?'':'(off)'}`);
const all=result=>result.changes.map(c=>c.id);
const start=()=>{const a=original();return {a,b:receive(send(a))};};

test('바뀐 것이 없으면 알릴 것도 없다. 받은 여행은 처음 만든 여행을 기억하고 내보낼 때는 빼 둔다',()=>{
  const {a,b}=start();assert.equal(b.shareSource.originId,'trip_a');assert.deepEqual(update.compare(b,send(a)).changes,[]);assert.deepEqual(update.compare(b,send(a)).notices,[]);
  const again=transfer.create(b,{},VER);assert.equal(JSON.stringify(again).includes('shareSource'),false);assert.equal(again.originId,'trip_a');assert.deepEqual(again.trail,{from:'trip_a',at:b.shareSource.exportedAt});
  assert.equal(transfer.create(a,{},VER).originId,undefined);
});
test('보낸 쪽이 고친 곳만 골라 보이고 내가 고친 곳은 말없이 지킨다',()=>{
  const {a,b}=start();
  const mine=edit(b,t=>{find(t,'s11').memo='내 메모';find(t,'s12').time='13:00';t.days[1].spots.push(spot('mine1','18:00','내가 넣은 가상 바'));t.budget=77;});
  const next=edit(a,t=>{find(t,'s11').time='08:30';find(t,'s22').title='옮긴 가상 식당';t.days[2].spots.splice(1,0,spot('new1','13:30','새 가상 전시',{completed:true,recordId:'r-sender'}));find(t,'s33').removed=true;t.budget=5;});
  const payload=send(next),result=update.compare(mine,payload);
  assert.deepEqual(brief(result),['spot:s11','spot:s22','spot-add:new1','spot:s33']);assert.deepEqual(result.changes[0].details,[{label:'시각',before:'09:00',after:'08:30'}]);
  assert.ok(result.notices.some(n=>/내가 넣은 일정 1개/.test(n)));
  const merged=update.apply(mine,payload,all(result));
  assert.deepEqual([find(merged,'s11').time,find(merged,'s11').memo,find(merged,'s12').time,find(merged,'s22').title,find(merged,'s33').removed,merged.budget],['08:30','내 메모','13:00','옮긴 가상 식당',true,77]);
  assert.deepEqual(merged.days[2].spots.map(s=>s.id),['s31','new1','s32','s33']);assert.equal(find(merged,'new1').completed,false);assert.equal(find(merged,'new1').recordId,undefined);assert.ok(find(merged,'mine1'));
  assert.equal(merged.id,mine.id);assert.equal(merged.title,'가상 오사카 (공유받음)');assert.equal(merged.planRevision,1);
  // 같은 사본을 다시 열면 이미 받은 것이고, 같은 내용을 새로 보내도 알릴 것이 없다.
  assert.equal(update.find([merged],payload).how,'seen');assert.deepEqual(update.compare(merged,send(next)).changes,[]);assert.ok(merged.shareSource.seen.includes(mine.importedShareId));
  assert.equal(find(mine,'s11').time,'09:00');
});
test('예전에 받은 링크를 다시 열어도 이미 받은 여행으로 알아본다',()=>{
  const a=original(),first=send(a),b=receive(first),second=send(edit(a,t=>{find(t,'s11').time='08:00';})),merged=update.apply(b,second,['spot:s11']);
  assert.equal(merged.importedShareId===first.shareId,false);assert.deepEqual([first,second].map(p=>update.find([merged],p).how),['seen','seen']);
});
test('둘 다 고친 곳은 보여 주되 골라 두지 않고, 반영하지 않은 곳은 다음 판에서 또 묻지 않는다',()=>{
  const {a,b}=start(),mine=edit(b,t=>{find(t,'s11').time='10:00';}),next=edit(a,t=>{find(t,'s11').time='08:00';find(t,'s21').time='08:10';});
  const result=update.compare(mine,send(next));assert.deepEqual(brief(result),['spot:s11(off)','spot:s21']);assert.equal(result.changes[0].note,'나도 고친 곳');
  const merged=update.apply(mine,send(next),['spot:s21']);assert.equal(find(merged,'s11').time,'10:00');
  assert.deepEqual(update.compare(merged,send(next)).changes,[]);
  const third=edit(next,t=>{find(t,'s11').time='07:00';});assert.deepEqual(brief(update.compare(merged,send(third))),['spot:s11(off)']);
});
test('다녀왔거나 기록이 있는 일정은 지우자고 하지 않고, 고친 내용은 골라 두지 않는다',()=>{
  const {a,b}=start(),mine=edit(b,t=>{find(t,'s11').completed=true;find(t,'s12').recordId='r1';t.activityRecords={r1:{id:'r1',text:'가상 기록',photos:[],coverIndex:0,context:{title:'가상'}}};t.momentEntries=[{id:'m1',date:'2030-08-01',time:'15:10',text:'가상 순간',photos:[],coverIndex:0,activityLink:{spotId:'s13',title:'가상'}}];});
  const next=edit(a,t=>{find(t,'s11').removed=true;t.days[0].spots=t.days[0].spots.filter(s=>s.id!=='s12');find(t,'s13').time='16:00';}),result=update.compare(mine,send(next));
  assert.deepEqual(brief(result),['spot:s13(off)']);assert.equal(result.changes[0].note,'다녀온 곳');assert.ok(result.notices.some(n=>/기록이 있는 일정 2개/.test(n)));
  const merged=update.apply(mine,send(next),all(result));assert.deepEqual([statusRemoved(merged,'s11'),find(merged,'s12').recordId,merged.momentEntries.length,merged.activityRecords.r1.text],[false,'r1',1,'가상 기록']);
});
const statusRemoved=(trip,id)=>!!find(trip,id)?.removed;
test('목록에서 아예 빠진 일정은 기준에 있던 것만 지웠다고 본다',()=>{
  const {a,b}=start(),next=edit(a,t=>{t.days[1].spots=t.days[1].spots.filter(s=>s.id!=='s22');});
  const mine=edit(b,t=>{t.days[1].spots.push(spot('mine1','19:00','내 가상 일정'));}),result=update.compare(mine,send(next));
  assert.deepEqual(brief(result),['spot:s22']);assert.equal(result.changes[0].kind,'remove');assert.equal(statusRemoved(update.apply(mine,send(next),['spot:s22']),'s22'),true);
  assert.deepEqual(brief(update.compare(edit(mine,t=>{find(t,'s22').memo='내가 적음';}),send(next))),['spot:s22(off)']);
});
test('내가 뺀 일정은 보낸 쪽이 고쳤을 때만 다시 묻는다',()=>{
  const {a,b}=start(),mine=edit(b,t=>{find(t,'s11').removed=true;t.days[0].spots=t.days[0].spots.filter(s=>s.id!=='s12');});
  assert.deepEqual(update.compare(mine,send(edit(a,t=>{find(t,'s21').time='09:10';}))).changes.map(c=>c.id),['spot:s21']);
  assert.deepEqual(brief(update.compare(mine,send(edit(a,t=>{find(t,'s12').time='12:30';})))),['spot-add:s12(off)']);
});
test('날짜는 한 줄로 묻고 내 일정만 있는 날도 함께 옮긴다. 기록 날짜는 그대로다',()=>{
  const {a,b}=start(),shift=t=>{t.startDate='2030-08-11';t.endDate='2030-08-13';t.days.forEach((d,i)=>{d.date='2030-08-1'+(i+1);});};
  const mine=edit(b,t=>{t.days.push({id:'mineday',dayNum:4,date:'2030-08-04',city:'교토',title:'내 하루',spots:[spot('m4','10:00','내 가상 일정')]});t.momentEntries=[{id:'m1',date:'2030-08-01',time:'',text:'기록',photos:[],coverIndex:0}];});
  const payload=send(edit(a,shift)),result=update.compare(mine,payload);assert.deepEqual(all(result),['dates']);assert.deepEqual(result.changes[0].details,[{label:'기간',before:'8.1–8.3',after:'8.11–8.13'}]);
  const merged=update.apply(mine,payload,['dates']);assert.deepEqual(merged.days.map(d=>d.date),['2030-08-11','2030-08-12','2030-08-13','2030-08-14']);assert.deepEqual([merged.startDate,merged.endDate,merged.momentEntries[0].date],['2030-08-11','2030-08-13','2030-08-01']);
  assert.deepEqual(brief(update.compare(edit(b,t=>{t.startDate='2030-09-01';}),payload)),['dates(off)']);
});
test('일정을 다른 날로 옮긴 것과 순서만 바꾼 것을 알아본다',()=>{
  const {a,b}=start(),next=edit(a,t=>{const [moved]=t.days[0].spots.splice(1,1);t.days[1].spots.splice(1,0,moved);t.days[2].spots.reverse();}),payload=send(next),result=update.compare(b,payload);
  assert.deepEqual(result.changes.map(c=>[c.id,c.kind]),[['spot:s12','move'],['order:d3','order']]);assert.deepEqual(result.changes[0].details[0],{label:'날짜',before:'1일차',after:'2일차'});
  const merged=update.apply(b,payload,all(result));assert.deepEqual(merged.days.map(d=>d.spots.map(s=>s.id)),[['s11','s13'],['s21','s12','s22','s23'],['s33','s32','s31']]);
  // 내가 넣은 일정은 제자리에 남는다.
  const mine=edit(b,t=>{t.days[2].spots.splice(1,0,spot('mine1','10:00','내 일정'));});assert.deepEqual(update.apply(mine,payload,['order:d3']).days[2].spots.map(s=>s.id),['s33','mine1','s32','s31']);
});
test('하루를 더하고 뺀다. 내 기록이나 내 일정이 있는 날은 빼지 않는다',()=>{
  const {a,b}=start(),next=edit(a,t=>{t.days.splice(1,1);t.days.push({id:'d4',dayNum:4,date:'2030-08-04',city:'나라',title:'나라 하루',spots:[spot('s41','10:00','가상 사슴 공원'),t.days[0].spots.pop()]});t.endDate='2030-08-04';t.durationDays=4;}),payload=send(next);
  const result=update.compare(b,payload);assert.deepEqual(all(result).sort(),['dates','day-add:d4','day-remove:d2']);
  const merged=update.apply(b,payload,all(result));assert.deepEqual(merged.days.map(d=>[d.id,d.dayNum,d.spots.map(s=>s.id).join()]),[['d1',1,'s11,s12'],['d3',2,'s31,s32,s33'],['d4',3,'s41,s13']]);assert.ok(merged.cities.includes('나라'));
  for(const keep of [t=>{t.days[1].spots.push(spot('mine1','20:00','내 일정'));},t=>{find(t,'s21').completed=true;},t=>{t.journals={1:{id:'j',text:'가상 회고',photos:[],date:'2030-08-02',dayId:'d2'}};}]){
    const kept=update.compare(edit(b,keep),payload);assert.equal(kept.changes.some(c=>c.id==='day-remove:d2'),false);assert.ok(kept.notices.some(n=>/날 1일은 그대로/.test(n)));}
  // 빠진 날에서 다른 날로 옮긴 일정은 옮김을 고르지 않아도 날과 함께 사라지지 않는다.
  const moved=edit(a,t=>{const [day]=t.days.splice(1,1);t.days[1].spots.push(day.spots[0]);}),only=update.apply(b,send(moved),['day-remove:d2']);assert.ok(find(only,'s21'));assert.equal(only.days.length,2);
});
test('메모를 뺀 링크와 빈 칸은 내 메모를 지우지 않는다. 메모를 정말 지웠으면 알린다',()=>{
  const {a,b}=start(),next=edit(a,t=>{find(t,'s11').time='08:00';}),parsed=payload=>transfer.parse(JSON.stringify(payload));
  const short=parsed(link.slim(transfer.create(next,{},VER),{brief:true}));assert.equal(short.brief,true);
  const result=update.compare(b,short);assert.deepEqual(all(result),['spot:s11']);assert.deepEqual(result.changes[0].details.map(d=>d.label),['시각']);assert.ok(result.notices.some(n=>/설명·메모·팁이 없는 사본/.test(n)));
  const merged=update.apply(b,short,all(result));assert.equal(find(merged,'s11').memo,'메모 1');
  // 메모를 뺀 판을 받은 뒤 온전한 판을 받아도 내 메모와 같으면 알리지 않는다.
  assert.deepEqual(update.compare(merged,send(next)).changes,[]);
  // v2.8.6까지의 짧은 링크에는 표시가 없다.
  const old=parsed({...link.slim(transfer.create(next,{},'v2.8.6'),{brief:true}),brief:undefined});assert.deepEqual(update.compare(b,old).changes.flatMap(c=>c.details.map(d=>d.label)),['시각']);
  const cleared=update.compare(b,send(edit(a,t=>t.days.forEach(d=>d.spots.forEach(s=>{delete s.memo;})))));assert.deepEqual(all(cleared),['spot:s11','spot:s21','spot:s31']);assert.deepEqual(cleared.changes[0].details,[{label:'메모',before:'메모 1',after:'없음'}]);
});
test('처음 만든 사람은 동행이 돌려준 판에서 동행이 고친 곳만 본다',()=>{
  const {a,b}=start(),fixed=edit(b,t=>{find(t,'s21').time='09:40';t.days[0].spots.push(spot('b1','20:00','동행이 넣은 가상 바'));t.planBlockMeta.pb_a_0.lodging='동행이 고른 숙소';}),later=edit(a,t=>{find(t,'s31').time='07:00';});
  const payload=send(fixed);assert.deepEqual([payload.trail.spots,payload.trail.blocks],[{b1:{'@new':1},s21:{time:shares.mark('09:00')}},{pb_a_0:{lodging:shares.mark('가상 호텔')}}]);
  const found=update.find([later],payload);assert.deepEqual([found.how,found.trip.id],['origin','trip_a']);
  const result=update.compare(later,payload);assert.deepEqual(all(result).sort(),['block:pb_a_0','spot-add:b1','spot:s21']);assert.deepEqual(result.notices,[]);
  const merged=update.apply(later,payload,all(result));assert.deepEqual([merged.title,find(merged,'s31').time,find(merged,'s21').time,merged.planBlockMeta.pb_a_0.lodging,merged.shareSource.originId],['가상 오사카','07:00','09:40','동행이 고른 숙소','trip_a']);
  // 이제 기준이 생겼으므로 동행에게 다시 보내면 내가 고친 곳만 보인다.
  assert.deepEqual(all(update.compare(fixed,send(merged))),['spot:s31']);
});
test('v2.8.6까지 받은 사본은 일정 ID로 알아보고 구별하지 못한다고 알린다',()=>{
  const {a,b}=start(),old=edit(b,t=>{delete t.shareSource;find(t,'s11').memo='내 메모';}),next=edit(a,t=>{find(t,'s21').time='08:00';}),payload=send(next);
  assert.equal(update.find([old],payload).how,'spots');const result=update.compare(old,payload);assert.equal(result.known,false);assert.deepEqual(brief(result),['spot:s11(off)','spot:s21(off)']);assert.ok(result.notices.some(n=>/구별하지 못합니다/.test(n)));
  assert.equal(update.apply(old,payload,['spot:s21']).shareSource.originId,'trip_a');
  assert.equal(update.find([edit(old,t=>{delete t.importedShareId;})],payload),null);assert.equal(update.find([edit(old,t=>{t.days.forEach(d=>d.spots.forEach(s=>{s.id+='x';}));})],payload),null);
});
test('같은 여행이 여럿이면 가장 최근에 받은 것을 고르고 예제와 보기 전용은 뺀다',()=>{
  const {a,b}=start(),newer={...structuredClone(b),id:'trip_imp_c',shareSource:{...b.shareSource,receivedAt:'2031-01-01T00:00:00Z',seen:[]}},payload=send(a);
  assert.equal(update.find([a,b,newer],payload).trip.id,'trip_imp_c');assert.equal(update.find([a,b,newer],payload,{usable:t=>t.id!=='trip_imp_c'}).trip.id,'trip_imp_b');
  assert.equal(update.find([{...a,isSample:true}],payload),null);assert.equal(update.find([{...a,id:'other'}],payload),null);
});
test('먼저 보낸 판을 나중에 열면 알리고 아무것도 골라 두지 않는다',()=>{
  const {a,b}=start(),old=send(edit(a,t=>{find(t,'s11').time='06:00';}),{},{exportedAt:'2020-01-01T00:00:00.000Z'});
  const result=update.compare(b,old);assert.equal(result.stale,true);assert.deepEqual(brief(result),['spot:s11(off)']);assert.match(result.notices[0],/먼저 보낸 계획/);
});
test('여행 정보·거점 카드·준비물을 견주고 내 체크와 내가 뺀 준비물은 지킨다',()=>{
  const {a,b}=start(),mine=edit(b,t=>{t.checklist[0].checked=true;t.days.forEach(d=>{d.planBlockId='pb_imp_0';});t.planBlockMeta={pb_imp_0:t.planBlockMeta.pb_a_0};});
  const next=edit(a,t=>{t.title='가상 간사이';t.arrivalTime='11:00';t.planBlockMeta.pb_a_0.notes='새 메모';t.checklist.push({id:'c2',text:'우산',checked:true});}),payload=send(next),result=update.compare(mine,payload);
  assert.deepEqual(all(result),['info','block:pb_a_0','checklist']);assert.deepEqual(result.changes[0].details.map(d=>d.after),['가상 간사이','11:00']);
  const merged=update.apply(mine,payload,all(result));assert.deepEqual([merged.title,merged.arrivalTime,merged.planBlockMeta.pb_imp_0.notes,merged.planBlockMeta.pb_imp_0.lodging],['가상 간사이 (공유받음)','11:00','새 메모','가상 호텔']);
  assert.deepEqual(merged.checklist.map(c=>[c.text,!!c.checked]),[['여권',true],['우산',false]]);assert.equal(merged.planBlockMeta.pb_a_0,undefined);
  assert.deepEqual(update.compare(edit(merged,t=>{t.checklist.pop();}),send(next)).changes,[]);
});
test('함께 쓴 지출만 더하고 고친다. 나누지 않은 지출과 지갑은 넣지 않는다',()=>{
  const people=[{id:'pa',name:'나'},{id:'pb',name:'가상 민지'}],spend=(id,amount,paidBy,extra={})=>({id,title:'가상 '+id,amount,curr:'KRW',krw:amount,cat:'meal',type:'expense',date:'2030-08-01',...(paidBy?{paidBy,sharedWith:['pa','pb']}:{}),...extra});
  const {a,b}=start(),mine=edit(b,t=>{t.expenses=[spend('내지출',500)];t.splitPeople=[{id:'me',name:'나'}];t.splitSelfId='me';});
  const v2=edit(a,t=>{t.splitPeople=people;t.splitSelfId='pa';t.expenses=[spend('저녁',30000,'pa',{paymentSource:'wallet_krw',walletCurr:'KRW'}),spend('개인',9000)];}),payload=send(v2,{finances:true}),result=update.compare(mine,payload);
  assert.deepEqual(brief(result),['expense:저녁']);assert.ok(result.notices.some(n=>/나누지 않은 지출 1건/.test(n)));assert.match(result.changes[0].details[0].after,/₩30,000 · 계획을 보낸 사람 냄 · 2명/);
  const merged=update.apply(mine,payload,all(result));assert.deepEqual(merged.expenses.map(e=>[e.id,e.paidBy,e.paymentSource]),[['저녁','pa','none'],['내지출',undefined,undefined]]);
  assert.deepEqual(merged.splitPeople.map(p=>p.name),['나','계획을 보낸 사람','가상 민지']);assert.equal(merged.splitSelfId,'me');assert.equal(merged.planRevision,undefined);
  const v3=edit(v2,t=>{t.expenses[0].amount=36000;t.expenses[0].krw=36000;});assert.deepEqual(brief(update.compare(merged,send(v3,{finances:'shared'}))),['expense:저녁']);
  assert.deepEqual(brief(update.compare(edit(merged,t=>{t.expenses[0].amount=1;}),send(v3,{finances:'shared'}))),['expense:저녁(off)']);
  const fixed=update.apply(merged,send(v3,{finances:'shared'}),['expense:저녁']);assert.deepEqual([fixed.expenses[0].amount,fixed.expenses[0].krw,fixed.expenses[0].paymentSource],[36000,36000,'none']);
  // 지출을 담지 않은 판은 지출을 지웠다는 뜻이 아니다.
  assert.deepEqual(update.compare(fixed,send(v3)).changes,[]);const gone=send(edit(v3,t=>{t.expenses=[];}),{finances:'shared'});assert.deepEqual(update.compare(fixed,gone).changes.map(c=>c.kind),['expense-remove']);assert.deepEqual(update.apply(fixed,gone,['expense:저녁']).expenses.map(e=>e.id),['내지출']);
  assert.deepEqual(update.compare(edit(fixed,t=>{t.expenses.shift();}),send(v3,{finances:'shared'})).changes,[]);
});
test('공유 표시한 새 순간은 더하고 보낸 사람의 하루 회고는 넣지 않는다',()=>{
  const {a,b}=start(),moment=(id,date='2030-08-02')=>({id,source:'manual',date,time:'10:00',dayIndex:0,text:'가상 '+id,photos:[],coverIndex:0,visibility:'shared',mediaIds:['sender-media']});
  const next=edit(a,t=>{t.momentEntries=[moment('m1')];t.journals={0:{id:'j1',text:'보낸 사람의 회고',photos:[],date:'2030-08-01',dayId:'d1'}};}),result=update.compare(b,send(next,{journals:true}));
  assert.deepEqual(all(result),['moments']);assert.ok(result.notices.some(n=>/하루 회고와 일정 기록 1편/.test(n)));
  const merged=update.apply(b,send(next,{journals:true}),['moments']);assert.deepEqual([merged.momentEntries[0].dayIndex,merged.momentEntries[0].mediaIds,Object.keys(merged.journals).length],[1,undefined,0]);
  assert.deepEqual(update.compare(edit(merged,t=>{t.momentEntries=[];}),send(next,{journals:'shared'})).changes,[]);
});
test('AI로 다시 짜서 하루 ID가 바뀌어도 날짜로 같은 날을 찾는다',()=>{
  const {a,b}=start(),next=edit(a,t=>{t.days.forEach((d,i)=>{d.id='re'+i;});t.days[0].spots=[spot('ai1','09:00','다시 짠 가상 일정')];}),payload=send(next),result=update.compare(b,payload);
  assert.deepEqual(result.changes.map(c=>c.id).sort(),['spot-add:ai1','spot:s11','spot:s12','spot:s13']);const merged=update.apply(b,payload,all(result));assert.deepEqual(merged.days.map(d=>d.id),['d1','d2','d3']);assert.deepEqual(merged.days[0].spots.filter(s=>!s.removed).map(s=>s.id),['ai1']);
});
test('아무렇게나 고친 두 판을 합쳐도 일정이 사라지거나 겹치지 않는다',()=>{
  let seed=11;const next=n=>(seed=(seed*1103515245+12345)%2147483648)%n;
  const scramble=(trip,tag)=>edit(trip,t=>{for(let i=0;i<8;i++){const day=t.days[next(t.days.length)],at=next(day.spots.length+1),one=day.spots[at];
    switch(next(5)){case 0:day.spots.splice(at,0,spot(`${tag}${i}_${seed}`,'11:00',`${tag} 새 일정`));break;case 1:if(one)one.time=`1${next(9)}:00`;break;case 2:if(one)one.removed=true;break;case 3:if(one){day.spots.splice(at,1);t.days[next(t.days.length)].spots.push(one);}break;default:day.spots.reverse();}}});
  for(let round=0;round<80;round++){const {a,b}=start();let mine=scramble(b,'b'),theirs=scramble(a,'a');
    for(let turn=0;turn<2;turn++){const payload=send(theirs),result=update.compare(mine,payload),picked=all(result).filter(()=>turn||next(2)),merged=update.apply(mine,payload,picked);
      const ids=merged.days.flatMap(d=>d.spots.map(s=>s.id));assert.equal(new Set(ids).size,ids.length);for(const s of mine.days.flatMap(d=>d.spots))assert.ok(ids.includes(s.id),s.id);
      assert.deepEqual(update.compare(merged,send(theirs)).changes,[]);transfer.validateTrip(merged);mine=scramble(merged,'b'+turn);theirs=scramble(theirs,'a'+turn);}}
});
test('보낸 사람이 지도에 정해 둔 도시 위치도 받는다. 내가 정한 위치가 먼저다(v2.8.9)',()=>{
  const {a,b}=start(),mine=edit(b,t=>{t.placePins={가상온천:[36,138]};});
  const payload=send(edit(a,t=>{find(t,'s11').time='08:30';t.placePins={가상온천:[1,1],가상항구:[34.5,135.4]};})),result=update.compare(mine,payload);
  assert.deepEqual(update.apply(mine,payload,all(result)).placePins,{가상온천:[36,138],가상항구:[34.5,135.4]});
});
