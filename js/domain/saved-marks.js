/* 여행 자료에 저장된 표시와 선 아이콘의 대응표 (v3.0.1, SulsulTravel.SavedMarks). DOM과 저장소에 의존하지 않는다.
 * 일정의 typeIcon, 여행의 coverEmoji, 여행지 안내의 이름표에는 예전부터 그림 글자를 적어 왔다. 예전 버전과 공유 사본도 읽는 값이라
 * 저장 값은 그대로 두고, 화면에는 여기서 찾은 이름의 선 아이콘을 그린다(presentation/travel-spirit.js).
 * 화면 코드(index.html, js/presentation, js/app)에는 그림 글자를 적지 않는다(lint ICON01). 국기만 예외다.
 *   nameOf(mark)      표시 하나의 아이콘 이름. 여기 없는 것은 여행자가 고른 것으로 보고 빈 글을 돌려준다(그대로 보인다)
 *   split(text)       문구 맨 앞의 표시를 떼어 { name, text }로 나눈다. 모르는 표시는 글로 남긴다
 *   forCategory(cat)  새 일정에 저장할 typeIcon */
(function (root) {
  'use strict';
  const T = root.SulsulTravel = root.SulsulTravel || {};

  const TABLE = {
    food: '🍽 🍜 🍲 🍗 🥩 🥟 🍞 🍄', cake: '🍰', glass: '🍸 🍷', cup: '☕ 🍵', bed: '🏨', bus: '🚌 🚐', car: '🚗 🚕 🛵 🚲 🛞', train: '🚄 🚆', boat: '🚢',
    plane: '✈ 🛫 🛬', bag: '🛍', box: '📦', card: '💳', cash: '💵', purse: '💰', swap: '💱', spend: '🔴', income: '🟢', scale: '⚖', receipt: '🧾', ticket: '🎟 🎫 🎭 🎸 💃 🎬',
    alert: '⚠', siren: '🚨', check: '✅ 🎉', cross: '❌', info: 'ℹ', bulb: '💡', target: '🎯', star: '⭐ 🌟', medal: '🥇 🥈 🥉', key: '🔑', trash: '🗑', save: '💾', cloud: '☁',
    send: '📤', undo: '↩', repeat: '🔄', doc: '📄 📜', list: '📋', mic: '🎙 🗣', megaphone: '📢', sliders: '⚙', palette: '🎨', phone: '📲', device: '📱', signal: '📡 🛰', spark: '✨ 🤖 🪄 ⚡',
    pencil: '✏ ✍ 📝', letter: '📮', lock: '🔒', people: '🤝 👥 👨‍👩‍👧', camera: '📷 📸', book: '📖', calendar: '📅 🗓', clock: '🕒 ⏱ ⏳', heart: '💖', crown: '👑', tag: '🏷',
    globe: '🌎 🌍 🌏 🌐', map: '🗺', pin: '📍 📌', compass: '🧭', suitcase: '🧳', flag: '🏁', sprout: '🌱',
    sun: '☀ 🌅 🏜 🪐', moon: '🌙 🌃 🏮', rain: '🌧 🌦', snow: '❄ 🧂', wind: '💨 🫁', drop: '💧', coat: '🧥', boots: '🥾 🧗', pill: '💊', plug: '🔌', backpack: '🎒', tired: '🥱', skip: '⏩',
    wave: '🌊', mountain: '⛰ 🏔 🏞 🪨 🚠 🦙 🐯', city: '🏙 🗽', temple: '🏛 🏯 🛕', house: '🏘', tree: '🌲 🌾', leaf: '🧘 🌿 🌸 🍁', spa: '♨', island: '🏝'
  };
  const bare = mark => String(mark || '').replace(/\uFE0F/g, '').trim();
  const NAMES = new Map(Object.entries(TABLE).flatMap(([name, marks]) => marks.split(' ').map(mark => [bare(mark), name])));
  const LEAD = /^((?:\p{Extended_Pictographic}\uFE0F?)(?:\u200D\p{Extended_Pictographic}\uFE0F?)*)\s*/u;

  const nameOf = mark => NAMES.get(bare(mark)) || '';

  function split(value) {
    const text = String(value ?? ''), lead = LEAD.exec(text), name = lead ? nameOf(lead[1]) : '';
    return name ? { name, text: text.slice(lead[0].length) } : { name: '', text };
  }

  const SPOT = Object.freeze({
    meal: '🍽️', food: '🍽️', snack: '🍰', drink: '🍸', beverage: '☕', lodging: '🏨', transport: '🚕', flight: '🚕', rental: '🚗',
    tour: '🎟️', shopping: '🛍️', etc: '📦'
  });
  const forCategory = cat => Object.prototype.hasOwnProperty.call(SPOT, cat) ? SPOT[cat] : '💳';

  T.SavedMarks = Object.freeze({ nameOf, split, forCategory, marks: Object.freeze([...NAMES.keys()]) });
})(globalThis);
