import test from 'node:test';
import assert from 'node:assert/strict';
import CurrencyWallets from '../js/domain/currency-wallets.js';

const { CURRENCY_INFO, getRate, getSymbol, calculate } = CurrencyWallets;

test('CURRENCY_INFO와 CurrencyWallets API는 고정되어 있고 기호 기본값을 안전하게 돌려준다', () => {
  assert.equal(Object.isFrozen(CurrencyWallets), true);
  assert.equal(Object.isFrozen(CURRENCY_INFO), true);
  assert.equal(Object.isFrozen(CURRENCY_INFO.USD), true);
  assert.ok(Object.keys(CURRENCY_INFO).length >= 90);
  assert.equal(getSymbol('KRW'), '₩');
  assert.equal(getSymbol('USD'), '$');
  assert.equal(getSymbol('JPY'), '¥');
  assert.equal(getSymbol(''), '₩');
  assert.equal(getSymbol('UNKNOWN'), 'UNKNOWN');
});

test('getRate는 맞춤 환율 > 실시간 환율 > 기본 환율 순서를 따르고 KRW는 항상 1이다', () => {
  assert.equal(getRate('KRW', { customRates: { KRW: 999 } }), 1);
  assert.equal(getRate('USD', { customRates: { USD: 1410 }, liveRates: { USD: 1380 } }), 1410);
  assert.equal(getRate('USD', { customRates: { USD: 0 }, liveRates: { USD: 1380 } }), 1380);
  assert.equal(getRate('USD', { customRates: {}, liveRates: {} }), CURRENCY_INFO.USD.rate);
  assert.equal(getRate('NO_SUCH_CURR', {}), 1);
});

test('아르헨티나 페소는 적어 둔 카드 환율(MEP)만 쓰고, 없으면 할인을 짐작하지 않는다(R-6, v2.9.7)', () => {
  assert.equal(getRate('ARS', { isMepEnabled: true, customRates: { ARS_MEP: 0.88 }, liveRates: { ARS: 1.5 } }), 0.88);
  assert.equal(getRate('ARS', { isMepEnabled: true, liveRates: { ARS: 1.5 } }), 1.5);
  assert.equal(getRate('ARS', { isMepEnabled: true }), CURRENCY_INFO.ARS.rate);
  assert.equal(getRate('ARS', { isMepEnabled: false, customRates: { ARS_MEP: 0.88 }, liveRates: { ARS: 1.5 } }), 1.5, '스위치를 끄면 적어 둔 값도 쓰지 않는다');
  assert.equal(getRate('ARS', { isMepEnabled: true, customRates: { ARS: 0.9 }, liveRates: { ARS: 1.5 } }), 0.9, '스위치가 켜져 있어도 직접 고친 페소 환율을 무시하지 않는다');
  assert.equal(CurrencyWallets.convert(1000, 'ARS', { isMepEnabled: true, liveRates: { ARS: 1.5 } }).isMep, false);
  assert.equal(CurrencyWallets.getRateSource('ARS', { isMepEnabled: true, customRates: { ARS_MEP: 0.88 } }), 'custom');
  assert.equal(CurrencyWallets.getRateSource('ARS', { isMepEnabled: true, liveRates: { ARS: 1.5 } }), 'live');
  assert.equal(getRate('ARS', { isMepEnabled: false, liveRates: { ARS: 1.5 } }), 1.5);
});

test('calculate는 초기자금·환전·지출·수입·지갑 미반영(none)을 정확히 정산한다', () => {
  const trip = {
    id: 't1',
    currency: 'KRW',
    budget: 1000000,
    activeCurrencies: ['KRW', 'JPY'],
    initialBalances: { KRW: 1000000, JPY: 10000 },
    exchanges: [
      { fromCurr: 'KRW', toCurr: 'JPY', fromAmount: 92000, toAmount: 10000 }
    ],
    expenses: [
      { id: 'e1', curr: 'JPY', amount: 5000, krw: 46000, paymentSource: 'wallet_curr', walletCurr: 'JPY' },
      { id: 'e2', curr: 'JPY', amount: 1000, krw: 9200, paymentSource: 'wallet_krw', walletCurr: 'KRW' },
      { id: 'e3', curr: 'JPY', amount: 2000, krw: 18400, paymentSource: 'none' },
      { id: 'e4', type: 'income', curr: 'JPY', amount: 3000, krw: 27600, paymentSource: 'wallet_curr', walletCurr: 'JPY' }
    ]
  };
  const result = calculate(trip, { rateState: { liveRates: { JPY: 9.2 } } });
  assert.equal(result.baseCurrency, 'KRW');
  assert.equal(result.wallets.KRW.balance, 1000000 - 92000 - 9200);
  assert.equal(result.wallets.JPY.balance, 10000 + 10000 + 3000 - 5000);
  assert.equal(result.wallets.JPY.krwValue, Math.round(18000 * 9.2));
  assert.equal(result.totalAssetKrw, result.wallets.KRW.krwValue + result.wallets.JPY.krwValue);
  assert.equal(result.totalAssetBase, result.totalAssetKrw);
});

