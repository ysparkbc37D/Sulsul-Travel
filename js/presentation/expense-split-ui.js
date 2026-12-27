/* 함께 쓴 돈: 지출 입력창의 나누기 칸과 정산 창 (v2.8.7, SulsulTravel.ExpenseSplitUI). 계산은 domain/expense-split.js가 한다.
 *   open()   정산 창(#modal-expense-split). 누가 누구에게 얼마를 보낼지 보이고, 함께 쓴 사람을 관리하고, 글로 보낸다.
 *   editor   지출 입력창(expense-editor.js)이 부르는 나누기 칸. 고른 값은 지출을 저장할 때 함께 저장한다.
 *     reset(trip, expense) 새로 열기 · setType(type) 수입이면 숨기기 · showEach() 한 사람 몫 · snapshot() 바뀜 확인
 *     write(entry, trip) 저장할 지출과 여행에 적기(잘못되면 알릴 글을 돌려준다) · draft()·restore(data) 입력 되살리기
 * 나누기를 켜지 않은 지출에는 아무 칸도 더하지 않는다. 누가 '나'인지(splitSelfId)는 이 기기에만 두고 보내지 않는다.
 * 셸 함수(State·getActiveTrip·openModal·closeModal·commitTrip·showToast·escapeHtml)는 부를 때 찾는다. */
