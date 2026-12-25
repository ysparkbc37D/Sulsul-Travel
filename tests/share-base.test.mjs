/* 받은 계획의 기준을 보낸 사람마다 두는지(SulsulTravel.ShareBase·TripUpdate, v2.8.8)를 검사한다. 모두 가상 자료다.
 * v2.8.7에서 재현한 자료 손실(docs/app-review-v2.8.7-2026-12-25.md §2)이 다시 생기지 않는지 본다. 보내고 받는 일은 실제 사본 계약을 거친다. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const load=createRequire(import.meta.url);
const adapter=load('../js/domain/trip-adapter.js'),split=load('../js/domain/expense-split.js'),wallets=load('../js/domain/currency-wallets.js');load('../js/domain/live-itinerary.js');
const shares=load('../js/domain/share-base.js'),update=load('../js/domain/trip-update.js'),transfer=load('../js/domain/trip-transfer.js'),link=load('../js/domain/share-link.js');
const VER='v2.8.8',MONEY={finances:'shared'};
let clock=Date.parse('2030-01-01T00:00:00Z');const tick=()=>new Date(clock+=60000).toISOString();
const spot=(id,time,title,extra={})=>({id,time,title,cat:'tour',completed:false,...extra});
const original=(change=()=>{})=>edit({id:'own',title:'가상 부산',startDate:'2030-05-01',endDate:'2030-05-03',durationDays:3,currency:'KRW',countries:['대한민국'],cities:['부산'],revision:0,
  days:[1,2,3].map(n=>({id:'D'+n,dayNum:n,date:`2030-05-0${n}`,city:'부산',title:`${n}일차`,planBlockId:'pb',spots:[spot(`p${n}a`,'09:00',`가상 해변 ${n}`),spot(`p${n}b`,'13:00',`가상 시장 ${n}`),spot(`p${n}c`,'17:00',`가상 전망대 ${n}`)]})),
  planBlockMeta:{pb:{title:'부산 3일',lodging:'가상 호텔'}},checklist:[{id:'c1',text:'여권'}],expenses:[],journals:{},momentEntries:[]},change);
const edit=(trip,change)=>{const copy=structuredClone(trip);change(copy);return adapter.normalizeTrip(copy);};
const send=(trip,options={},{brief=false}={})=>{const made={...transfer.create(trip,options,VER),exportedAt:tick()};return transfer.parse(JSON.stringify(brief?link.slim(made,{brief}):made));};
const receive=(payload,id)=>adapter.normalizeTrip({...update.accept({...structuredClone(payload.trip),id,title:payload.trip.title+' (공유받음)',importedShareId:payload.shareId,revision:0},payload,{now:Date.parse(tick())})});
const find=(trip,id)=>trip.days.flatMap(d=>d.spots.map(s=>({...s,day:d.id}))).find(s=>s.id===id);
const checked=result=>result.changes.filter(c=>c.checked).map(c=>c.id),off=result=>result.changes.filter(c=>!c.checked).map(c=>c.id);
// 창을 열고 미리 골라진 그대로 '반영하기'를 누른다
const accept=(trip,payload)=>{const result=update.compare(trip,payload);return {result,on:checked(result),off:off(result),trip:update.apply(trip,payload,checked(result),{now:Date.parse(tick())})};};
const people=[{id:'a',name:'가상 에이'},{id:'m',name:'가상 민지'}];
const spend=(id,amount,paidBy='a',extra={})=>({id,title:'가상 '+id,amount,krw:amount,curr:'KRW',cat:'meal',type:'expense',date:'2030-05-01',time:'12:00',paidBy,sharedWith:['a','m'],photos:[],...extra});
const withMoney=(...expenses)=>original(t=>{t.splitPeople=structuredClone(people);t.splitSelfId='a';t.expenses=expenses;});

test('세 사람이 함께 고쳐도 남이 넣은 일정·날·지출을 지우자고 하지 않는다',()=>{
  let a=withMoney(spend('저녁',30000));const first=send(a,MONEY),b0=receive(first,'b'),c0=receive(first,'c');
  const b=edit(b0,t=>{t.days[0].spots.push(spot('bNew','19:00','가상 횟집'));t.days.push({id:'D4',dayNum:4,date:'2030-05-04',city:'부산',title:'4일차',spots:[spot('q','10:00','가상 섬')]});t.endDate='2030-05-04';t.expenses.push(spend('횟집',60000,'m'));});
  const got=accept(a,send(b,MONEY));a=got.trip;assert.deepEqual(got.on.sort(),['dates','day-add:D4','expense:횟집','spot-add:bNew']);
  const c=edit(c0,t=>{t.days[1].spots.push(spot('cNew','10:30','가상 카페'));}),next=accept(a,send(c,MONEY));
  assert.deepEqual([next.on,next.off],[['spot-add:cNew'],[]]);
  assert.deepEqual([!!find(next.trip,'bNew'),!!find(next.trip,'q'),next.trip.expenses.map(e=>e.id).sort(),next.trip.endDate],[true,true,['저녁','횟집'],'2030-05-04']);
  // C가 합친 판을 받으면 B가 넣은 것도 온다
  const merged=accept(c,send(next.trip,MONEY));assert.deepEqual(merged.on.sort(),['dates','day-add:D4','expense:횟집','spot-add:bNew']);
  assert.deepEqual(accept(next.trip,send(merged.trip,MONEY)).result.changes,[]);
});
test('내가 보낸 뒤에 고치거나 지운 것을 동행의 첫 답장이 되돌리지 않는다',()=>{
  let a=withMoney(spend('저녁',30000),spend('투어',50000));const b0=receive(send(a,MONEY),'b');
  a=edit(a,t=>{Object.assign(t.expenses[0],{amount:36000,krw:36000});t.expenses.splice(1,1);find2(t,'p1a').time='08:30';t.days[1].spots.splice(0,1);t.checklist=[];t.title='가상 부산 봄';});
  const b=edit(b0,t=>{t.expenses.push(spend('커피',9000,'m'));find2(t,'p3a').time='10:00';}),got=accept(a,send(b,MONEY));
  assert.deepEqual([got.on.sort(),got.off],[['expense:커피','spot:p3a'],[]]);
  assert.deepEqual([got.trip.expenses.find(e=>e.id==='저녁').amount,got.trip.expenses.some(e=>e.id==='투어'),find(got.trip,'p1a').time,find(got.trip,'p2a'),got.trip.title],[36000,false,'08:30',undefined,'가상 부산 봄']);
  // 둘 다 고친 칸은 보이되 골라 두지 않는다
  const both=edit(b0,t=>{Object.assign(t.expenses[0],{amount:33000,krw:33000});find2(t,'p1a').time='07:00';});const asked=update.compare(a,send(both,MONEY));
  assert.deepEqual([checked(asked),off(asked).sort()],[[],['expense:저녁','spot:p1a']]);assert.equal(asked.changes[0].note,'나도 고친 곳');
});
const find2=(trip,id)=>trip.days.flatMap(d=>d.spots).find(s=>s.id===id);
test('새로 더한 날로 옮긴 일정의 바뀐 칸도 보이고 반영된다',()=>{
  const a=original(),b=receive(send(a),'b'),next=edit(a,t=>{const [moved]=t.days[2].spots.splice(2,1);t.days.push({id:'D4',dayNum:4,date:'2030-05-04',city:'부산',title:'4일차',spots:[{...moved,time:'18:30',title:'가상 전망대 야경'}]});t.endDate='2030-05-04';});
  const payload=send(next),got=accept(b,payload);assert.deepEqual(got.on.sort(),['dates','day-add:D4','spot:p3c']);
  assert.deepEqual(got.result.changes.find(c=>c.id==='spot:p3c').details.map(d=>d.after),['18:30','가상 전망대 야경']);
  const spotNow=find(got.trip,'p3c');assert.deepEqual([spotNow.day,spotNow.time,spotNow.title],['D4','18:30','가상 전망대 야경']);assert.deepEqual(update.compare(got.trip,payload).changes,[]);
  // 내가 그사이 고친 일정이면 날만 옮기고 고친 칸은 묻는다
  const mine=accept(edit(b,t=>{find2(t,'p3c').time='16:00';}),payload);assert.deepEqual(mine.off,['spot:p3c']);assert.deepEqual([find(mine.trip,'p3c').day,find(mine.trip,'p3c').time],['D4','16:00']);
});
test('통화가 바뀐 지출은 지갑 연결을 풀고 그렇다고 알린다. 금액만 바뀌면 지갑도 따라간다',()=>{
  const a=withMoney(spend('점심',30,'a',{curr:'USD',krw:40000,paymentSource:'wallet_usd',walletCurr:'USD'}));Object.assign(a,{currency:'USD',activeCurrencies:['USD','KRW'],initialBalances:{USD:500}});
  const balance=trip=>wallets.calculate(trip).wallets.USD?.balance,b=receive(send(a,MONEY),'b');assert.equal(balance(a),470);
  const won=accept(a,send(edit(b,t=>{Object.assign(t.expenses[0],{amount:30000,curr:'KRW',krw:30000});}),MONEY));assert.equal(balance(won.trip),500);
  assert.deepEqual(won.result.changes[0].details.at(-1),{label:'지갑',before:'USD 지갑에서 냄',after:'지갑 연결을 풂'});assert.deepEqual([won.trip.expenses[0].amount,won.trip.expenses[0].curr,won.trip.expenses[0].krw],[30000,'KRW',30000]);
  const dollars=accept(a,send(edit(b,t=>{Object.assign(t.expenses[0],{amount:33,krw:44000});}),MONEY));assert.equal(balance(dollars.trip),467);
});
test('일정만 담은 사본이나 메모를 뺀 사본을 사이에 받아도 앞에 받은 지출과 메모를 기준으로 견준다',()=>{
  let a=withMoney(spend('저녁',30000),spend('택시',10000));find2(a,'p1a').memo='메모 1';let b=receive(send(a,MONEY),'b');
  a=edit(a,t=>{find2(t,'p1a').time='08:00';});b=accept(b,send(a)).trip;assert.equal(b.expenses.length,2);
  a=edit(a,t=>{t.expenses.shift();});const got=accept(b,send(a,MONEY));assert.deepEqual(got.on,['expense:저녁']);assert.deepEqual(got.trip.expenses.map(e=>e.id),['택시']);b=got.trip;
  a=edit(a,t=>{find2(t,'p1b').time='12:00';});b=accept(b,send(a,{},{brief:true})).trip;assert.equal(find(b,'p1a').memo,'메모 1');
  a=edit(a,t=>{find2(t,'p1a').memo='메모 2';t.days[0].spots.push(spot('new','20:00','가상 야시장',{memo:'새 메모'}));});b=accept(b,send(a,{},{brief:true})).trip;
  const full=accept(b,send(a));assert.deepEqual(full.on,['spot:p1a']);assert.deepEqual([find(full.trip,'p1a').memo],['메모 2']);
  assert.deepEqual(full.off,['spot:new']);assert.deepEqual(full.result.changes.find(c=>c.id==='spot:new').details,[{label:'메모',before:'없음',after:'새 메모'}]);
});
test('지출의 메모·분류·영수증은 내 것이다. 금액이 바뀌어도 남고, 붙인 지출을 지우자는 것은 골라 두지 않는다',()=>{
  const photo='data:image/png;base64,AAAA',a=withMoney(spend('저녁',30000)),b=edit(receive(send(a,MONEY),'b'),t=>{Object.assign(t.expenses[0],{memo:'내 메모',cat:'shopping',photos:[photo]});});
  const more=accept(b,send(edit(a,t=>{Object.assign(t.expenses[0],{amount:33000,krw:33000,memo:'보낸 쪽 메모'});}),MONEY));assert.deepEqual(more.on,['expense:저녁']);
  const kept=more.trip.expenses[0];assert.deepEqual([kept.amount,kept.krw,kept.memo,kept.cat,kept.photos],[33000,33000,'내 메모','shopping',[photo]]);
  const gone=update.compare(b,send(edit(a,t=>{t.expenses=[];}),MONEY));assert.deepEqual([checked(gone),off(gone),gone.changes[0].note],[[],['expense:저녁'],'메모나 영수증이 있는 지출']);
});
test('내 여행 날짜를 옮겼으면 더한 날도 내 날짜에 맞춘다',()=>{
  const a=original(),june=t=>{t.startDate='2030-06-10';t.endDate='2030-06-12';t.days.forEach((d,i)=>{d.date=`2030-06-${10+i}`;});},b=receive(send(a),'b'),payload=send(edit(a,t=>{t.days.push({id:'D4',dayNum:4,date:'2030-05-04',city:'부산',title:'4일차',spots:[spot('z','10:00','가상 새 곳')]});t.endDate='2030-05-04';}));
  const got=accept(edit(b,june),payload);assert.deepEqual([got.on,got.off],[['day-add:D4'],['dates']]);assert.deepEqual(got.trip.days.map(d=>[d.id,d.dayNum,d.date]).at(-1),['D4',4,'2030-06-13']);assert.deepEqual([got.trip.startDate,got.trip.endDate,got.trip.durationDays],['2030-06-10','2030-06-13',4]);
  assert.match(got.result.changes.find(c=>c.id==='day-add:D4').details[1].after,/^6\.13 /);assert.match(got.result.changes.find(c=>c.id==='day-add:D4').group.label,/6\.13/);
  // 날짜까지 고르면 보낸 쪽 날짜를 따른다
  assert.deepEqual(update.apply(edit(b,june),payload,['dates','day-add:D4']).days.map(d=>d.date),['2030-05-01','2030-05-02','2030-05-03','2030-05-04']);
  // 날짜를 미정으로 돌린 여행에도 맨 앞이 아니라 제자리에 들어간다
  const undated=accept({...b,startDate:'',endDate:'',isBucketlist:true,days:b.days.map((d,i)=>({...d,date:`Day ${i+1}`}))},payload);assert.deepEqual(undated.trip.days.map(d=>[d.id,d.dayNum]),[['D1',1],['D2',2],['D3',3],['D4',4]]);
});
test('합친 사람은 보낸 쪽이 지출을 더해도 다시 갈라지지 않고, 돌려보내도 한 사람이다',()=>{
  const a=edit(withMoney(spend('저녁',30000)),t=>{t.splitPeople[0].name='나';});let b=receive(send(a,MONEY),'b');assert.deepEqual(split.people(b).map(p=>p.name),['계획을 보낸 사람','가상 민지']);
  b=edit(b,t=>{t.splitPeople.push({id:'bMe',name:'나'},{id:'bA',name:'가상 언니'});t.splitSelfId='bMe';split.joinPeople(t,'m','bMe');split.joinPeople(t,'a','bA');});assert.deepEqual(split.people(b).map(p=>p.id),['bMe','bA']);
  const next=accept(b,send(edit(a,t=>{t.expenses.push(spend('택시',10000));}),MONEY));assert.deepEqual(next.on,['expense:택시']);assert.deepEqual(split.people(next.trip).map(p=>p.id),['bMe','bA']);
  assert.deepEqual(split.settle(next.trip).groups[0].people.map(p=>p.balance),[-20000,20000]);
  // 처음 만든 쪽에서도 사람이 늘지 않는다
  const back=accept(a,send(edit(b,t=>{t.expenses.push(spend('커피',8000,'bMe',{sharedWith:['bMe','bA']}));}),MONEY));assert.deepEqual(back.on,['expense:커피']);assert.deepEqual(split.people(back.trip).map(p=>p.id),['a','m']);assert.deepEqual([back.trip.expenses[0].paidBy,back.trip.expenses[0].sharedWith],['m',['m','a']]);
});
test('동행이 내가 받아들인 것을 도로 바꾸면 알리고, 내가 새로 고친 것은 옛 사본이 덮지 않는다',()=>{
  let a=original(),b=receive(send(a),'b');b=edit(b,t=>{find2(t,'p1a').time='10:00';});a=accept(a,send(b)).trip;assert.equal(find(a,'p1a').time,'10:00');
  b=edit(b,t=>{find2(t,'p1a').time='09:00';});assert.deepEqual(accept(a,send(b)).on,['spot:p1a']);
  // B가 내 새 판을 받은 뒤, 내가 또 고쳤다. B의 사본에 든 옛 값은 새 소식이 아니다.
  a=edit(a,t=>{find2(t,'p2a').time='11:00';});b=accept(b,send(a)).trip;a=edit(a,t=>{find2(t,'p2a').time='11:30';});b=edit(b,t=>{find2(t,'p2b').time='14:00';});
  const got=accept(a,send(b));assert.deepEqual([got.on,got.off],[['spot:p2b'],[]]);assert.equal(find(got.trip,'p2a').time,'11:30');
});
test('처음 만든 사람의 새 판을 동행이 대신 전해도 놓치지 않고, 옛 판을 전하면 덮지 않는다',()=>{
  const a1=original(),v1=send(a1),a2=edit(a1,t=>{find2(t,'p1a').time='08:00';}),v2=send(a2),c1=receive(v1,'c'),b2=accept(receive(v1,'b'),v2).trip;
  assert.deepEqual(accept(c1,send(edit(b2,t=>{find2(t,'p2a').time='10:10';}))).on,['spot:p1a','spot:p2a']);
  const c2=accept(c1,v2).trip,b1=edit(receive(v1,'b'),t=>{find2(t,'p3a').time='10:20';}),got=accept(c2,send(b1));assert.deepEqual([got.on,got.off],[['spot:p3a'],[]]);assert.equal(find(got.trip,'p1a').time,'08:00');
});
test('내가 보낸 옛 링크를 내가 다시 열면 아무것도 골라 두지 않고 기준으로 삼지 않는다',()=>{
  const a=original(),old=send(a),now=edit(a,t=>{find2(t,'p1a').time='08:00';t.days[1].spots.splice(0,1);}),result=update.compare(now,old);
  assert.deepEqual(checked(result),[]);assert.match(result.notices[0],/이 기기에서 보냈던 사본/);assert.deepEqual(update.apply(now,old,[]).shareSource.bases,{});
});
test('v2.8.7에서 받은 여행은 기준을 이어 쓰되 누가 보냈는지 몰라 지우기를 골라 두지 않는다',()=>{
  const a=original(),b=receive(send(a),'b'),{bases,...source}=b.shareSource,legacy=edit(b,t=>{t.shareSource={...source,base:bases.own.base};});
  const payload=send(edit(a,t=>{find2(t,'p1a').time='08:00';t.days[1].spots.splice(0,1);t.days[0].spots.push(spot('n','20:00','가상 새 곳'));})),got=accept(legacy,payload);
  assert.deepEqual([got.on,got.off.sort()],[['spot-add:n'],['spot:p1a','spot:p2a']]);assert.match(got.result.notices[0],/구별하지 못합니다/);
  // 한 번 받으면 그 뒤로는 확실히 가린다
  assert.ok(got.trip.shareSource.bases.own);assert.equal(got.trip.shareSource.base,undefined);
  assert.deepEqual(accept(got.trip,send(edit(a,t=>{find2(t,'p3a').time='07:00';t.days[1].spots.splice(0,1);t.days[0].spots.push(spot('n','20:00','가상 새 곳'));find2(t,'p1a').time='08:00';}))).on,['spot:p3a']);
});
test('v2.8.7이 보낸 답장은 고친 일정만 보이고 앞 값을 몰라 골라 두지 않는다',()=>{
  const a=original(),b=edit(receive(send(a),'b'),t=>{find2(t,'p1a').time='08:00';t.days[0].spots.push(spot('n','20:00','가상 새 곳'));}),{trail,...rest}=send(b),payload={...rest,ver:'v2.8.7',edited:{spots:['p1a','n']}};
  const got=accept(edit(a,t=>{find2(t,'p2a').time='11:00';}),payload);assert.deepEqual([got.on,got.off],[['spot-add:n'],['spot:p1a']]);assert.equal(got.result.changes.find(c=>c.id==='spot:p1a').note,'확인이 필요한 곳');
});
test('돌려보내는 사본에는 고친 칸의 이름과 표시만 적고 앞 값은 적지 않는다',()=>{
  const a=edit(withMoney(spend('저녁',30000)),t=>{find2(t,'p1a').memo='비밀 메모';}),b=edit(receive(send(a,MONEY),'b'),t=>{find2(t,'p1a').memo='새 메모';t.expenses[0].amount=1;}),plan=transfer.create(b,{},VER);
  assert.deepEqual(Object.keys(plan.trail),['from','at','spots']);assert.deepEqual(plan.trail.spots,{p1a:{memo:shares.mark('비밀 메모')}});assert.equal(JSON.stringify(plan.trail).includes('비밀'),false);
  assert.deepEqual(Object.keys(transfer.create(b,MONEY,VER).trail.expenses),['저녁']);assert.equal(transfer.create(a,{},VER).trail,undefined);
  assert.equal(link.slim(plan,{brief:true}).trail.spots,undefined);
});
test('기준은 최근에 보낸 여섯 사람까지만 두고, 먼저 보낸 판이 새 기준을 덮지 않는다',()=>{
  const a=original();let b=receive(send(a),'b');const early=send(edit(a,t=>{find2(t,'p1a').time='07:00';})),late=send(edit(a,t=>{find2(t,'p1a').time='07:30';}));
  b=accept(b,late).trip;const at=b.shareSource.bases.own.exportedAt;b=accept(b,early).trip;assert.equal(b.shareSource.bases.own.exportedAt,at);
  for(let i=0;i<8;i++)b=accept(b,{...send(a),trip:{...structuredClone(a),id:'peer'+i}}).trip;assert.deepEqual(Object.keys(b.shareSource.bases),['peer7','peer6','peer5','peer4','peer3','peer2']);
});
/* 인과 관계로 검사한다. 칸마다 '이 값을 적을 때 어떤 값들을 알고 있었나'를 따로 적어 두고 견준다.
 *   안전: 보낸 사람이 모르던 내 값을 덮는 변경은 골라 두지 않는다.
 *   빠짐없음: 내가 모르는 값을 보낸 사람이 내 값을 알고 적었으면 화면에 나온다. */
