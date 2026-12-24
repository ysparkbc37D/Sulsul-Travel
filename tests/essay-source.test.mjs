/* 여행 기록에서 에세이 엮기(domain/essay-source.js), 에세이 보낼 글·찾기, 여행 이야기에 넣는 에세이, v2.8.5 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
for(const name of ['trip-adapter','travel-records','trip-dates','live-itinerary','trip-text'])require(`../js/domain/${name}.js`);
const source=require('../js/domain/essay-source.js'),essays=require('../js/domain/travel-essays.js'),search=require('../js/domain/record-search.js'),story=require('../js/domain/travel-story.js');
const PIXEL='data:image/png;base64,iVBORw0KGgo=';
const moment=(id,date,dayIndex,time,text,photos=0,activityLink=null)=>({id,date,dayIndex,time,text,photos:Array(photos).fill(PIXEL),mediaIds:[],activityLink});
const trip=()=>({id:'t',title:'가상 여행',startDate:'2030-08-01',endDate:'2030-08-03',countries:['일본'],cities:['오사카'],
  days:[{id:'d1',dayNum:1,date:'2030-08-01',city:'오사카',title:'오사카 · Day 1',spots:[{id:'s1',title:'오사카성',time:'09:00',recordId:'r1'}]},{id:'d2',dayNum:2,date:'2030-08-02',city:'오사카',title:'2일차 비 오는 날',spots:[]},{id:'d3',dayNum:3,date:'2030-08-03',city:'교토',title:'교토',spots:[]}],
  activityRecords:{r1:{id:'r1',originalText:'원래 쓴 문장',text:'승인한 문장',aiDraftAcceptedAt:'2030-08-01T12:00:00Z',photos:[PIXEL],context:{title:'오사카성',date:'2030-08-01',time:'09:00'}}},
  momentEntries:[moment('m2','2030-08-01',0,'13:20','강가에 앉았다.\n바람이 불었다.',2,{title:'도톤보리',time:'13:00'}),moment('m1','2030-08-01',0,'07:40','골목이 조용하다.'),moment('m3','2030-08-01',0,'19:00','',1),moment('m4','2030-08-02',1,'10:00','비가 왔다.'),moment('m0','2030-07-31',0,'22:00','짐을 다 쌌다.'),moment('m5','2030-08-03',2,'11:00','길을 잃었다.')],
  journals:{0:{id:'j1',text:'많이 걸었다.',photos:[]}}});
const all=groups=>({texts:new Set(groups.flatMap(g=>g.items.map(i=>i.id))),photos:new Set(groups.flatMap(g=>g.items.flatMap(i=>Array.from({length:i.photoCount},(_,n)=>source.photoKey(i,n)))))});

test('날마다 시각 순서로 모으고 하루 회고는 그날 끝, 일정에 없는 날짜는 제자리에 둔다',()=>{
  const value=trip(),before=JSON.stringify(value),groups=source.groups(value);
  assert.equal(JSON.stringify(value),before,'원래 기록을 바꾸지 않는다');
  assert.deepEqual(groups.map(g=>g.heading),['7월 31일(수)','1일차 · 8월 1일(목) · 오사카','2일차 · 8월 2일(금) · 오사카','3일차 · 8월 3일(토) · 교토']);
  assert.deepEqual(groups[1].items.map(i=>[i.time,i.place,i.kind,i.photoCount]),[['07:40','','moment',0],['09:00','오사카성','activity',1],['13:20','도톤보리','moment',2],['19:00','','moment',1],['','','reflection',0]]);
  assert.equal(groups[1].items[1].text,'승인한 문장','화면에 보이는 글을 옮긴다');
});
test('저장하지 않은 하루 회고는 저장한 글보다 먼저 쓰고, 지운 글은 옮기지 않는다',()=>{
  const last=drafts=>source.groups(trip(),{drafts})[1].items.at(-1);
  assert.equal(last({0:'지금 쓰는 글'}).text,'지금 쓰는 글');assert.equal(last({0:''}).kind,'moment');
  const fresh=source.groups(trip(),{drafts:{2:'셋째 날 회고',9:'없는 날'}}).at(-1);
  assert.deepEqual(fresh.items.map(i=>i.text),['길을 잃었다.','셋째 날 회고']);
});
test('기록이 없는 여행과 글·사진이 없는 기록은 고를 것이 없다',()=>{
  assert.deepEqual(source.groups({id:'x',days:[{id:'d',date:'2030-08-01',spots:[]}],momentEntries:[{id:'m',date:'2030-08-01',text:' ',photos:[],mood:'good'}]}),[]);
  assert.deepEqual(source.groups(null),[]);
  assert.deepEqual(source.compose(trip(),source.groups(trip())),{text:'',texts:0,photos:[],firstLine:'',day:null});
});
test('하루만 고르면 날짜 줄이 없고 그날 제목을, 여러 날이면 날짜 줄과 여행 이름을 쓴다',()=>{
  const value=trip(),groups=source.groups(value),one=source.compose(value,[groups[1]],all([groups[1]]));
  assert.equal(one.text,'07:40\n골목이 조용하다.\n\n09:00 오사카성\n승인한 문장\n\n13:20 도톤보리\n강가에 앉았다.\n바람이 불었다.\n\n많이 걸었다.');
  assert.deepEqual([one.texts,one.photos.length,one.firstLine],[4,4,'골목이 조용하다.']);
  assert.deepEqual(one.day,{date:'2030-08-01',city:'오사카',title:''},'앱이 붙인 제목은 쓰지 않는다');
  const plain=source.compose(value,groups.slice(1),{...all(groups.slice(1)),labels:false});
  assert.match(plain.text,/^8월 1일\(목\) 오사카\n\n골목이 조용하다\.\n\n승인한 문장/);assert.doesNotMatch(plain.text,/07:40|도톤보리/);
  assert.match(plain.text,/8월 2일\(금\) 오사카\n\n비가 왔다\.\n\n8월 3일\(토\) 교토\n\n길을 잃었다\.$/);
  assert.deepEqual(plain.day,{date:'2030-08-01',city:'',title:'가상 여행'},'도시가 여럿이면 지역을 잇지 않는다');
  assert.equal(source.compose(value,[groups[2]],all([groups[2]])).day.title,'비 오는 날');
});
test('사진만 골라도 엮고 사진은 원래 항목과 순번으로 돌려준다',()=>{
  const value=trip(),groups=source.groups(value),item=groups[1].items[2];
  const picked=source.compose(value,groups,{texts:new Set(),photos:new Set([source.photoKey(item,1)])});
  assert.equal(picked.text,'');assert.deepEqual(picked.photos,[{entry:value.momentEntries[0],index:1}]);
});
test('기록에서 만든 초안: 한 줄은 첫 글, 빈 글로 시작하면 한 줄도 비운다',()=>{
  const value=trip(),groups=source.groups(value),picked=source.compose(value,[groups[1]],all([groups[1]]));
  const draft=essays.buildDraftFromJournal({trip:value,day:picked.day,text:picked.text,photos:[PIXEL],oneLine:picked.firstLine});
  assert.deepEqual([draft.title,draft.oneLine,draft.tripId,draft.date,draft.photos.length,draft.visibility],['오사카에서 남긴 기록','골목이 조용하다.','t','2030-08-01',1,'private']);
  assert.equal(essays.buildDraftFromJournal({trip:value,day:value.days[2]}).oneLine,'');
  // 본문에 이미 든 한 줄을 되풀이하지 않는다.
  const local=essays.buildLocalDraftProposal({oneLine:draft.oneLine,currentBody:draft.body,mode:'expand'});
  assert.equal(local.split('골목이 조용하다.').length-1,1);
});
test('보낼 글에는 제목·날짜·지역·본문만 담는다',()=>{
  const essay={title:'골목의 아침',date:'2030-08-01',body:'첫 문단\n\n둘째 문단',oneLine:'한 줄',tags:['비밀태그'],visibility:'private',photos:[PIXEL]};
  assert.equal(essays.shareText(essay,{place:'오사카'}),'골목의 아침\n2030년 8월 1일 · 오사카\n\n첫 문단\n\n둘째 문단');
  assert.equal(essays.shareText({...essay,body:''}),'골목의 아침\n2030년 8월 1일\n\n한 줄');
});
test('에세이 찾기: 낱말이 모두 맞아야 하고 예시는 빼며 제목이 맞는 글이 먼저다',()=>{
  const list=[{id:'a',title:'비 오는 교토',body:'우산을 샀다',date:'2030-08-03',tags:[]},{id:'b',title:'우산 하나',body:'교토의 비',date:'2030-08-01',tags:['비']},{id:'c',title:'우산 교토',body:'',date:'2030-08-02',isSample:true}];
  const ids=query=>search.findEssays(list,query).map(hit=>hit.essay.id);
  assert.deepEqual(ids('우산 교토'),['a','b']);assert.deepEqual(ids('우산 하나'),['b']);assert.deepEqual(ids('교토 8월'),['a','b']);assert.deepEqual(ids('비'),[],'한 글자는 찾지 않는다');assert.deepEqual(ids('바다'),[]);assert.deepEqual(search.findEssays(null,'우산'),[]);
  let state=essays.createEssay(null,{title:'비 오는 교토',body:'우산을 샀다'}).state;
  assert.equal(essays.listEssays(state,{query:'교토 우산'}).length,1);assert.equal(essays.listEssays(state,{query:'교토 바다'}).length,0);
});
test('여행 이야기에는 고른 에세이만 지출 부록 앞에 들어가고 기록 수와 출처는 그대로다',()=>{
  const value=trip(),list=[{id:'e1',title:'첫 <글>',date:'2030-08-01',body:'본문 하나',photos:[PIXEL]},{id:'e2',title:'둘째 글',date:'2030-08-02',body:'본문 둘',photos:[]}];
  const plain=story.build(value),none=story.build(value,{essays:list}),one=story.build(value,{essays:list,essayIds:['e1','gone']});
  assert.deepEqual(none.essays,[]);assert.doesNotMatch(story.renderHtml(none)+story.toText(none),/여행 에세이|본문 하나/);
  assert.deepEqual(one.selection.essayIds,['e1']);assert.deepEqual(one.stats,plain.stats);assert.deepEqual(one.manifest,plain.manifest);
  const html=story.renderHtml(one,{includeStyles:false});
  assert.match(html,/첫 &lt;글&gt;/);assert.doesNotMatch(html,/본문 둘/);assert.ok(html.indexOf('여행 에세이')<html.indexOf('지출 부록'));assert.match(html,/에세이 사진 1/);
  assert.match(story.toMarkdown(one),/## 여행 에세이\n\n### 첫 &lt;글&gt;\n\n2030\\-08\\-01\n\n본문 하나\n\n!\[에세이 사진 1\]/);
  assert.equal(story.build(value,{essays:list,essayIds:['e1'],includePhotos:false}).essays[0].photos.length,0);
});