test('calculate는 읽기 전용 순수 함수이며 trip.activeCurrencies와 구버전 외화 수입 객체를 변형하지 않는다', () => {
  const trip = {
    id: 't-pure',
    currency: 'USD',
    budget: 500,
    countries: ['미국'],
    expenses: [
      { id: 'inc-legacy', type: 'income', curr: 'USD', amount: 100, krw: 135000 }
    ]
  };
  const snapshotBefore = JSON.stringify(trip);
  const result = calculate(trip, {
    rateState: { liveRates: { USD: 1350 } },
    resolveCountryCurrency: () => 'USD'
  });
  assert.equal(JSON.stringify(trip), snapshotBefore, '입력 trip과 expense 객체가 변형되지 않아야 한다');
  assert.equal(Object.hasOwn(trip, 'activeCurrencies'), false);
  assert.equal(trip.expenses[0].paymentSource, undefined);
  assert.equal(result.wallets.USD.income, 100);
  assert.equal(result.wallets.USD.balance, 100, '예산 $500은 환전해 둔 달러가 아니다(v3.0.3)');
  assert.equal(result.wallets.KRW.balance, 675000);
  assert.equal(result.totalAssetBase, 600);
});

const yen = (extra = {}) => ({ id: 'jp', currency: 'JPY', budget: 100000, activeCurrencies: ['JPY', 'KRW'], initialBalances: {}, exchanges: [], expenses: [], ...extra });
const spend = (extra = {}) => ({ type: 'expense', curr: 'JPY', amount: 3000, krw: 27000, payMethod: 'card', paymentSource: 'wallet_krw', walletCurr: 'KRW', ...extra });
const at92 = { rateState: { liveRates: { JPY: 9.2 } } };

test('외화 예산은 환전해 둔 현금이 아니라 아직 환전하지 않은 원화로 센다(v3.0.3)', () => {
  const fresh = calculate(yen(), at92);
  assert.deepEqual([fresh.wallets.JPY.balance, fresh.wallets.KRW.balance, fresh.wallets.KRW.fromBudget, fresh.totalAssetBase], [0, 920000, true, 100000]);
  assert.deepEqual(calculate(yen({ activeCurrencies: ['JPY'] }), at92).activeCurrencies, ['JPY', 'KRW'], '원화 지갑이 없던 여행에도 원화가 있다');
  // 쓸 때의 환율(9.0)이 지금(9.2)과 달라도 예산 − 쓴 돈 = 남은 돈이다.
  const card = calculate(yen({ expenses: [spend()] }), at92);
  assert.deepEqual([card.wallets.JPY.balance, card.wallets.KRW.balance, card.totalAssetBase], [0, 892400, 97000]);
  // 환전을 적지 않고 현금으로 썼으면 그 돈도 예산에서 나갔다. 엔화 지갑이 -¥3,000이 되지 않는다.
  const cash = calculate(yen({ expenses: [spend({ payMethod: 'cash', paymentSource: 'wallet_curr', walletCurr: 'JPY' })] }), at92);
  assert.deepEqual([cash.wallets.JPY.balance, cash.wallets.JPY.spent, cash.wallets.JPY.unfunded, cash.wallets.KRW.balance, cash.totalAssetBase], [0, 3000, true, 892400, 97000]);
  // 환전을 적으면 그만큼 엔화 지갑으로 옮겨 간다.
  const changed = calculate(yen({ exchanges: [{ fromCurr: 'KRW', toCurr: 'JPY', fromAmount: 92000, toAmount: 10000 }], expenses: [spend({ payMethod: 'cash', paymentSource: 'wallet_curr', walletCurr: 'JPY' })] }), at92);
  assert.deepEqual([changed.wallets.JPY.balance, changed.wallets.JPY.unfunded, changed.wallets.KRW.balance, changed.totalAssetBase], [7000, undefined, 828000, 97000]);
  // 돌려받은 현금이 있으면 모자란 만큼만 예산에서 뺀다.
  const refund = calculate(yen({ expenses: [spend({ payMethod: 'cash', paymentSource: 'wallet_curr', walletCurr: 'JPY' }), { type: 'income', curr: 'JPY', amount: 500, krw: 4600, paymentSource: 'wallet_curr', walletCurr: 'JPY' }] }), at92);
  assert.deepEqual([refund.wallets.JPY.balance, refund.wallets.KRW.balance, refund.totalAssetBase], [0, 897000, 97500]);
  // 가진 돈을 적은 여행과 원화로 셈하는 여행은 예전 그대로다.
  const typed = calculate(yen({ initialBalances: { JPY: 30000, KRW: 0 }, expenses: [spend({ paymentSource: 'wallet_curr', walletCurr: 'JPY' })] }), at92);
  assert.deepEqual([typed.wallets.JPY.balance, typed.wallets.KRW.balance, typed.wallets.KRW.fromBudget], [27000, 0, undefined]);
  const won = calculate(yen({ currency: 'KRW', budget: 1000000, expenses: [spend({ paymentSource: 'wallet_curr', walletCurr: 'JPY' })] }), at92);
  assert.deepEqual([won.wallets.JPY.balance, won.wallets.KRW.balance, won.wallets.KRW.fromBudget], [-3000, 1000000, undefined]);
});

