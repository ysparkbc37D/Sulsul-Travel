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
  assert.equal(result.wallets.USD.balance, 600);
  assert.equal(result.totalAssetBase, 600);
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
