/* 함께 쓴 돈: 지출 입력창의 나누기 칸과 정산 창(SulsulTravel.ExpenseSplitUI)을 실제 버튼으로 검사한다 (v2.8.7).
 * 가상 주소(travel.test)에서 앱 파일만 내려주고 다른 외부 요청은 막는다. 사용자 데이터를 쓰지 않는다.
 * - 켜지 않으면 지출에 아무 칸도 더하지 않는다. 낸 사람·함께한 사람·이름은 저장하고 다시 열어도 그대로다.
 * - 동행이 낸 지출은 내 지갑에서 빼지 않는다. 앱이 닫혀도 고른 사람을 되살린다.
 * - 정산 창은 누가 누구에게 얼마를 보낼지 보이고, 글로 복사하며, 같은 사람을 한 사람으로 합친다. */
const {chromium}=require('./helpers/playwright.cjs');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const types={'.html':'text/html','.js':'application/javascript','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml','.woff2':'font/woff2'};
const trip=id=>({id,title:'가상 여행 '+id,startDate:'2030-08-01',endDate:'2030-08-01',durationDays:1,countries:['일본'],cities:['오사카'],currency:'JPY',activeCurrencies:['KRW','JPY'],status:'upcoming',initialBalances:{KRW:1000000},
  days:[{id:id+'-d',dayNum:1,date:'2030-08-01',city:'오사카',title:'1일차',spots:[{id:id+'-s',time:'10:00',title:'가상 성',cat:'tour'}]}],checklist:[],expenses:[],journals:{}});