test('원 단위로 끊은 값을 다시 나누지 않아 동 예산의 끝자리가 맞는다(v3.0.3)', () => {
  const dong = calculate({ currency: 'VND', budget: 1234567, initialBalances: {}, expenses: [] }, { rateState: { liveRates: { VND: 0.055 } } });
  assert.equal(dong.totalAssetBase, 1234567);
});

test('다른 통화의 지갑에서 내면 그 통화로 바꿔 뺀다(v3.0.3)', () => {
  const paid = extra => calculate({ currency: 'KRW', budget: 0, activeCurrencies: ['KRW', 'JPY', 'USD'], initialBalances: { KRW: 0, USD: 500 }, expenses: [spend({ krw: 27600, paymentSource: 'wallet_USD', walletCurr: 'USD', ...extra })] }, { rateState: { liveRates: { JPY: 9.2, USD: 1380 } } }).wallets.USD.balance;
  assert.equal(paid(), 480, '¥3,000은 $3,000이 아니라 $20이다');
  assert.equal(paid({ type: 'income' }), 520);
});

test('예산이 외화 현금으로 적힌 예전 여행을 찾아 원화로 옮기고 되돌린다(v3.0.3)', () => {
  const { budgetAsCash, budgetInWon, moveBudgetToWon, moveBudgetBack } = CurrencyWallets;
  const old = () => yen({ initialBalances: { JPY: 100000, KRW: 0 }, expenses: [
    spend({ id: 'a', paymentSource: 'wallet_curr', walletCurr: 'JPY' }),
    spend({ id: 'b', payMethod: 'cash', paymentSource: 'wallet_curr', walletCurr: 'JPY' }),
    spend({ id: 'c' })] });
  assert.deepEqual(budgetAsCash(old()), { base: 'JPY', budget: 100000, cardSpends: 1 });
  assert.equal(budgetInWon(old()), false);
  for (const [why, trip] of Object.entries({
    '직접 확인했다': { ...old(), fundsConfirmed: true },
    '예산과 다른 돈을 적었다': { ...old(), initialBalances: { JPY: 30000, KRW: 0 } },
    '원화도 적었다': { ...old(), initialBalances: { JPY: 100000, KRW: 50000 } },
    '이미 원화로 센다': yen(),
    '예산이 없다': { ...old(), budget: 0, initialBalances: { JPY: 0, KRW: 0 } },
    '원화 여행': { ...old(), currency: 'KRW', initialBalances: { KRW: 100000 } }
  })) assert.equal(budgetAsCash(trip), null, why);
  const trip = old(), before = moveBudgetToWon(trip);
  assert.deepEqual(trip.expenses.map(item => [item.id, item.paymentSource, item.walletCurr]), [['a', 'wallet_krw', 'KRW'], ['b', 'wallet_curr', 'JPY'], ['c', 'wallet_krw', 'KRW']], '카드로 낸 것만 옮긴다');
  assert.equal(budgetInWon(trip), true);
  assert.equal(calculate(trip, at92).totalAssetBase, 91000, '예산 ¥100,000에서 ¥3,000씩 세 번 썼다');
  moveBudgetBack(trip, before);
  assert.deepEqual(trip, old());
});

