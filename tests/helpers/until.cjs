/* 저장소·캐시처럼 비동기로 물어야 하는 조건을 기다린다(v3.0.2).
 * Playwright의 waitForFunction은 Promise를 돌려주는 함수를 기다리지 않고 바로 참으로 본다. 그러면 검사가 아무것도 확인하지 않고 지나간다. */
exports.until = async (page, ask, arg, { timeout = 8000 } = {}) => {
  const end = Date.now() + timeout;
  while (!(await page.evaluate(ask, arg))) {
    if (Date.now() > end) throw new Error(`${timeout / 1000}초를 기다려도 참이 되지 않는다: ${String(ask).slice(0, 200)}`);
    await page.waitForTimeout(50);
  }
};