test('셋이 마구 고치고 주고받아도 모르는 값을 덮지 않고 새 값을 빠뜨리지 않는다',()=>{
  let seed=7,write=0;const pick=n=>(seed=(seed*1103515245+12345)%2147483648)%n,stats={checked:0,asked:0};
  for(let round=0;round<120;round++){
    const first=original(),ids=first.days.flatMap(d=>d.spots.map(s=>s.id)),known=Object.fromEntries(['own','b','c'].map(who=>[who,Object.fromEntries(ids.map(id=>[id,new Set(['-'])]))]));
    const trips={own:first};const v1=send(first);trips.b=receive(v1,'b');trips.c=receive(v1,'c');
    const valueOf=(trip,id)=>find2(trip,id).memo||'-';
    for(let step=0;step<14;step++){
      const who=['own','b','c'][pick(3)];
      for(let i=0;i<=pick(2);i++){const id=ids[pick(ids.length)],value='w'+(++write);trips[who]=edit(trips[who],t=>{find2(t,id).memo=value;});known[who][id]=new Set([...known[who][id],value]);}
      const to=['own','b','c'].filter(x=>x!==who)[pick(2)],payload=send(trips[who]),mine=trips[to],result=update.compare(mine,payload),rows=new Map(result.changes.filter(c=>c.spotId).map(c=>[c.spotId,c]));
      for(const id of ids){const have=valueOf(mine,id),come=valueOf(trips[who],id);if(have===come){assert.equal(rows.has(id),false);continue;}
        const row=rows.get(id),theyKnewMine=known[who][id].has(have),iKnowTheirs=known[to][id].has(come);
        if(row?.checked){stats.checked++;assert.ok(theyKnewMine,`${round}-${step} ${who}→${to} ${id}: ${come}가 ${have}를 말없이 덮는다`);}else if(row)stats.asked++;
        if(!iKnowTheirs)assert.ok(row,`${round}-${step} ${who}→${to} ${id}: 새 값 ${come}가 보이지 않는다(내 값 ${have})`);}
      const take=checked(result);trips[to]=update.apply(mine,payload,take,{now:Date.parse(tick())});
      for(const id of ids)known[to][id]=new Set([...known[to][id],...known[who][id]]);
    }
  }
  assert.ok(stats.checked>300&&stats.asked>50,JSON.stringify(stats));
});
test('셋이 일정을 넣고 빼고 옮기며 주고받아도 모르는 일정을 지우거나 뺀 일정을 되살리지 않는다',()=>{
  let seed=23,made=0;const pick=n=>(seed=(seed*1103515245+12345)%2147483648)%n,stats={removed:0,added:0};
  const idsOf=trip=>trip.days.flatMap(d=>d.spots.filter(s=>!s.removed).map(s=>s.id));
  for(let round=0;round<120;round++){
    const first=original(),v1=send(first),trips={own:first,b:receive(v1,'b'),c:receive(v1,'c')},known=Object.fromEntries(Object.keys(trips).map(who=>[who,new Set(idsOf(first))]));
    for(let step=0;step<14;step++){
      const who=['own','b','c'][pick(3)];
      trips[who]=edit(trips[who],t=>{for(let i=0;i<=pick(3);i++){const day=t.days[pick(t.days.length)],at=pick(day.spots.length+1),one=day.spots[at];
        switch(pick(5)){case 0:case 1:{const id='n'+(++made);day.spots.splice(at,0,spot(id,'11:00','가상 '+id));known[who].add(id);break;}case 2:if(one)one.removed=true;break;case 3:if(one)day.spots.splice(at,1);break;default:if(one){day.spots.splice(at,1);t.days[pick(t.days.length)].spots.push(one);}}}});
      const to=['own','b','c'].filter(x=>x!==who)[pick(2)],mine=trips[to],payload=send(trips[who]),result=update.compare(mine,payload);
      for(const c of result.changes.filter(c=>c.checked)){if(c.kind==='remove'){stats.removed++;assert.ok(known[who].has(c.spotId),`${round}-${step} ${who}→${to}: 모르는 ${c.spotId}를 지운다`);}if(c.kind==='add'){stats.added++;assert.ok(!known[to].has(c.spotId),`${round}-${step} ${who}→${to}: 뺀 ${c.spotId}를 되살린다`);}}
      const next=update.apply(mine,payload,checked(result),{now:Date.parse(tick())}),all=next.days.flatMap(d=>d.spots.map(s=>s.id));assert.equal(new Set(all).size,all.length);
      for(const id of idsOf(mine))if(!known[who].has(id))assert.ok(idsOf(next).includes(id),`${round}-${step} ${who}→${to}: ${id}가 사라졌다`);
      transfer.validateTrip(next);trips[to]=next;known[who].forEach(id=>known[to].add(id));
    }
  }
  assert.ok(stats.removed>50&&stats.added>300,JSON.stringify(stats));
});
test('동행이 반영하지 않고 둔 곳은 동행의 수정이 아니다. 내 새 값을 되돌리자고 골라 두지 않는다',()=>{
  const v1=withMoney(spend('저녁',30000),spend('택시',10000)),b0=receive(send(v1,MONEY),'b');
  const a=edit(v1,t=>{find2(t,'p1a').time='08:00';find2(t,'p1b').removed=true;t.days[1].spots.push(spot('n','20:00','가상 새 곳'));t.days[2].spots.splice(0,1);t.title='가상 부산 봄';Object.assign(t.expenses[0],{amount:36000,krw:36000});t.expenses[1]=spend('커피',5000);t.startDate='2030-05-11';t.endDate='2030-05-13';t.days.forEach((d,i)=>{d.date=`2030-05-1${i+1}`;});});
  const payload=send(a,MONEY),b=update.apply(b0,payload,[],{now:Date.parse(tick())}); // 아무것도 고르지 않았다
  const back=update.compare(a,send(edit(b,t=>{find2(t,'p2a').time='10:00';}),MONEY));
  assert.deepEqual(checked(back),['spot:p2a']);assert.ok(off(back).length>=9);for(const c of back.changes.filter(c=>c.id!=='spot:p2a'))assert.equal(c.note,'보낸 쪽이 반영하지 않은 곳',c.id);
  // 그 뒤에 동행이 직접 고치면 동행의 수정이다
  assert.ok(checked(update.compare(a,send(edit(b,t=>{find2(t,'p1a').time='07:00';}),MONEY))).includes('spot:p1a'));
  // 다음 판을 받아 그 값이 그대로면 계속 '반영하지 않은 곳'이다
  const again=update.compare(a,send(accept(b,send(a,MONEY)).trip,MONEY));assert.deepEqual(checked(again),[]);assert.ok(again.changes.every(c=>c.note==='보낸 쪽이 반영하지 않은 곳'));
});