(function (root) {
  'use strict';
  const T = root.SulsulTravel = root.SulsulTravel || {};
  const $ = id => document.getElementById(id);
  const MODAL_ID = 'modal-expense-split';
  const split = () => T.ExpenseSplit;
  // 링크 길이를 아끼려고 짧게 만든다. 한 여행 안에서만 겹치지 않으면 된다.
  const newId = () => `pp_${[...crypto.getRandomValues(new Uint8Array(8))].map(byte => (byte % 36).toString(36)).join('')}`;
  const labelOf = (person, selfId) => person.id === selfId ? person.name === split().SELF_NAME ? person.name : `나 (${person.name})` : person.name;
  // 같은 이름을 두 번 넣으면 정산이 둘로 갈린다. 잘못되면 알릴 글, 아니면 빈 글
  function nameError(name, people, ownId = '') {
    if (!name) return '이름을 적어 주세요.';
    if (people.some(person => person.id !== ownId && person.name === name)) return `‘${name}’은(는) 이미 있습니다.`;
    return !ownId && people.length >= split().PEOPLE_MAX ? `함께 쓴 사람은 ${split().PEOPLE_MAX}명까지 넣을 수 있습니다.` : '';
  }

  // ---- 지출 입력창의 나누기 칸 ----
  const blank = () => ({ on: false, type: 'expense', paidBy: '', members: [], people: [], selfId: '', recent: [], message: '' });
  let form = blank();

  function reset(trip, expense = null) {
    form = blank();
    form.people = split().people(trip).map(person => ({ ...person }));
    form.selfId = trip?.splitSelfId || '';
    form.recent = split().membersOf((trip?.expenses || []).find(item => split().isShared(item)) || {});
    if (split().isShared(expense)) Object.assign(form, { on: true, paidBy: expense.paidBy, members: split().membersOf(expense) });
    render();
  }
  function setType(type) { form.type = type; render(); }
  const active = () => form.on && form.type !== 'income';
  const chipHtml = (person, pressed, role) => `<button type="button" class="spirit-chip" data-on-click="split.pick" data-role="${escapeHtml(role)}" data-person="${escapeHtml(person.id)}" aria-pressed="${pressed ? 'true' : 'false'}">${escapeHtml(labelOf(person, form.selfId))}</button>`;

  function render() {
    const section = $('exp-split');
    if (!section) return;
    section.hidden = form.type === 'income';
    const paidByOther = active() && form.paidBy !== form.selfId;
    $('exp-form-wallet-section').hidden = paidByOther;
    $('exp-split-wallet-note').hidden = !paidByOther;
    $('exp-split-on').checked = form.on;
    const body = $('exp-split-body');
    body.hidden = !form.on;
    if (!form.on) { body.innerHTML = ''; return; }
    const typed = $('exp-split-name')?.value || '';
    const chipsHtml = (role, pressed) => form.people.map(person => chipHtml(person, pressed(person.id), role)).join('');
    const payerHtml = chipsHtml('payer', id => id === form.paidBy), memberHtml = chipsHtml('member', id => form.members.includes(id)), whoHtml = form.selfId ? '' : chipsHtml('self', () => false);
    const selfHtml = whoHtml && `<fieldset class="split-self"><legend>이 중 누가 나인가요?</legend><div class="split-chips">${whoHtml}</div></fieldset>`;
    body.innerHTML = `${selfHtml}
      <fieldset><legend>낸 사람</legend><div class="split-chips">${payerHtml}</div></fieldset>
      <fieldset><legend>함께한 사람</legend><div class="split-chips">${memberHtml}</div></fieldset>
      <p id="exp-split-each" role="status"></p>
      <div class="split-add"><label for="exp-split-name">동행 이름</label><input id="exp-split-name" type="text" maxlength="${Number(split().NAME_MAX)}" autocomplete="off" placeholder="예: 민지" enterkeyhint="done"><button type="button" class="companion-button" data-on-click="split.formAdd">더하기</button></div>
      <p id="exp-split-message" class="transfer-feedback" role="alert">${escapeHtml(form.message)}</p>`;
    $('exp-split-name').value = typed;
    $('exp-split-name').addEventListener('keydown', event => { if (event.key === 'Enter' && !event.isComposing) { event.preventDefault(); formAdd(); } });
    showEach();
  }
  function showEach() {
    const line = $('exp-split-each');
    if (!line || !active()) return;
    line.textContent = form.members.length ? split().eachText($('exp-form-amount')?.value, $('exp-form-curr')?.value || 'KRW', form.members.length) || `${form.members.length}명이 똑같이 나눕니다.` : '함께한 사람을 골라 주세요.';
  }
  // 다시 그리면 누른 버튼이 새 것으로 바뀐다. 키보드로 이어 누를 수 있게 초점을 돌려준다.
  function redraw(focus) { render(); if (focus) $('exp-split-body').querySelector(focus)?.focus({ preventScroll: true }); }
  const chipAt = (role, id) => `[data-role="${role}"][data-person="${CSS.escape(id)}"]`;

  function toggleForm(element) {
    form.on = element.checked;
    form.message = '';
    if (form.on && !form.people.length) {
      const self = { id: newId(), name: split().SELF_NAME };
      form.people = [self];
      form.selfId = self.id;
    }
    if (form.on && !form.paidBy) {
      const known = form.recent.filter(id => form.people.some(person => person.id === id));
      form.paidBy = form.selfId || form.people[0].id;
      form.members = known.length ? known : form.people.map(person => person.id);
    }
    render();
    if (form.on && form.people.length === 1) $('exp-split-name').focus({ preventScroll: true });
  }
  function setPayer(id) { form.paidBy = id; form.message = ''; redraw(chipAt('payer', id)); }
  function toggleMember(id) {
    form.members = form.members.includes(id) ? form.members.filter(item => item !== id) : form.people.map(person => person.id).filter(item => item === id || form.members.includes(item));
    form.message = '';
    redraw(chipAt('member', id));
  }
  function setFormSelf(id) { form.selfId = id; redraw(chipAt('payer', form.paidBy)); }
  function formAdd() {
    const input = $('exp-split-name'), name = split().cleanName(input.value);
    form.message = nameError(name, form.people);
    if (!form.message) {
      const person = { id: newId(), name };
      form.people.push(person);
      form.members.push(person.id);
      input.value = '';
    }
    redraw('#exp-split-name');
  }

  const snapshot = () => JSON.stringify([active(), form.on ? [form.paidBy, form.members, form.people, form.selfId] : null]);
  const usedPeople = () => form.people.filter(person => person.id === form.paidBy || form.members.includes(person.id) || person.id === form.selfId);
  function write(entry, trip) {
    delete entry.paidBy;
    delete entry.sharedWith;
    if (!active()) return '';
    // 지출에 사람을 적기 전에 읽는다. entry는 이미 여행 안에 있어, 적은 뒤에 읽으면 새 사람이 이름 없는 동행으로 먼저 잡힌다.
    const people = split().people(trip);
    form.message = '';
    // 이름을 적고 바로 저장을 누르면 더하기를 누른 것으로 본다.
    if (split().cleanName($('exp-split-name')?.value)) formAdd();
    const problem = form.message ? form.message
      : !form.members.length || (form.members.length === 1 && form.members[0] === form.paidBy) ? '낸 사람 말고 함께한 사람을 한 명 더 골라 주세요. 혼자 쓴 돈이면 ‘함께 쓴 돈’을 꺼 주세요.' : '';
    if (problem) { form.message = problem; render(); $('exp-split').scrollIntoView({ block: 'nearest' }); return problem; }
    entry.paidBy = form.paidBy;
    entry.sharedWith = [...form.members];
    // 입력하는 사이 정산 창에서 고친 이름을 되돌리지 않도록 새 사람만 더한다.
    trip.splitPeople = [...people, ...form.people.filter(person => !people.some(item => item.id === person.id))];
    if (form.selfId) trip.splitSelfId = form.selfId;
    return '';
  }
  const draft = () => form.on ? { paidBy: form.paidBy, members: form.members, people: usedPeople(), selfId: form.selfId } : null;
  // 끈 채로 닫았으면(null) 끈 상태로 되살린다. 지출에 사람이 적혀 있어도 다시 켜지 않는다.
  function restore(data) {
    if (data === null && form.on) { form.on = false; render(); }
    if (!data || !Array.isArray(data.people) || !Array.isArray(data.members)) return;
    Object.assign(form, { on: true, paidBy: String(data.paidBy || ''), members: data.members.map(String), selfId: String(data.selfId || form.selfId) });
    for (const person of data.people) if (person?.id && !form.people.some(item => item.id === person.id)) form.people.push({ id: String(person.id), name: split().cleanName(person.name) });
    render();
  }

  // ---- 정산 창 ----
  let tripId = '', byCurrency = false;
  const currentTrip = () => State.trips.find(trip => trip.id === tripId);
  const feedback = message => { const line = $('split-feedback'); if (line) line.textContent = message; };
  const hasForeign = trip => (trip.expenses || []).some(expense => split().isShared(expense) && (expense.curr || 'KRW') !== 'KRW');

  function open() {
    const trip = getActiveTrip();
    if (!trip) return;
    if (tripId !== trip.id) byCurrency = false;
    tripId = trip.id;
    let modal = $(MODAL_ID);
    if (!modal) {
      modal = document.createElement('div');
      modal.id = MODAL_ID;
      modal.className = 'sheet-container sheet-closed';
      modal.innerHTML = `<div class="sheet-scrim" data-on-click="shell.closeModal" data-modal="${escapeHtml(MODAL_ID)}"></div>
        <section class="sheet-box sheet-scroll-layout sheet-fit" role="dialog" aria-modal="true" aria-labelledby="split-title">
          <div class="sheet-sticky-header sheet-head"><div><h3 id="split-title">함께 쓴 돈 정산</h3><p id="split-trip"></p></div><button type="button" class="sheet-x" data-on-click="shell.closeModal" data-modal="${escapeHtml(MODAL_ID)}" aria-label="정산 닫기">${T.TravelSpirit.iconHtml('close')}</button></div>
          <div class="sheet-scroll-body split-body"><div id="split-result"></div><details id="split-people" class="ui-more"><summary>${T.TravelSpirit.iconHtml('people')} 함께 쓴 사람 관리</summary><div id="split-people-list"></div></details></div>
          <div class="sheet-sticky-actions"><p id="split-feedback" class="sheet-feedback" role="status" aria-live="polite"></p><div id="split-actions" class="sheet-row"></div></div>
        </section>`;
      document.body.append(modal);
    }
    $('split-trip').textContent = trip.title || '여행';
    feedback('');
    renderSheet();
    $('split-people').open = !split().people(trip).length;
    openModal(MODAL_ID);
  }

  // 나눈 지출을 낸 통화대로 더한 금액: '¥10,000 · $20'. 원화로 셈할 때 무엇을 바꾼 값인지 보인다(v3.0.3).
  function paidText(trip) {
    const sums = new Map();
    for (const expense of trip.expenses || []) if (expense.type !== 'income' && split().isShared(expense)) sums.set(expense.curr || 'KRW', (sums.get(expense.curr || 'KRW') || 0) + (Number(expense.amount) || 0));
    return [...sums].map(([curr, value]) => T.CurrencyWallets.formatAmount(value, curr)).join(' · ');
  }
  function groupHtml(group, trip) {
    const money = value => split().money(group.curr, value);
    const gap = row => row.balance > 0 ? `${money(row.balance)} 받음` : row.balance < 0 ? `${money(-row.balance)} 보냄` : '맞음';
    const transfersHtml = group.transfers.length
      ? `<ul class="split-transfers">${group.transfers.map(move => `<li><span>${escapeHtml(split().nameOf(trip, move.from))} <span aria-hidden="true">→</span><span class="sr-only">님이 보내고 받는 사람은</span> ${escapeHtml(split().nameOf(trip, move.to))}</span><strong>${escapeHtml(money(move.amount))}</strong></li>`).join('')}</ul>`
      : '<p>주고받을 돈이 없습니다.</p>';
    const rowsHtml = group.people.filter(row => row.paid || row.share).map(row => `<li><strong>${escapeHtml(row.name)}</strong><span>낸 돈 ${escapeHtml(money(row.paid))}</span><span>쓴 몫 ${escapeHtml(money(row.share))}</span><span>${escapeHtml(gap(row))}</span></li>`).join('');
    return `<section class="split-group"><h4>${byCurrency ? `${escapeHtml(group.curr)} · ` : ''}보낼 돈</h4>${transfersHtml}<ul class="split-rows">${rowsHtml}</ul><p class="companion-muted">함께 쓴 지출 ${Number(group.count)}건, 모두 ${escapeHtml(money(group.total))}${!byCurrency && hasForeign(trip) ? ` (낸 돈 ${escapeHtml(paidText(trip))})` : ''}</p></section>`;
  }
  function renderSheet() {
    const trip = currentTrip();
    if (!trip) return;
    const people = split().people(trip), result = split().settle(trip, { byCurrency }), missingSelf = people.length > 0 && !people.some(person => person.id === trip.splitSelfId);
    const selfHtml = missingSelf ? `<fieldset class="split-self"><legend>이 중 누가 나인가요?</legend><div class="split-chips">${people.map(person => `<button type="button" class="spirit-chip" data-on-click="split.self" data-person="${escapeHtml(person.id)}" aria-pressed="false">${escapeHtml(person.name)}</button>`).join('')}</div><p class="companion-muted">고르면 내가 낸 돈만 내 지갑에서 뺍니다.</p></fieldset>` : '';
    const basisHtml = hasForeign(trip) ? `<div class="split-basis" role="group" aria-label="셈하는 통화"><button type="button" class="spirit-chip" data-on-click="split.basis" data-basis="krw" aria-pressed="${byCurrency ? 'false' : 'true'}">원화로</button><button type="button" class="spirit-chip" data-on-click="split.basis" data-basis="each" aria-pressed="${byCurrency ? 'true' : 'false'}">통화별로</button></div>` : '';
    const mine = byCurrency ? null : result.groups[0]?.people.find(row => row.id === trip.splitSelfId);
    const notes = [
      mine ? `내 몫은 ${split().money('KRW', mine.share)}입니다. 가계부의 총 지출에는 함께 쓴 돈이 모두 들어갑니다.` : '',
      hasForeign(trip) && !byCurrency ? '외화는 지출에 저장된 원화 환산액으로 셈합니다.' : '',
      split().unnamedSelf(trip) ? '정산 글에는 내가 ‘이 글을 보낸 사람’으로 적힙니다. ‘함께 쓴 사람 관리’에서 내 이름을 적으면 그 이름으로 바뀝니다.' : '',
      result.unshared ? `나누지 않은 지출 ${result.unshared}건은 넣지 않았습니다.` : '',
      result.skipped ? `금액이나 원화 환산액이 없어 셈하지 못한 지출이 ${result.skipped}건 있습니다.` : ''
    ].filter(Boolean);
    const emptyHtml = '<div class="split-empty"><p>아직 함께 쓴 지출이 없습니다.</p><p class="companion-muted">지출을 적을 때 ‘함께 쓴 돈’을 켜고 낸 사람과 함께한 사람을 고르면, 마지막에 누가 누구에게 얼마를 보낼지 셈합니다.</p></div>';
    const actionsHtml = !result.shared ? '<button type="button" class="companion-button companion-primary" data-on-click="split.addExpense">지출 기록하기</button>'
      : typeof navigator.share === 'function' ? '<button type="button" class="companion-button" data-on-click="split.copy">정산 글 복사</button><button type="button" class="companion-button companion-primary" data-on-click="split.send">정산 글 보내기</button>'
      : '<button type="button" class="companion-button companion-primary" data-on-click="split.copy">정산 글 복사</button>';
    const textHtml = '<textarea id="split-text" class="ui-field" rows="8" readonly aria-label="정산 글" hidden></textarea>';
    const groupsHtml = result.groups.map(group => groupHtml(group, trip)).join('');
    $('split-result').innerHTML = `${selfHtml}${result.shared ? `${basisHtml}${groupsHtml}<ul class="split-notes">${notes.map(note => `<li>${escapeHtml(note)}</li>`).join('')}</ul>${textHtml}` : emptyHtml}`;
    $('split-actions').innerHTML = actionsHtml;
    const rowHtml = person => {
      const used = split().uses(trip, person.id), self = person.id === trip.splitSelfId;
      return `<li><label class="sr-only" for="split-name-${escapeHtml(person.id)}">이름</label><input id="split-name-${escapeHtml(person.id)}" class="ui-field" type="text" maxlength="${Number(split().NAME_MAX)}" value="${escapeHtml(person.name)}" data-on-change="split.rename" data-person="${escapeHtml(person.id)}" autocomplete="off">
        <button type="button" class="spirit-chip" data-on-click="split.self" data-person="${escapeHtml(person.id)}" aria-pressed="${self ? 'true' : 'false'}" aria-label="${escapeHtml(person.name)}, 이 사람이 나">나</button>
        ${used || self ? `<small>${used ? `지출 ${Number(used)}건` : ''}</small>` : `<button type="button" class="companion-button" data-on-click="split.remove" data-person="${escapeHtml(person.id)}" aria-label="${escapeHtml(person.name)} 빼기">빼기</button>`}</li>`;
    };
    $('split-people-list').innerHTML = `<ul class="split-manage">${people.map(rowHtml).join('')}</ul>
      <div class="split-add"><label for="split-new-name">동행 이름</label><input id="split-new-name" class="ui-field" type="text" maxlength="${Number(split().NAME_MAX)}" autocomplete="off" placeholder="예: 민지"><button type="button" class="ui-btn" data-on-click="split.add">더하기</button></div>
      <p class="companion-muted">내 자리에 이름을 적어 두면 정산 글과 보내는 사본에 그 이름이 보입니다. 지출에 들어간 사람은 뺄 수 없습니다.</p>`;
  }

  // 이름을 고치자마자 더하기를 눌러도 앞의 저장이 끝난 뒤에 이어서 한다.
  let lastSave = Promise.resolve();
  function savePeople(work, message) {
    lastSave = lastSave.catch(() => {}).then(() => savePeopleNow(work, message));
    return lastSave;
  }
  async function savePeopleNow(work, message) {
    if (!await commitTrip(tripId, trip => { trip.splitPeople = split().people(trip).map(person => ({ ...person })); work(trip); })) return false;
    renderSheet();
    feedback(message);
    if (State.activeTripId === tripId) T.ExpensesTab.render();
    return true;
  }
  const setSelf = id => savePeople(trip => { trip.splitSelfId = id; }, '내 자리를 정했습니다. 내가 낸 돈만 내 지갑에서 뺍니다.');
  async function rename(element) {
    const id = element.dataset.person, name = split().cleanName(element.value), people = split().people(currentTrip());
    // 둘 다 적어 둔 여행을 주고받으면 같은 사람이 두 번 들어갈 수 있다. 같은 이름으로 고치면 합칠지 묻는다.
    const twin = people.find(person => person.id !== id && person.name === name);
    if (twin) {
      if (!confirm(`‘${name}’이(가) 이미 있습니다. 같은 사람으로 합칠까요?\n\n지출의 낸 사람과 함께한 사람도 바꾸고 정산을 다시 셈합니다.`)) { renderSheet(); return false; }
      return savePeople(trip => split().joinPeople(trip, id, twin.id), `‘${name}’ 한 사람으로 합쳤습니다.`);
    }
    const problem = nameError(name, people, id);
    if (problem) { renderSheet(); feedback(problem); return false; }
    return savePeople(trip => { trip.splitPeople.find(person => person.id === id).name = name; }, '이름을 바꿨습니다.');
  }
  // 두 번 눌러도 한 사람만 더한다(v2.8.8). 저장하는 사이의 두 번째 누름은 버린다.
  let adding = false;
  async function add() {
    if (adding) return false;
    adding = true;
    try { return await addPerson(); } finally { adding = false; }
  }
  async function addPerson() {
    const trip = currentTrip(), people = split().people(trip), name = split().cleanName($('split-new-name').value), problem = nameError(name, people);
    if (problem) { feedback(problem); $('split-new-name').focus(); return false; }
    // 처음 더할 때는 내 자리도 함께 만든다.
    const self = people.length ? [] : [{ id: newId(), name: split().SELF_NAME }];
    const saved = await savePeople(target => { target.splitPeople.push(...self, { id: newId(), name }); if (self.length) target.splitSelfId = self[0].id; }, `${name}을(를) 더했습니다.`);
    if (saved) $('split-new-name').focus();
    return saved;
  }
  const remove = id => savePeople(trip => { if (!split().uses(trip, id) && trip.splitSelfId !== id) trip.splitPeople = trip.splitPeople.filter(person => person.id !== id); }, '목록에서 뺐습니다.');
  function setBasis(basis) { byCurrency = basis === 'each'; renderSheet(); document.querySelector(`#${MODAL_ID} [data-basis="${byCurrency ? 'each' : 'krw'}"]`)?.focus({ preventScroll: true }); }
  function addExpense() { closeModal(MODAL_ID, true); T.ExpenseEditor.openAdd(); }

  const textNow = () => split().toText(currentTrip(), { byCurrency });
  async function copy() {
    const text = textNow();
    try {
      if (!navigator.clipboard?.writeText) throw new Error('복사 기능 없음');
      await navigator.clipboard.writeText(text);
      feedback('정산 글을 복사했습니다. 메신저에 붙여 넣으세요.');
      return true;
    } catch (_) {
      const area = $('split-text');
      area.hidden = false; area.value = text; area.focus(); area.setSelectionRange(0, text.length);
      feedback('자동 복사가 막혔습니다. 골라 둔 글을 길게 누르거나 Ctrl+C로 복사하세요.');
      return false;
    }
  }
  async function send() {
    try { await navigator.share({ text: textNow() }); feedback('공유 창으로 정산 글을 보냈습니다.'); return true; }
    catch (error) { return error?.name === 'AbortError' ? false : copy(); }
  }

  T.ExpenseSplitUI = Object.freeze({ open, editor: Object.freeze({ reset, setType, showEach, snapshot, write, draft, restore }) });
  const person = element => element.dataset.person;
  T.UiActions.define('split', {
    open: () => open(),
    toggle: element => toggleForm(element),
    pick: element => ({ payer: setPayer, member: toggleMember, self: setFormSelf })[element.dataset.role](person(element)),
    formAdd: () => formAdd(),
    self: element => setSelf(person(element)),
    rename: element => rename(element),
    add: () => add(),
    remove: element => remove(person(element)),
    basis: element => setBasis(element.dataset.basis),
    addExpense: () => addExpense(),
    copy: () => copy(),
    send: () => send()
  });
})(typeof window !== 'undefined' ? window : globalThis);