test('지출은 여행 통화로 적은 금액 그대로 세고, 다른 통화만 원화를 거친다(v3.0.3)', () => {
  const { expenseIn, expenseKrw } = CurrencyWallets, rate = curr => ({ KRW: 1, JPY: 9.2, USD: 1380 })[curr];
  assert.equal(expenseIn(spend(), 'JPY', rate), 3000);
  assert.equal(expenseIn(spend(), 'KRW', rate), 27000);
  assert.equal(expenseIn({ curr: 'USD', amount: 10, krw: 13800 }, 'JPY', rate).toFixed(4), '1500.0000');
  assert.equal(expenseIn({ curr: 'KRW', amount: 9200 }, 'JPY', rate).toFixed(4), '1000.0000', '원화 값이 없어도 원화 지출은 안다');
  assert.equal(expenseKrw({ curr: 'JPY', amount: 100 }, rate), 920);
  assert.equal(expenseKrw({ currency: 'USD', amount: 1, amountKrw: '1400' }, rate), 1400);
  assert.deepEqual([null, '지출', { curr: 'JPY', amount: '많이' }].map(item => expenseIn(item, 'JPY', rate)), [0, 0, 0]);
});

test('금액 글은 통화의 기호와 자릿수를 따르고, 홈 카드에는 짧게 적는다(v3.0.3)', () => {
  const { formatAmount, compactAmount } = CurrencyWallets;
  assert.deepEqual([[3000, 'JPY'], [12.5, 'USD'], [100, 'USD'], [-500, 'KRW'], [-0.2, 'JPY'], [1234.6, 'KRW'], ['글자', 'EUR'], [undefined, 'KRW']].map(([value, curr]) => formatAmount(value, curr)),
    ['¥3,000', '$12.50', '$100', '-₩500', '¥0', '₩1,235', '€0', '₩0']);
  assert.deepEqual([[27600, 'KRW'], [920000, 'KRW'], [97300, 'JPY'], [100000, 'JPY'], [123400, 'JPY'], [10000000, 'VND'], [1234.56, 'USD'], [-250000, 'JPY']].map(([value, curr]) => compactAmount(value, curr)),
    ['₩3만', '₩92만', '¥97,300', '¥10만', '¥12.3만', '₫1,000만', '$1,235', '-¥25만']);
});

test('소수가 없는 통화의 소수와 터무니없이 큰 금액은 저장하지 않는다(v3.0.3)', () => {
  const problem = (amount, curr) => CurrencyWallets.amountProblem(amount, curr, code => ({ KRW: 1, JPY: 9.2, USD: 1380 })[code]);
  assert.deepEqual([[3000, 'JPY'], [0.5, 'USD'], [10000000000, 'KRW'], [1000000000, 'JPY']].map(([amount, curr]) => problem(amount, curr)), ['', '', '', '']);
  assert.match(problem(0.5, 'JPY'), /JPY는 소수점 없이/);
  assert.match(problem(10000000001, 'KRW'), /너무 큽니다/);
  assert.match(problem(1e13, 'JPY'), /너무 큽니다/);
  for (const amount of [0, -5, NaN, Infinity, '글자']) assert.match(problem(amount, 'USD'), /0보다 큰/, String(amount));
});

test('기준 통화별 소수점 반올림과 비정상 숫자 입력에서도 NaN이 나오지 않는다', () => {
  const trip = {
    id: 't-nan',
    currency: 'EUR',
    budget: 'not-a-number',
    activeCurrencies: ['EUR', 'KRW'],
    initialBalances: { EUR: 100.5, KRW: 10000 },
    expenses: [
      { id: 'e-bad', curr: 'EUR', amount: 'oops', krw: NaN, paymentSource: 'wallet_curr', walletCurr: 'EUR' }
    ]
  };
  const result = calculate(trip, { rateState: { liveRates: { EUR: 1500 } } });
  assert.equal(Number.isFinite(result.totalAssetKrw), true);
  assert.equal(Number.isFinite(result.totalAssetBase), true);
  // EUR 100.5 * 1500 = 150750 + KRW 10000 = 160750 -> / 1500 = 107.1666... -> 107.17
  assert.equal(result.totalAssetKrw, 160750);
  assert.equal(result.totalAssetBase, 107.17);
});