(async()=>{const browser=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{})});const result={};
try{
  const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'}),errors=[],dialogs=[];
  await context.route('**/*',route=>{const u=new URL(route.request().url());if(u.hostname!=='travel.test')return route.abort();
    const file=path.resolve(root,'.'+u.pathname.replace(/\/$/,'/index.html'));if(!file.startsWith(root+path.sep))return route.fulfill({status:403,body:''});
    fs.readFile(file,(e,b)=>e?route.fulfill({status:404,body:''}):route.fulfill({status:200,contentType:types[path.extname(file)]||'application/octet-stream',body:b}));});
  const start=async()=>{const page=await context.newPage();page.setDefaultTimeout(8000);page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&!/Failed to load resource/.test(m.text()))errors.push(m.text());});
    page.on('dialog',d=>{dialogs.push(d.message());return d.accept();});
    await page.addInitScript(()=>{Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async v=>{if(window.__noCopy)throw new Error('막힘');window.__copied=v;}}});});
    await page.goto('https://travel.test/',{waitUntil:'networkidle'});await page.waitForFunction(()=>window.SulsulShell?.started);await page.addStyleTag({content:'*,*::before,*::after{transition:none!important;animation:none!important}'});return page;};
  let page=await start();
  await page.evaluate(async list=>{State.trips=await TripRepository.saveAll(list);State.activeTripId='a';switchView('workspace');switchTab('expenses');},[trip('a'),trip('b')]);
  const expenses=()=>page.evaluate(()=>getActiveTrip().expenses),people=()=>page.evaluate(()=>[getActiveTrip().splitPeople?.map(p=>p.name),getActiveTrip().splitPeople?.find(p=>p.id===getActiveTrip().splitSelfId)?.name]);
  const krw=()=>page.evaluate(()=>SulsulTravel.CurrencyWallets.calculate(getActiveTrip()).wallets.KRW.balance);
  const add=async(title,amount,curr='KRW')=>{await page.evaluate(()=>SulsulTravel.ExpenseEditor.openAdd());await page.evaluate(c=>SulsulTravel.ExpenseEditor.selectCurrency(c),curr);await page.fill('#exp-form-title',title);await page.fill('#exp-form-amount',String(amount));};
  const save=async()=>{await page.click('#exp-form-submit-btn');await page.waitForFunction(()=>document.getElementById('modal-expense').classList.contains('sheet-closed'));await page.waitForTimeout(360);};
  const chip=(role,name)=>page.locator(`#exp-split [data-role="${role}"]`,{hasText:new RegExp(`^${name}$`)}),pressed=role=>page.evaluate(role=>[...document.querySelectorAll(`#exp-split [data-role="${role}"][aria-pressed="true"]`)].map(e=>e.textContent),role);
  const walletShown=()=>page.isVisible('#exp-form-wallet-section');

  // 1) 켜지 않은 지출에는 아무 칸도 생기지 않는다.
  await add('가상 혼자 점심',10000);assert.equal(await page.isVisible('#exp-split-body'),false);await save();
  const plain=(await expenses())[0];assert.deepEqual(['paidBy','sharedWith'].filter(k=>k in plain),[]);assert.equal(await page.evaluate(()=>'splitPeople' in getActiveTrip()),false);

  // 2) 켜면 내가 낸 것으로 시작한다. 동행이 없으면 저장하지 않고 까닭을 알린다. 적어 둔 이름은 저장할 때 함께 들어간다.
  await add('가상 저녁',30000);await page.click('#exp-split .trip-text-check');assert.deepEqual([await pressed('payer'),await pressed('member'),await page.evaluate(()=>document.activeElement.id)],[['나'],['나'],'exp-split-name']);
  await page.click('#exp-form-submit-btn');await page.waitForFunction(()=>/한 명 더 골라/.test(document.getElementById('exp-split-message')?.textContent));assert.equal((await expenses()).length,1);
  await page.fill('#exp-split-name','  민지 ');await page.keyboard.press('Enter');assert.deepEqual([await pressed('member'),await page.textContent('#exp-split-each')],[['나','민지'],'한 사람 ₩15,000']);
  await page.fill('#exp-split-name','민지');await page.click('[data-on-click="split.formAdd"]');assert.match(await page.textContent('#exp-split-message'),/이미 있습니다/);
  await page.fill('#exp-split-name','준호 <3 &amp; J');await save();
  const dinner=(await expenses())[0];assert.equal(dinner.sharedWith.length,3);assert.deepEqual(await people(),[['나','민지','준호 <3 &amp; J'],'나']);
  assert.match(await page.textContent('.expense-entry .split-badge'),/^나 냄 · 3명$/);

  // 3) 다음 지출은 지난번 사람들로 시작한다. 동행이 낸 돈은 내 지갑에서 빼지 않는다.
  const wallet=await krw();assert.equal(wallet,960000);
  await add('가상 택시',9001);await page.click('#exp-split .trip-text-check');assert.equal((await pressed('member')).length,3);assert.equal(await page.textContent('#exp-split-each'),'한 사람 약 ₩3,000');assert.equal(await walletShown(),true);
  await chip('payer','민지').click();assert.deepEqual([await walletShown(),await page.isVisible('#exp-split-wallet-note'),await page.evaluate(()=>document.activeElement.textContent)],[false,true,'민지']);
  await chip('member','준호 <3 &amp; J').click();assert.deepEqual(await pressed('member'),['나','민지']);await save();
  assert.equal(await krw(),wallet);assert.match(await page.textContent('.expense-entry'),/민지 냄 · 2명/);assert.equal(await page.locator('.expense-entry').first().locator('text=한국 카드').count(),0);

  // 4) 다시 열면 그대로이고, 그냥 닫으면 묻지 않는다. 끄고 저장하면 나눈 표시가 사라진다.
  await page.evaluate(()=>SulsulTravel.ExpenseEditor.openEdit(0));await page.waitForTimeout(360);assert.deepEqual([await pressed('payer'),await pressed('member')],[['민지'],['나','민지']]);
  await page.evaluate(()=>closeModal('modal-expense'));assert.deepEqual([dialogs,await page.evaluate(()=>document.getElementById('modal-expense').classList.contains('sheet-closed'))],[[],true]);
  await page.waitForTimeout(360);await page.evaluate(()=>SulsulTravel.ExpenseEditor.openEdit(2));await page.waitForTimeout(360);await page.click('#exp-split .trip-text-check');await save();
  assert.deepEqual([(await expenses())[2].sharedWith.length,(await expenses())[2].title],[2,'가상 혼자 점심']); // 가장 최근에 나눈 사람들로 시작한다
  await page.evaluate(()=>SulsulTravel.ExpenseEditor.openEdit(2));await page.waitForTimeout(360);await page.click('#exp-split .trip-text-check');await save();assert.equal('sharedWith' in (await expenses())[2],false);
  // 수입에는 나누기가 없다.
  await add('가상 환급',5000);await page.click('#exp-split .trip-text-check');await page.click('#exp-form-type-income');assert.equal(await page.isVisible('#exp-split'),false);await save();assert.equal('paidBy' in (await expenses())[0],false);

  // 5) 외화 지출을 쓰다가 앱이 닫혀도 고른 사람과 새 이름을 되살린다.
  await add('가상 입장권',3000,'JPY');await page.click('#exp-split .trip-text-check');await chip('payer','민지').click();await page.fill('#exp-split-name','서연');await page.click('[data-on-click="split.formAdd"]');await page.waitForTimeout(700);
  await page.close();page=await start();await page.click('#draft-bar-resume');await page.waitForFunction(()=>!document.getElementById('modal-expense').classList.contains('sheet-closed'));
  assert.deepEqual([await pressed('payer'),await pressed('member'),await page.inputValue('#exp-form-amount')],[['민지'],['나','민지','서연'],'3000']);await page.waitForTimeout(360);await save();
  assert.deepEqual((await people())[0],['나','민지','준호 <3 &amp; J','서연']);
  // '함께 쓴 돈'을 끄고 앱이 닫혔으면 이어 써도 꺼져 있다(v2.8.8).
  await page.evaluate(()=>SulsulTravel.ExpenseEditor.openEdit(0));await page.waitForTimeout(360);assert.equal(await page.isVisible('#exp-split-body'),true);await page.click('#exp-split .trip-text-check');await page.fill('#exp-form-memo','가상 메모');await page.waitForTimeout(700);
  await page.close();page=await start();await page.click('#draft-bar-resume');await page.waitForFunction(()=>!document.getElementById('modal-expense').classList.contains('sheet-closed'));
  assert.deepEqual([await page.inputValue('#exp-form-memo'),await page.isVisible('#exp-split-body')],['가상 메모',false]);await page.evaluate(()=>closeModal('modal-expense',true));await page.waitForTimeout(360);

  // 6) 정산 창. 원화로 셈한 돈과 글이 맞는다.
  await page.click('.expense-toolbar [data-on-click="split.open"]');const view=()=>page.evaluate(()=>({moves:[...document.querySelectorAll('.split-transfers li')].map(e=>e.textContent.replace('님이 보내고 받는 사람은','').replace(/\s+/g,' ').trim()),notes:[...document.querySelectorAll('.split-notes li')].map(e=>e.textContent)}));
  const rate=await page.evaluate(()=>getActiveTrip().expenses[0].krw);const settled=await page.evaluate(()=>SulsulTravel.ExpenseSplit.settle(getActiveTrip()).groups[0]);
  assert.equal(settled.total,30000+9001+rate);assert.equal(settled.people.reduce((sum,row)=>sum+row.balance,0),0);
  result.krw=await view();assert.equal(result.krw.moves.length,settled.transfers.length);assert.match(result.krw.notes.join(),/나누지 않은 지출 1건/);assert.match(result.krw.notes.join(),/내 몫은 ₩/);assert.match(result.krw.moves.join(),/준호 <3 &amp; J/);
  await page.click('[data-basis="each"]');assert.deepEqual([await page.evaluate(()=>[...document.querySelectorAll('.split-group h4')].map(e=>e.textContent)),await page.evaluate(()=>document.activeElement.dataset.basis)],[['JPY · 보낼 돈','KRW · 보낼 돈'],'each']);
  await page.click('[data-basis="krw"]');await page.click('[data-on-click="split.copy"]');await page.waitForFunction(()=>!!window.__copied);
  result.text=await page.evaluate(()=>window.__copied);assert.match(result.text,/^\[가상 여행 a\] 함께 쓴 돈 정산/);assert.match(result.text,/이 글을 보낸 사람: 낸 돈 ₩30,000/);assert.doesNotMatch(result.text,/(^|[· ])나[: ]/m);
  await page.evaluate(()=>{window.__noCopy=true;});await page.click('[data-on-click="split.copy"]');await page.waitForFunction(()=>!document.getElementById('split-text').hidden);assert.equal(await page.inputValue('#split-text'),result.text);

  // 7) 사람 관리: 이름을 고치고, 지출에 든 사람은 뺄 수 없으며, 같은 이름으로 고치면 한 사람으로 합친다.
  await page.click('#split-people summary');const nameBox=name=>page.locator(`#split-people-list input[value="${name}"]`);
  await nameBox('나').fill('영상');await nameBox('나').press('Tab');await page.waitForFunction(()=>getActiveTrip().splitPeople[0].name==='영상');assert.match(await page.evaluate(()=>SulsulTravel.ExpenseSplit.toText(getActiveTrip())),/영상: 낸 돈/);
  await page.fill('#split-new-name','잠깐');await page.evaluate(()=>{const button=document.querySelector('[data-on-click="split.add"]');button.click();button.click();});await page.waitForFunction(()=>getActiveTrip().splitPeople.length>=5);await page.waitForTimeout(250);assert.equal(await page.evaluate(()=>getActiveTrip().splitPeople.length),5,'두 번 눌러도 한 사람');
  assert.equal(await page.locator('[data-on-click="split.remove"]').count(),1);await page.click('[data-on-click="split.remove"]');await page.waitForFunction(()=>getActiveTrip().splitPeople.length===4);
  const asked=dialogs.length;await nameBox('서연').fill('민지');await nameBox('서연').press('Tab');await page.waitForFunction(()=>getActiveTrip().splitPeople.length===3);
  assert.match(dialogs[asked],/민지.*같은 사람/);assert.deepEqual([(await expenses())[0].sharedWith.length,(await people())[0]],[2,['영상','민지','준호 <3 &amp; J']]);
  // 다른 사람을 나로 고르면 그 사람이 낸 돈만 내 지갑에서 나간다.
  const mineBefore=await krw();await page.locator('#split-people-list li',{has:page.locator('input[value="민지"]')}).locator('[data-on-click="split.self"]').click();await page.waitForFunction(()=>getActiveTrip().splitPeople.find(p=>p.id===getActiveTrip().splitSelfId).name==='민지');assert.notEqual(await krw(),mineBefore);

  // 8) 함께 쓴 지출만 보내면 받은 쪽에 나누지 않은 지출과 지갑이 없다. 받은 쪽은 누가 나인지 고른다.
  const file=await page.evaluate(()=>JSON.stringify(SulsulTravel.TripTransfer.create(getActiveTrip(),{finances:'shared'},APP_VER)));assert.doesNotMatch(file,/가상 혼자 점심|splitSelfId|initialBalances/);
  await page.evaluate(()=>closeModal('modal-expense-split',true));await page.evaluate(async()=>{State.trips=await TripRepository.saveAll(State.trips.filter(t=>t.id!=='a'));State.activeTripId='b';});
  await page.evaluate(f=>SulsulTravel.TripShare.accept(JSON.parse(f)),file);await page.evaluate(()=>{switchTab('expenses');SulsulTravel.ExpenseSplitUI.open();});
  assert.equal(await page.locator('#split-result .split-self [data-on-click="split.self"]').count(),3);await page.locator('#split-result .split-self .split-chip').first().click();await page.waitForFunction(()=>!!getActiveTrip().splitSelfId);assert.equal(await page.locator('#split-result .split-self').count(),0);

  // 9) 함께 쓴 지출이 없으면 어떻게 시작하는지 알린다. 좁은 화면에서도 넘치지 않고 누를 만한 크기다.
  const small=selector=>page.evaluate(sel=>[...document.querySelectorAll(sel)].filter(e=>{const r=e.getBoundingClientRect();return e.offsetParent&&(r.height<43.5||r.width<43.5||r.right>innerWidth+0.5||r.left<-0.5);}).map(e=>e.id||e.className||e.tagName),selector);
  result.narrow=[];await page.evaluate(()=>{document.getElementById('split-people').open=true;});
  for(const width of [320,390]){await page.setViewportSize({width,height:740});await page.waitForTimeout(100);result.narrow.push(await small('#modal-expense-split :is(button,summary,input),.expense-toolbar button'));}
  await page.evaluate(()=>{closeModal('modal-expense-split',true);State.activeTripId='b';switchView('workspace');switchTab('expenses');SulsulTravel.ExpenseSplitUI.open();});assert.match(await page.textContent('#split-result'),/아직 함께 쓴 지출이 없습니다/);
  await page.click('[data-on-click="split.addExpense"]');await page.waitForFunction(()=>!document.getElementById('modal-expense').classList.contains('sheet-closed'));await page.click('#exp-split .trip-text-check');
  for(const width of [320,390]){await page.setViewportSize({width,height:740});await page.waitForTimeout(100);result.narrow.push(await small('#exp-split :is(button,label.trip-text-check,input[type=text])'));}
  assert.deepEqual(result.narrow,[[],[],[],[]]);
  assert.deepEqual(errors,[]);console.log(JSON.stringify(result));
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exit(1);});
