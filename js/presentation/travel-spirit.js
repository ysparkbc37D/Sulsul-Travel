/* 여행정령(v2.9.1). 지도 가방을 멘 곰이 첫 화면·레벨·방문 지도·10초 기록에서 다음에 할 일을 알려 준다.
 * 이 파일이 정하는 것은 셋이다: 정령 그림의 포즈, 기기마다 모양이 다른 이모지를 대신하는 선 아이콘, 첫 화면의 작은 움직임.
 * 그림과 아이콘은 여기 적힌 이름만 그린다. 모르는 이름은 빈 문자열이라 화면이 깨지지 않는다.
 * 움직임은 배경 4px, 정령 6px을 넘지 않고, 움직임 줄이기를 켠 기기에서는 아예 걸지 않는다. */
(function (root) {
  'use strict';
  const T = root.SulsulTravel = root.SulsulTravel || {};

  // 24칸 격자에 두께 1.8로 그은 선. 끝과 모서리를 둥글려 정령 그림과 어울리게 한다.
  const ICONS = Object.freeze({
    sprout: 'M12 21v-9M12 14c0-4-3-6.5-7.5-6.5C4.5 11.5 7.5 14 12 14zM12 11.5c0-4.5 3-7.5 8-7.5 0 5-3 7.5-8 7.5z',
    compass: 'M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0M15.8 8.2l-2.3 5.3-5.3 2.3 2.3-5.3z',
    plane: 'M21 3L3 10.5l6.5 3.5L21 3zM21 3l-7.5 18-4-7',
    globe: 'M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0M3.5 9.5h17M3.5 14.5h17M12 3c3.5 4 3.5 14 0 18M12 3c-3.5 4-3.5 14 0 18',
    mountain: 'M2.5 19.5L9 7.5l4 7 2.5-4 6 9zM7 11.5l2 1.5 2-1.5',
    crown: 'M4.5 18.5h15M4.5 15.5L3 7.5l5 4 4-7 4 7 5-4-1.5 8z',
    spark: 'M11 3.5l2 6 6 2-6 2-2 6-2-6-6-2 6-2zM19 16.5v4M17 18.5h4',
    map: 'M9 4L3 6.5v13.5L9 17.5l6 2.5 6-2.5V4l-6 2.5zM9 4v13.5M15 6.5V20',
    ticket: 'M3.5 7h17v3a2 2 0 0 0 0 4v3h-17v-3a2 2 0 0 0 0-4zM14 8.5v1.5M14 13.5V15',
    flag: 'M6 21V4M6 5c4-2 7.5 2 12.5 0v8c-5 2-8.5-2-12.5 0',
    book: 'M12 6.5C10 5 7 4.5 3.5 5v13.5c3.5-.5 6.5 0 8.5 1.5 2-1.5 5-2 8.5-1.5V5c-3.5-.5-6.5 0-8.5 1.5zM12 6.5V20',
    camera: 'M3.5 8H7l1.7-2.5h6.6L17 8h3.5v11.5h-17zM8.5 13.5a3.5 3.5 0 1 0 7 0a3.5 3.5 0 1 0-7 0',
    card: 'M3 6h18v12.5H3zM3 10.5h18M7 15h4',
    suitcase: 'M4 8h16v12H4zM9 8V4.5h6V8M9 12v4M15 12v4',
    calendar: 'M4 6h16v14.5H4zM4 10.5h16M8.5 3.5v4M15.5 3.5v4',
    pencil: 'M4 20l1.2-4.5L16.5 4.2l3.3 3.3L8.5 18.8zM14 6.7l3.3 3.3',
    heart: 'M12 20s-8-4.8-8-10.5A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 8 2.5C20 15.2 12 20 12 20z',
    repeat: 'M5 11a7 7 0 0 1 12-4l2 2M19 4.5V9h-4.5M19 13a7 7 0 0 1-12 4l-2-2M5 19.5V15h4.5',
    thumb: 'M8 11l4-7.5c1.6 0 2.7 1.1 2.7 2.7L14 10h4.8c1.2 0 2 1 1.8 2.2l-1.2 5.8c-.2 1-1 1.5-2 1.5H8zM8 11H4v8.5h4',
    pin: 'M12 21s-6.5-6-6.5-11.2a6.5 6.5 0 0 1 13 0C18.5 15 12 21 12 21zM9.7 9.8a2.3 2.3 0 1 0 4.6 0a2.3 2.3 0 1 0-4.6 0',
    lock: 'M5 11h14v9.5H5zM8 11V8a4 4 0 0 1 8 0v3M12 14.5V17',
    list: 'M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01',
    clock: 'M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0M12 7v5l3.5 2',
    letter: 'M3 6h18v12.5H3zM3.5 7l8.5 6.5L20.5 7',
    people: 'M6 8.5a3 3 0 1 0 6 0a3 3 0 1 0-6 0M3.5 19.5c0-3.5 2.5-5.5 5.5-5.5s5.5 2 5.5 5.5M15.5 5.8a3 3 0 0 1 0 5.4M17 14.3c2.2.7 3.5 2.5 3.5 5.2',
    bubble: 'M3.5 5h17v11.5H12L7.5 20v-3.5h-4z',
    wave: 'M3 9c3-3 6 3 9 0s6 3 9 0M3 15.5c3-3 6 3 9 0s6 3 9 0',
    city: 'M3 20h18M4.5 20V10H10M10 20V4h6v16M16 11h3.5v9M12.5 8h1M12.5 12h1',
    food: 'M7 3v18M4.5 3v4.5a2.5 2.5 0 0 0 5 0V3M17 21v-8M17 13c-2 0-3-2-3-5s1.5-5 3-5z',
    spa: 'M4.5 14.5c0 3.5 3.3 5.5 7.5 5.5s7.5-2 7.5-5.5M8.5 4c-1.5 2.2 1.5 3.8 0 6.5M12 3c-1.5 2.2 1.5 4.8 0 7.5M15.5 4c-1.5 2.2 1.5 3.8 0 6.5',
    island: 'M4 20c2-2.5 5-3.5 8-3.5s6 1 8 3.5M12.5 16.5c.5-4 0-6.5-1-9M11.5 7.5C8.5 6 6 7.5 5 10M11.5 7.5c3-2 6-1 7 2M11.5 7.5c0-2.5 1.5-4 4-4',
    temple: 'M4 20h16M4.5 9.5h15L12 4zM7 9.5V17M12 9.5V17M17 9.5V17M5.5 17h13',
    tree: 'M12 21v-5.5M12 3l5 6h-2.5l4 6.5h-13l4-6.5H7z',
    house: 'M3.5 11.5L12 4l8.5 7.5M6 10v10h12V10M10 20v-5.5h4V20',
    moon: 'M19.5 14.5A8.2 8.2 0 1 1 10 4.3a6.5 6.5 0 0 0 9.5 10.2z',
    leaf: 'M5 19C4.5 10.5 10 5 19.5 4.5 19.5 14 13.5 19.5 5 19zM3.5 20.5L13 11',
    cup: 'M5 8.5h11V14a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5zM16 10h1.5a2.4 2.4 0 0 1 0 4.8H16M8.5 3.5v2M12.5 3.5v2',
    tag: 'M4 4h8l8.5 8.5-8 8L4 12zM8.2 8.2h.01',
    link: 'M10 14a4 4 0 0 0 5.7 0l3-3A4 4 0 0 0 13 5.3l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
    phone: 'M7 2.5h10v19H7zM12 6.5v8M9 11.5l3 3 3-3',
    signal: 'M12 20.5h.01M8.5 16.5a5 5 0 0 1 7 0M5.5 13a9.3 9.3 0 0 1 13 0M2.5 9.5a13.5 13.5 0 0 1 19 0'
  });

  // 방문 지도에서 고르는 종류 → 아이콘. 저장된 값은 종류 이름뿐이라 그림을 바꿔도 기록은 그대로다.
  const TAGS = Object.freeze({ 바다: 'wave', 산: 'mountain', 도시: 'city', 음식: 'food', 온천: 'spa', 섬: 'island', 역사: 'temple', 자연: 'tree', 골목: 'house', 야경: 'moon', 힐링: 'leaf', 카페: 'cup' });

  // 이름(파일 이름과 같다) → [너비, 높이]. 새 그림은 sw.js 목록에도 적어야 배포되고 오프라인에서 보인다.
  const POSES = Object.freeze({ map: [376, 438], sprout: [231, 225], pencil: [231, 225], pin: [376, 662] });

  const VISIBILITY = Object.freeze({ private: 'lock', link: 'people', public: 'globe' });

  const own = (table, name) => Object.prototype.hasOwnProperty.call(table, name) ? table[name] : null;

  function iconHtml(name) {
    const pathHtml = own(ICONS, name);
    return pathHtml ? `<svg class="spirit-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="${pathHtml}"/></svg>` : '';
  }

  const tagIconHtml = tag => iconHtml(own(TAGS, tag) || 'tag');
  const visibilityIconHtml = id => iconHtml(own(VISIBILITY, id) || 'lock');

  // 옆에 늘 같은 뜻의 글이 있으므로 읽어 주는 이름은 비운다.
  function poseHtml(name) {
    const size = own(POSES, name);
    if (!size) return '';
    const nameHtml = name; // 위 표에 있는 이름만 여기까지 온다
    return `<img class="spirit-pose spirit-pose-${nameHtml}" src="icons/spirit/${nameHtml}.webp" width="${Number(size[0])}" height="${Number(size[1])}" alt="" loading="lazy" decoding="async">`;
  }

  // 첫 화면: 손가락이나 마우스, 스크롤을 따라 배경과 정령이 서로 다르게 조금 움직인다.
  function bindHero(hero) {
    if (!hero || hero.dataset.spiritBound) return false;
    hero.dataset.spiritBound = '1';
    const calm = root.matchMedia ? root.matchMedia('(prefers-reduced-motion: reduce)') : null;
    const clamp = value => Math.max(-1, Math.min(1, value));
    let x = 0, y = 0, frame = 0;
    const draw = () => {
      frame = 0;
      const still = calm?.matches || hero.hidden;
      hero.style.setProperty('--spirit-x', still ? '0' : x.toFixed(3));
      hero.style.setProperty('--spirit-y', still ? '0' : y.toFixed(3));
    };
    const queue = () => { if (!frame) frame = root.requestAnimationFrame(draw); };
    hero.addEventListener('pointermove', event => {
      const box = hero.getBoundingClientRect();
      x = clamp((event.clientX - box.left) / Math.max(1, box.width) * 2 - 1);
      queue();
    }, { passive: true });
    hero.addEventListener('pointerleave', () => { x = 0; queue(); }, { passive: true });
    root.addEventListener('scroll', () => { if (hero.hidden) return; y = clamp(root.scrollY / 400); queue(); }, { passive: true });
    calm?.addEventListener?.('change', queue);
    return true;
  }

  T.TravelSpirit = Object.freeze({ iconHtml, tagIconHtml, visibilityIconHtml, poseHtml, bindHero, icons: Object.freeze(Object.keys(ICONS)), poses: Object.freeze(Object.keys(POSES)) });

  if (root.document) {
    const start = () => bindHero(root.document.getElementById('demo-onboarding-offer'));
    if (root.document.readyState === 'loading') root.document.addEventListener('DOMContentLoaded', start, { once: true });
    else start();
  }
})(typeof window !== 'undefined' ? window : globalThis);
