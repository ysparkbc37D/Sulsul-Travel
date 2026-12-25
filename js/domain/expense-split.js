/* 함께 쓴 돈 나누기 (v2.8.7, SulsulTravel.ExpenseSplit). DOM과 저장소에 의존하지 않는다.
 *   여행: splitPeople [{id,name,aliases?}] 함께 쓴 사람(보낼 때 함께 간다), splitSelfId 이 기기의 주인(보내지 않는다)
 *         aliases는 이 사람과 합친 다른 ID들이다(v2.8.8). 받은 지출이 예전 ID로 와도 한 사람으로 읽는다.
 *   지출: paidBy 낸 사람 ID, sharedWith 함께한 사람 ID들(똑같이 나눈다). 두 칸이 없으면 나누지 않은 지출이다.
 * 금액은 가장 작은 단위의 정수로 셈한다(원화는 1원, 달러는 1센트). 나누어떨어지지 않는 나머지는 낸 사람이 맡아
 * 모든 사람의 차이를 더하면 늘 0이다. 총 지출은 바꾸지 않는다. 설계: docs/companion-plan-design-v2.8.7-2026-12-25.md */
(function (root) {
  'use strict';
  const T = root.SulsulTravel = root.SulsulTravel || {};
  const wallets = () => root.SulsulTravel.CurrencyWallets || (typeof require === 'function' ? require('./currency-wallets.js') : null);
  const NAME_MAX = 20, PEOPLE_MAX = 20;
  const SELF_NAME = '나', SENDER_NAME = '계획을 보낸 사람', WRITER_NAME = '이 글을 보낸 사람', UNKNOWN_NAME = '이름 없는 동행';
  const text = value => typeof value === 'string' ? value.trim() : '';
  const list = value => Array.isArray(value) ? value : [];
  const cleanName = value => text(value).replace(/\s+/g, ' ').slice(0, NAME_MAX);
  const aliasesOf = person => [...new Set(list(person?.aliases).map(text).filter(id => id && id !== person.id))].slice(0, PEOPLE_MAX);
  const personOf = (id, name, aliases = []) => ({ id, name, ...(aliases.length ? { aliases } : {}) });

  // 낸 사람과 함께한 사람이 모두 적힌 지출만 나눈다. 수입은 나누지 않는다.
  const isShared = expense => !!expense && expense.type !== 'income' && !!text(expense.paidBy) && list(expense.sharedWith).some(id => text(id));
  const membersOf = expense => [...new Set(list(expense.sharedWith).filter(id => text(id)))];
  // 남이 낸 지출은 내 지갑에서 빠지지 않는다. 누가 '나'인지 고르기 전에는 모두 남이 낸 것으로 본다.
  const paidByOther = (trip, expense) => isShared(expense) && expense.paidBy !== trip?.splitSelfId;

  /* 함께 쓴 사람. 지출에는 있는데 목록에서 빠진 사람도 이름 없이 넣는다. 조용히 빼면 정산이 틀린다. */
  function people(trip) {
    const found = new Map();
    for (const person of list(trip?.splitPeople)) if (person && text(person.id) && !found.has(person.id)) found.set(person.id, personOf(person.id, cleanName(person.name) || UNKNOWN_NAME, aliasesOf(person)));
    for (const expense of list(trip?.expenses)) if (isShared(expense)) for (const id of [expense.paidBy, ...membersOf(expense)]) if (!found.has(id)) found.set(id, { id, name: UNKNOWN_NAME });
    return [...found.values()];
  }
  const nameOf = (trip, id) => id === trip?.splitSelfId ? SELF_NAME : people(trip).find(person => person.id === id)?.name || UNKNOWN_NAME;
  const uses = (trip, id) => list(trip?.expenses).filter(expense => isShared(expense) && (expense.paidBy === id || membersOf(expense).includes(id))).length;

  const decimals = curr => wallets().decimals(curr);
  // 저장된 금액을 정수로 바꾼다. 원화 환산액이 없는 외화 지출은 셈할 수 없으므로 null
  function unitsOf(expense, curr) {
    const raw = curr === 'KRW' && expense.curr !== 'KRW' ? expense.krw : expense.curr === 'KRW' && !Number.isFinite(Number(expense.amount)) ? expense.krw : expense.amount;
    const value = Number(raw);
    return raw === null || raw === undefined || raw === '' || !Number.isFinite(value) || value <= 0 ? null : Math.round(value * 10 ** decimals(curr));
  }
  function sharesOf(expense, units) {
    const members = membersOf(expense), each = Math.floor(units / members.length), rest = units - each * members.length;
    const result = new Map(members.map(id => [id, each]));
    const keeper = members.includes(expense.paidBy) ? expense.paidBy : members[0];
    result.set(keeper, each + rest);
    return result;
  }
  // 받을 돈이 가장 많은 사람과 낼 돈이 가장 많은 사람부터 잇는다. 많아야 사람 수보다 하나 적게 보낸다.
  function transfersOf(balances) {
    const order = (a, b) => b.left - a.left || (a.id < b.id ? -1 : 1);
    const receive = balances.filter(item => item.balance > 0).map(item => ({ id: item.id, left: item.balance }));
    const pay = balances.filter(item => item.balance < 0).map(item => ({ id: item.id, left: -item.balance }));
    const result = [];
    while (receive.length && pay.length) {
      receive.sort(order); pay.sort(order);
      const to = receive[0], from = pay[0], units = Math.min(to.left, from.left);
      result.push({ from: from.id, to: to.id, units });
      to.left -= units; from.left -= units;
      if (!to.left) receive.shift();
      if (!from.left) pay.shift();
    }
    return result;
  }

  /* 정산. byCurrency가 거짓이면 모두 원화로, 참이면 통화마다 따로 셈한다.
   * 결과: {groups:[{curr,total,count,people:[{id,name,paid,share,balance}],transfers:[{from,to,amount}]}], shared, unshared, skipped} */
  function settle(trip, { byCurrency = false } = {}) {
    const everyone = people(trip), groups = new Map();
    const spending = list(trip?.expenses).filter(expense => expense && expense.type !== 'income');
    const shared = spending.filter(isShared);
    let skipped = 0;
    for (const expense of shared) {
      const curr = byCurrency ? expense.curr || 'KRW' : 'KRW', units = unitsOf(expense, curr);
      if (units === null) { skipped++; continue; }
      if (!groups.has(curr)) groups.set(curr, { curr, total: 0, count: 0, paid: new Map(), share: new Map() });
      const group = groups.get(curr), add = (map, id, value) => map.set(id, (map.get(id) || 0) + value);
      group.total += units; group.count++;
      add(group.paid, expense.paidBy, units);
      for (const [id, value] of sharesOf(expense, units)) add(group.share, id, value);
    }
    return { shared: shared.length, unshared: spending.length - shared.length, skipped, groups: [...groups.values()].map(group => {
      const scale = 10 ** decimals(group.curr);
      const rows = everyone.map(person => ({ id: person.id, name: nameOf(trip, person.id), paid: group.paid.get(person.id) || 0, share: group.share.get(person.id) || 0 }))
        .map(row => ({ ...row, balance: row.paid - row.share }));
      return { curr: group.curr, total: group.total / scale, count: group.count,
        people: rows.map(row => ({ ...row, paid: row.paid / scale, share: row.share / scale, balance: row.balance / scale })),
        transfers: transfersOf(rows).map(({ from, to, units }) => ({ from, to, amount: units / scale })) };
    }) };
  }

  const money = (curr, value) => {
    const places = decimals(curr);
    return `${wallets().getSymbol(curr)}${Number(value).toLocaleString('ko-KR', { minimumFractionDigits: places, maximumFractionDigits: places })}`;
  };
  // 한 지출에서 한 사람 몫. 나누어떨어지지 않으면 '약'을 붙인다.
  function eachText(amount, curr, count) {
    const units = Math.round(Number(amount) * 10 ** decimals(curr));
    if (!count || !Number.isFinite(units) || units <= 0) return '';
    return `한 사람 ${units % count ? '약 ' : ''}${money(curr, Math.floor(units / count) / 10 ** decimals(curr))}`;
  }
  const summaryText = (trip, expense) => isShared(expense) ? `${nameOf(trip, expense.paidBy)} 냄 · ${membersOf(expense).length}명` : '';

  // 내 자리에 이름을 적지 않았는가. 보내는 글과 사본에 '나'로 적으면 받는 사람이 자기로 읽는다.
  const unnamedSelf = trip => people(trip).some(person => person.id === trip?.splitSelfId && person.name === SELF_NAME);
  // 메신저로 보낼 글. 받는 사람이 읽으므로 '나'가 아니라 적어 둔 이름을 쓴다.
  function toText(trip, options = {}) {
    const result = settle(trip, options), names = new Map(people(trip).map(person => [person.id, unnamedSelf(trip) && person.id === trip.splitSelfId ? WRITER_NAME : person.name]));
    const lines = [`[${text(trip?.title) || '여행'}] 함께 쓴 돈 정산`];
    for (const group of result.groups) {
      lines.push('', `${result.groups.length > 1 || group.curr !== 'KRW' ? `${group.curr} · ` : ''}모두 ${money(group.curr, group.total)} (지출 ${group.count}건)`);
      for (const row of group.people) if (row.paid || row.share) lines.push(`· ${names.get(row.id)}: 낸 돈 ${money(group.curr, row.paid)}, 쓴 몫 ${money(group.curr, row.share)}`);
      lines.push(...(group.transfers.length ? group.transfers.map(item => `${names.get(item.from)} → ${names.get(item.to)} ${money(group.curr, item.amount)}`) : ['주고받을 돈이 없습니다.']));
    }
    if (result.skipped) lines.push('', `금액을 셈할 수 없는 지출 ${result.skipped}건은 뺐습니다.`);
    return lines.join('\n');
  }

  /* 보낼 때의 사람 목록. 이름을 적지 않은 내 자리는 받는 쪽에서 '나'로 읽히지 않게 바꾼다. */
  const peopleToSend = trip => people(trip).map(person => person.id === trip?.splitSelfId && person.name === SELF_NAME ? { ...person, name: SENDER_NAME } : person);
  /* 두 번 들어간 같은 사람을 합친다. fromId가 들어간 자리를 모두 toId로 바꾸고, fromId를 toId의 다른 이름으로 기억한다. 받은 여행 객체를 고친다. */
  function joinPeople(trip, fromId, toId) {
    const swap = id => id === fromId ? toId : id, from = list(trip.splitPeople).find(person => person?.id === fromId);
    trip.expenses = list(trip.expenses).map(expense => isShared(expense) && (expense.paidBy === fromId || membersOf(expense).includes(fromId))
      ? { ...expense, paidBy: swap(expense.paidBy), sharedWith: [...new Set(membersOf(expense).map(swap))] } : expense);
    trip.splitPeople = list(trip.splitPeople).filter(person => person?.id !== fromId).map(person => person?.id === toId ? personOf(toId, person.name, aliasesOf({ id: toId, aliases: [...aliasesOf(person), fromId, ...aliasesOf(from)] })) : person);
    if (trip.splitSelfId === fromId) trip.splitSelfId = toId;
    return trip;
  }
  /* 받은 사람 목록을 내 목록에 잇는다. ID가 같거나 서로 합친 적이 있는 ID면 같은 사람이고, ID가 달라도 이름이 같으면 같은 사람이다.
   * 이은 ID는 aliases에 적어 둔다. 나중에 이름을 바꾸거나 합쳐도 다시 둘로 갈라지지 않는다.
   * 결과: {people: 합친 목록, idOf: 받은 ID → 내 ID} */
  function mergePeople(mine, theirs) {
    const merged = mine.map(person => ({ ...person })), ids = new Map();
    const generic = name => !name || [SELF_NAME, SENDER_NAME, UNKNOWN_NAME].includes(name);
    const linked = (item, person) => { const all = new Set([item.id, ...aliasesOf(item)]); return [person.id, ...aliasesOf(person)].some(id => all.has(id)); };
    for (const person of theirs) {
      const same = merged.find(item => item.id === person.id) || merged.find(item => linked(item, person))
        || (!generic(person.name) && merged.find(item => item.name === person.name && !theirs.some(other => other.id === item.id)));
      const target = same || person;
      if (!same) merged.push({ ...person });
      for (const id of [...aliasesOf(person), person.id]) ids.set(id, target.id);
      if (!same) continue;
      const aliases = aliasesOf({ id: same.id, aliases: [...aliasesOf(same), person.id, ...aliasesOf(person)] });
      if (aliases.length) same.aliases = aliases;
      if ([SENDER_NAME, UNKNOWN_NAME].includes(same.name) && !generic(person.name)) same.name = person.name;
    }
    return { people: merged, idOf: id => ids.get(id) || merged.find(item => aliasesOf(item).includes(id))?.id || id };
  }

  const api = Object.freeze({ NAME_MAX, PEOPLE_MAX, SELF_NAME, cleanName, isShared, membersOf, paidByOther, people, nameOf, uses, settle, money, eachText, summaryText, toText, peopleToSend, unnamedSelf, joinPeople, mergePeople });
  T.ExpenseSplit = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