test('convert는 맞춤·실시간·MEP 환율을 단일 원천으로 계산하고 음수·NaN을 0으로 막는다', () => {
  const mepCustom = CurrencyWallets.convert(10000, 'ARS', { isMepEnabled: true, customRates: { ARS_MEP: 0.80 }, liveRates: { USD: 1400 } });
  assert.equal(mepCustom.krw, 8000);
  assert.equal(mepCustom.isMep, true);
  assert.match(mepCustom.rateLabel, /카드 환율 MEP/);
  assert.equal(Number(mepCustom.usd.toFixed(2)), Number((8000 / 1400).toFixed(2)));

  const official = CurrencyWallets.convert(10000, 'ARS', { isMepEnabled: false });
  assert.equal(official.krw, Math.round(10000 * CURRENCY_INFO.ARS.rate));
  assert.equal(official.isMep, false);
  assert.match(official.rateLabel, /시장 환율/);

  const clpCustom = CurrencyWallets.convert(10000, 'CLP', { customRates: { CLP: 1.6 } });
  assert.equal(clpCustom.krw, 16000);

  const clamped = CurrencyWallets.convert(-5000, 'USD', {});
  assert.equal(clamped.krw, 0);
  assert.equal(clamped.usd, 0);
});

test('exampleAmount는 입력칸 예시 금액을 그 여행의 통화로 대략 보여 준다(v2.9.4)', () => {
  const { exampleAmount } = CurrencyWallets;
  assert.equal(exampleAmount('KRW'), '약 2만 원');
  assert.equal(exampleAmount('TWD'), '약 480 TWD');
  assert.equal(exampleAmount('JPY'), '약 2,200 JPY');
  assert.equal(exampleAmount('USD'), '약 15 USD');
  assert.equal(exampleAmount('VND'), '약 360,000 VND');
  assert.equal(exampleAmount('PEN'), '약 56 PEN');
  assert.equal(exampleAmount('UNKNOWN'), '약 2만 원', '모르는 통화는 원화로');
  assert.equal(exampleAmount(undefined), '약 2만 원');
});

test('빠른 입력 금액은 통화마다 원화 약 1천·1만·5만·10만에 가깝다(v2.9.9)', () => {
  const { quickAmounts, shortAmount } = CurrencyWallets;
  assert.deepEqual(quickAmounts('USD'), [1, 10, 50, 100]);
  assert.deepEqual(quickAmounts('JPY'), [100, 1000, 5000, 10000]);
  assert.deepEqual(quickAmounts('VND'), [20000, 200000, 1000000, 2000000]);
  assert.deepEqual(quickAmounts('KRW'), [1000, 10000, 50000, 100000]);
  assert.deepEqual(quickAmounts('없는통화'), quickAmounts('KRW'));
  for (const code of Object.keys(CURRENCY_INFO)) {
    const values = quickAmounts(code);
    assert.equal(values.length, 4, code);
    assert.ok(values[0] >= 1 && values.every((value, index) => Number.isInteger(value) && (!index || value > values[index - 1])), `${code} ${values}`);
    assert.ok(values[3] * CURRENCY_INFO[code].rate <= 250000 && values[3] * CURRENCY_INFO[code].rate >= 50000, `${code} 가장 큰 단추가 원화 5만~25만 원 사이`);
  }
  assert.deepEqual([500, 1000, 5000, 10000, 200000, 1000000, 1500, 12000000].map(shortAmount), ['500', '1천', '5천', '1만', '20만', '100만', '1,500', '1,200만']);
});

test('동·루피아처럼 작은 환율을 0.06으로 뭉개지 않는다(v2.9.9)', () => {
  assert.equal(CurrencyWallets.convert(1, 'VND').rateLabel.split(' · ')[0], '1 VND = ₩0.055');
  assert.equal(CurrencyWallets.formatRate(9.2, 'JPY'), '9.20');
  assert.equal(CurrencyWallets.formatRate(1350.4, 'USD'), '1,350.4');
});

test('나라의 통화는 모두 표에 있고, 바뀐 통화는 새 통화로 고른다(v2.9.9)', async () => {
  const { default: Catalog } = await import('../js/domain/country-catalog.js');
  for (const country of Catalog.COUNTRY_DATABASE) if (country.currency) assert.ok(CURRENCY_INFO[country.currency], `${country.name} ${country.currency}`);
  // 불가리아는 2026-01-01에 유로로, 퀴라소는 2025-03-31에 카리브 길더로 바꿨다. 옛 통화로 적은 지출은 그대로 계산한다.
  assert.equal(Catalog.getCountryCurrency('불가리아'), 'EUR');
  assert.equal(Catalog.getCountryCurrency('퀴라소'), 'XCG');
  assert.ok(getRate('BGN') > 0 && getRate('ANG') > 0);
});
