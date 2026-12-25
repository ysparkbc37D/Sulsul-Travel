/* 함께 쓴 돈 나누기(SulsulTravel.ExpenseSplit, v2.8.7)의 계산을 검사한다. 모두 가상 자료다. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const load=createRequire(import.meta.url);
const split=load('../js/domain/expense-split.js'),wallets=load('../js/domain/currency-wallets.js'),transfer=load('../js/domain/trip-transfer.js');
const people=[{id:'a',name:'나'},{id:'b',name:'가상 민지'},{id:'c',name:'가상 준호'}];
const spend=(id,amount,paidBy,sharedWith,extra={})=>({id,title:'가상 '+id,amount,curr:'KRW',krw:amount,type:'expense',date:'2030-08-01',paidBy,sharedWith,...extra});
const trip=(expenses,extra={})=>({id:'t',title:'가상 여행',currency:'KRW',days:[],splitPeople:people,splitSelfId:'a',expenses,...extra});
const byId=(group,id)=>group.people.find(row=>row.id===id);

test('낸 사람과 함께한 사람이 모두 있어야 나눈 지출이고 수입은 나누지 않는다',()=>{
  assert.equal(split.isShared(spend('x',100,'a',['a','b'])),true);
  for(const wrong of [spend('x',100,'',['a']),spend('x',100,'a',[]),spend('x',100,'a',undefined),spend('x',100,'a',['']),spend('x',100,'a',['b'],{type:'income'}),{amount:100},null])assert.equal(split.isShared(wrong),false);
});
test('똑같이 나누고 나머지는 낸 사람이 맡아 차이의 합이 늘 0이다',()=>{
  const {groups:[group],shared,unshared}=split.settle(trip([spend('저녁',10000,'a',['a','b','c']),spend('혼자',5000,undefined,undefined)]));
  assert.deepEqual([shared,unshared,group.total,group.count],[1,1,10000,1]);
  assert.deepEqual(byId(group,'a'),{id:'a',name:'나',paid:10000,share:3334,balance:6666});assert.equal(byId(group,'b').balance,-3333);
  assert.equal(group.people.reduce((sum,row)=>sum+row.balance,0),0);
  assert.deepEqual(group.transfers,[{from:'b',to:'a',amount:3333},{from:'c',to:'a',amount:3333}]);
  // 낸 사람이 함께하지 않았으면 첫 사람이 나머지를 맡는다.
  const gift=split.settle(trip([spend('선물',10001,'a',['b','c'])])).groups[0];assert.deepEqual([byId(gift,'b').share,byId(gift,'c').share,byId(gift,'a').balance],[5001,5000,10001]);
});
test('서로 낸 돈을 상계하고 보내는 횟수는 사람 수보다 적다',()=>{
  const {groups:[group]}=split.settle(trip([spend('숙소',90000,'a',['a','b','c']),spend('저녁',30000,'b',['a','b','c']),spend('택시',12000,'c',['b','c'])]));
  assert.deepEqual(group.transfers,[{from:'c',to:'a',amount:34000},{from:'b',to:'a',amount:16000}]);
  const names=Array.from({length:9},(_,i)=>({id:'p'+i,name:'가상 '+i}));let seed=7;const next=n=>(seed=(seed*1103515245+12345)%2147483648)%n;
  for(let round=0;round<60;round++){
    const list=Array.from({length:1+next(12)},(_,i)=>spend('e'+i,1+next(99999),'p'+next(9),names.filter(()=>next(3)).map(p=>p.id).concat('p'+next(9))));
    const result=split.settle(trip(list,{splitPeople:names,splitSelfId:'p0'})).groups[0];
    assert.equal(result.people.reduce((sum,row)=>sum+row.balance,0),0);assert.equal(result.people.reduce((sum,row)=>sum+row.share,0),result.total);assert.ok(result.transfers.length<names.length);
    const left=new Map(result.people.map(row=>[row.id,row.balance]));for(const move of result.transfers){assert.ok(move.amount>0);left.set(move.from,left.get(move.from)+move.amount);left.set(move.to,left.get(move.to)-move.amount);}
    assert.ok([...left.values()].every(value=>value===0));
  }
});
test('외화는 저장된 원화 환산액으로 셈하고 통화별로도 볼 수 있다. 센트까지 맞는다',()=>{
  const t=trip([spend('초밥',10000,'b',['a','b'],{curr:'JPY',krw:92000}),spend('커피',10.01,'a',['a','b'],{curr:'USD',krw:13514})]);
  assert.deepEqual(split.settle(t).groups.map(g=>[g.curr,g.total]),[['KRW',105514]]);assert.deepEqual(split.settle(t).groups[0].transfers,[{from:'a',to:'b',amount:39243}]);
  const each=split.settle(t,{byCurrency:true}).groups;assert.deepEqual(each.map(g=>[g.curr,g.total,g.transfers]),[['JPY',10000,[{from:'a',to:'b',amount:5000}]],['USD',10.01,[{from:'b',to:'a',amount:5}]]]);
  assert.deepEqual([byId(each[1],'a').share,byId(each[1],'b').share],[5.01,5]);
});
test('셈할 수 없는 금액은 건수로 알리고 목록에서 빠진 사람도 셈에 넣는다',()=>{
  const result=split.settle(trip([spend('환산 없음',50,'a',['a','b'],{curr:'USD',krw:undefined}),spend('0원',0,'a',['b']),spend('모르는 사람',2000,'z',['a','z'])]));
  assert.equal(result.skipped,2);assert.equal(byId(result.groups[0],'z').name,'이름 없는 동행');assert.deepEqual(result.groups[0].transfers,[{from:'a',to:'z',amount:1000}]);
  assert.deepEqual(split.settle(trip([])),{shared:0,unshared:0,skipped:0,groups:[]});assert.equal(split.uses(trip([spend('x',10,'a',['b'])]),'b'),1);assert.equal(split.uses(trip([spend('x',10,'a',['b'])]),'c'),0);
});
test('동행이 낸 지출은 내 지갑에서 빼지 않는다. 나누지 않은 지출은 예전 그대로다',()=>{
  const paid=(extra,self='a')=>wallets.calculate(trip([spend('x',10000,undefined,undefined,{paymentSource:'wallet_krw',walletCurr:'KRW',...extra})],{budget:100000,splitSelfId:self})).wallets.KRW.balance;
  assert.equal(paid({}),90000);assert.equal(paid({paidBy:'a',sharedWith:['a','b']}),90000);assert.equal(paid({paidBy:'b',sharedWith:['a','b']}),100000);
  assert.equal(paid({paidBy:'b',sharedWith:['a','b']},'b'),90000);assert.equal(paid({paidBy:'b',sharedWith:[]}),90000);assert.equal(paid({paidBy:'a',sharedWith:['a']},null),100000);
});
test('보내는 글에는 나 대신 적어 둔 이름을 쓴다',()=>{
  const t=trip([spend('저녁',10000,'a',['a','b'])],{splitPeople:[{id:'a',name:'가상 영상'},people[1]]});
  assert.equal(split.nameOf(t,'a'),'나');assert.equal(split.summaryText(t,t.expenses[0]),'나 냄 · 2명');
  assert.equal(split.toText(t),'[가상 여행] 함께 쓴 돈 정산\n\n모두 ₩10,000 (지출 1건)\n· 가상 영상: 낸 돈 ₩10,000, 쓴 몫 ₩5,000\n· 가상 민지: 낸 돈 ₩0, 쓴 몫 ₩5,000\n가상 민지 → 가상 영상 ₩5,000');
  assert.equal(split.eachText(10000,'KRW',3),'한 사람 약 ₩3,333');assert.equal(split.eachText(9000,'KRW',3),'한 사람 ₩3,000');assert.equal(split.eachText('',"KRW",3),'');
});
test('사본에는 함께 쓴 지출만 고를 수 있고 누가 나인지는 보내지 않는다',()=>{
  const t=trip([spend('저녁',10000,'a',['a','b'],{paymentSource:'wallet_krw'}),spend('혼자 산 선물',7000,undefined,undefined)],{exchanges:[{id:'x',fromCurr:'KRW',toCurr:'JPY',fromAmount:1,toAmount:1}],initialBalances:{KRW:500000}});
  const shared=transfer.create(t,{finances:'shared'}),encoded=JSON.stringify(shared);
  assert.deepEqual(shared.trip.expenses.map(e=>e.title),['가상 저녁']);assert.deepEqual(shared.scope,{journals:false,finances:true,money:'shared'});
  for(const hidden of ['splitSelfId','혼자 산 선물','500000'])assert.equal(encoded.includes(hidden),false,hidden);assert.deepEqual(shared.trip.exchanges,[]);
  assert.deepEqual(shared.trip.splitPeople[0],{id:'a',name:'계획을 보낸 사람'});assert.equal(t.splitPeople[0].name,'나');
  // 정산에 쓰이지 않는 칸(메모·영수증·결제 수단·지갑)은 빼고, 모두 보내기를 고르면 함께 간다
  const own={memo:'카드 끝자리 1234',photos:['data:image/png;base64,AAAA'],primaryPhotoIndex:0,payMethod:'card',paymentSource:'wallet_krw',walletCurr:'KRW'},mine=trip([spend('저녁',10000,'a',['a','b'],own)]);
  assert.deepEqual(Object.keys(own).filter(key=>key in transfer.create(mine,{finances:'shared'}).trip.expenses[0]),[]);assert.equal(transfer.create(mine,{finances:true}).trip.expenses[0].memo,own.memo);assert.equal(mine.expenses[0].memo,own.memo);
  const plain=transfer.create(t);assert.equal(plain.trip.splitPeople,undefined);assert.deepEqual(plain.trip.expenses,[]);
  const all=transfer.parse(JSON.stringify(transfer.create(t,{finances:true}))).trip;assert.equal(all.expenses.length,2);assert.equal(all.splitPeople.length,3);assert.deepEqual(all.expenses[0].sharedWith,['a','b']);
  for(const broken of [{splitPeople:{}},{splitPeople:[{id:'a'}]},{splitPeople:[null]},{expenses:[{...spend('x',1,3,['a'])}]},{expenses:[{...spend('x',1,'a','a')}]}])assert.throws(()=>transfer.validateTrip({...t,...broken}));
});
test('받은 사람은 ID로 맞추고 ID가 달라도 이름이 같으면 같은 사람이다',()=>{
  const mine=[{id:'m1',name:'나'},{id:'m2',name:'가상 민지'}],{people:merged,idOf}=split.mergePeople(mine,[{id:'t1',name:'계획을 보낸 사람'},{id:'t2',name:'가상 민지'},{id:'m1',name:'가상 영상'}]);
  assert.equal(idOf('t2'),'m2');assert.equal(idOf('t1'),'t1');assert.equal(idOf('m1'),'m1');assert.deepEqual(merged.map(p=>p.id),['m1','m2','t1']);assert.equal(merged[0].name,'나');assert.equal(mine.length,2);
  assert.equal(split.mergePeople([{id:'t1',name:'계획을 보낸 사람'}],[{id:'t1',name:'가상 영상'}]).people[0].name,'가상 영상');
});
test('이름을 적지 않은 나는 보내는 글에서 받는 사람으로 읽히지 않는다',()=>{
  const t=trip([spend('저녁',10000,'a',['a','b'])],{splitPeople:[{id:'a',name:'나'},people[1]]});assert.equal(split.unnamedSelf(t),true);
  assert.match(split.toText(t),/^· 이 글을 보낸 사람: 낸 돈/m);assert.match(split.toText(t),/가상 민지 → 이 글을 보낸 사람 ₩5,000/);assert.equal(split.unnamedSelf({...t,splitSelfId:'b'}),false);
});
test('두 번 들어간 같은 사람을 합치면 낸 돈과 몫이 한 사람에게 모인다',()=>{
  const t=trip([spend('저녁',9000,'a',['a','b','c']),spend('택시',4000,'b',['b','c']),spend('혼자',500,undefined,undefined)],{splitPeople:[{id:'a',name:'나'},{id:'b',name:'가상 민지'},{id:'c',name:'가상 준호'}]});
  const before=JSON.stringify(t.expenses),old=t.expenses,joined=split.joinPeople(t,'a','b');assert.equal(JSON.stringify(old),before);
  assert.deepEqual(joined.expenses.map(e=>[e.paidBy,e.sharedWith]),[['b',['b','c']],['b',['b','c']],[undefined,undefined]]);assert.equal(joined.splitSelfId,'b');assert.deepEqual(joined.splitPeople.map(p=>p.id),['b','c']);
  assert.deepEqual(split.settle(joined).groups[0].transfers,[{from:'c',to:'b',amount:6500}]);
});
