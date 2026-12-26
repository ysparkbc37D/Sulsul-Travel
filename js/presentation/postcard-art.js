/* 여행 엽서 그림 (v3.0.1, SulsulTravel.PostcardArt). 1080×1350 캔버스에 엽서 한 장을 그린다. 창과 공유·저장은 postcard-ui.js가 맡는다.
 * 엽서는 저장해서 남에게 보내는 그림이라 앱 테마와 상관없이 늘 같은 종이색이다. 색은 PAPERS 한 곳에 둔다.
 * ctx.filter와 ctx.letterSpacing은 예전 아이폰 사파리에 없어 쓰지 않는다. 바랜 사진은 색을 겹쳐 만든다.
 *   STYLES                                      고를 수 있는 스타일 [{ id, icon, label }]
 *   paint(canvas, postcard, { style, photo })   사진이 없으면 그 지역의 지도를 크게 그린다
 *   loaderOf(postcard)                          이 엽서가 쓰는 지도 경계선을 받는 일(ready · load). 쓰지 않으면 null
 *   loadFonts(postcard)                         명조체와 필기체를 잠깐 기다린다. 오지 않으면 기기에 있는 명조체로 그린다 */
(function (root) {
  'use strict';
  const T = root.SulsulTravel = root.SulsulTravel || {};
  const ns = () => root.SulsulTravel || {};
  const W = 1080, H = 1350;
  const SERIF = '"Noto Serif KR", "Nanum Myeongjo", AppleMyungjo, Batang, serif';
  const SANS = 'Pretendard, -apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
  const SCRIPT = '"Great Vibes", "Dancing Script", "Brush Script MT", cursive';

  const STYLES = Object.freeze([['classic', 'square', '클래식'], ['journal', 'doc', '저널'], ['vintage', 'tag', '빈티지']].map(([id, icon, label]) => Object.freeze({ id, icon, label })));
  // sea·land·edge는 지도의 바탕·땅·경계, mark는 다녀온 곳, gold는 우표, pin은 핀
  const PAPERS = Object.freeze({
    classic: Object.freeze({ paper: '#fdfaf2', ink: '#2c2722', soft: '#756b5e', line: '#dfd4bf', gold: '#c5a163', goldInk: '#6b4f1d', pin: '#dba53f', sea: '#f1ecdf', land: '#dbe4d3', edge: '#a3b39a', mark: '#3f7d5f', markEdge: '#1f4d38' }),
    journal: Object.freeze({ paper: '#fffefa', ink: '#1f2a24', soft: '#66706a', line: '#cfd6cf', gold: '#b98a3c', goldInk: '#5f4413', pin: '#d9a441', sea: '#eef2ec', land: '#d5dfd3', edge: '#9bab9b', mark: '#2f6a50', markEdge: '#173f2d' }),
    vintage: Object.freeze({ paper: '#ecdcbb', ink: '#46301c', soft: '#7b5f42', line: '#a37c52', gold: '#a8653a', goldInk: '#5b2f16', pin: '#e6bd74', sea: '#e6d3ab', land: '#d2b98a', edge: '#a3845a', mark: '#8c4f2c', markEdge: '#4f2a14' })
  });

  // ── 글자 ──
  const font = (weight, size, family) => `${weight} ${size}px ${family}`;

  // 낱말 사이에서 줄을 바꾼다. 한 줄보다 긴 낱말만 글자에서 끊는다.
  function linesOf(ctx, text, width) {
    const lines = [];
    let line = '';
    const push = () => { if (line) lines.push(line); line = ''; };
    for (const word of String(text || '').split(/\s+/).filter(Boolean)) {
      const next = line ? `${line} ${word}` : word;
      if (ctx.measureText(next).width <= width) { line = next; continue; }
      push();
      for (const letter of word) {
        if (line && ctx.measureText(line + letter).width > width) push();
        line += letter;
      }
    }
    push();
    return lines;
  }

  // 큰 글자부터 재서 칸(width × tall)에 처음 들어가는 크기를 쓴다. 끝까지 넘치면 줄임표로 맺고, 들어가면 줄 길이를 고르게 맞춘다.
  function fit(ctx, text, { width, tall, leading, sizes, weight = 600, family = SERIF }) {
    let size = sizes[0], lines = [], max = 1;
    for (size of sizes) {
      ctx.font = font(weight, size, family);
      max = Math.max(1, Math.floor(tall / (size * leading)));
      lines = linesOf(ctx, text, width);
      if (lines.length <= max) break;
    }
    if (lines.length > max) {
      let last = [...lines[max - 1]];
      while (last.length && ctx.measureText(`${last.join('')}…`).width > width) last = last.slice(0, -1);
      return { size, lines: [...lines.slice(0, max - 1), `${last.join('').trimEnd()}…`] };
    }
    const longest = Math.max(0, ...String(text || '').split(/\s+/).map(word => ctx.measureText(word).width));
    let low = Math.min(width, Math.max(longest, width / 2)), high = width;
    while (high - low > 6) {
      const middle = (low + high) / 2;
      if (linesOf(ctx, text, middle).length <= lines.length) high = middle; else low = middle;
    }
    return { size, lines: linesOf(ctx, text, high) };
  }

  function write(ctx, text, x, y, { size, weight = 500, family = SANS, color, align = 'left', width }) {
    ctx.font = font(weight, size, family);
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(text, x, y, width);
  }

  function writeLines(ctx, block, x, y, { color, weight = 600, family = SERIF, leading = 1.4 }) {
    block.lines.forEach((line, i) => write(ctx, line, x, y + i * block.size * leading, { size: block.size, weight, family, color }));
    return y + (block.lines.length - 1) * block.size * leading;
  }

  // 글자 사이를 벌려 가운데 쓴다.
  function writeSpaced(ctx, text, centerX, y, gap, { size, weight = 700, family = SERIF, color }) {
    ctx.font = font(weight, size, family);
    const widths = [...text].map(letter => ctx.measureText(letter).width);
    let x = centerX - (widths.reduce((sum, width) => sum + width, 0) + gap * (widths.length - 1)) / 2;
    [...text].forEach((letter, i) => { write(ctx, letter, x, y, { size, weight, family, color }); x += widths[i] + gap; });
  }

  const placeOf = ({ map, pathLabel }) => (map.kind === 'domestic' ? map.regionLabel : pathLabel).replace(/\s*[>·]\s*/g, ' ');
  const dateOf = ({ date }) => String(date || '').replace(/-/g, '.');
  const aboutOf = postcard => [placeOf(postcard), dateOf(postcard)].filter(Boolean).join(' · ');

  // ── 지도 ──
  const loaderOf = ({ map }) => map.kind === 'domestic' ? ns().KoreaMapLoader : map.countryCode ? ns().WorldMapLoader : null;

  // { frame: [x, y, 너비, 높이], shapes: [{ d, mark }], pin: [x, y] }. 경계선을 아직 받지 못했으면 null이다.
  function mapOf({ map, regionName }) {
    if (map.kind === 'domestic') {
      const shapes = map.bgPaths.filter(item => item.path).map(item => ({ d: item.path, mark: item.isTarget }));
      return shapes.length ? { frame: map.viewBox.split(/\s+/).map(Number), shapes, pin: null } : null;
    }
    const world = ns().WorldMap, code = map.countryCode;
    if (!world || !code) return null;
    const at = map.coords || ns().PlaceCoords.locate(regionName, [map.countryName]), pin = at ? world.point(at.lng, at.lat) : world.center(code);
    const [left, top, right, bottom] = world.box(code) || (pin ? [pin[0] - 6, pin[1] - 6, pin[0] + 6, pin[1] + 6] : []);
    if (left === undefined) return null;
    const room = Math.max(right - left, bottom - top), pad = room * .12, frame = [left - pad, top - pad, right - left + pad * 2, bottom - top + pad * 2];
    const near = box => box && box[0] < right + room * 2 && box[2] > left - room * 2 && box[1] < bottom + room * 2 && box[3] > top - room * 2;
    return { frame, pin, shapes: world.codes.filter(other => near(world.box(other))).map(other => ({ d: world.path(other), mark: other === code })) };
  }

  function drawShapes(ctx, map, { x, y, w, h }, inset, colors, line) {
    const [left, top, wide, tall] = map.frame, scale = Math.min((w - inset * 2) / wide, (h - inset * 2) / tall);
    const originX = x + (w - wide * scale) / 2 - left * scale, originY = y + (h - tall * scale) / 2 - top * scale;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    ctx.translate(originX, originY);
    ctx.scale(scale, scale);
    ctx.lineJoin = 'round';
    for (const { d, mark } of [...map.shapes].sort((a, b) => a.mark - b.mark)) {
      const path = new Path2D(d);
      ctx.fillStyle = mark ? colors.mark : colors.land;
      ctx.strokeStyle = mark ? colors.markEdge : colors.edge;
      ctx.lineWidth = line / scale;
      ctx.fill(path, 'evenodd');
      ctx.stroke(path);
    }
    ctx.restore();
    return map.pin && [originX + map.pin[0] * scale, originY + map.pin[1] * scale];
  }

  function drawPin(ctx, [x, y], color, edge) {
    ctx.save();
    ctx.translate(x, y);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(-13, -20, -25, -32, -25, -47);
    ctx.arc(0, -47, 25, Math.PI, 0);
    ctx.bezierCurveTo(25, -32, 13, -20, 0, 0);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = edge;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, -47, 9, 0, Math.PI * 2);
    ctx.fillStyle = '#fffaf0';
    ctx.fill();
    ctx.restore();
  }

  function drawCompass(ctx, x, y, radius, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.strokeStyle = ctx.fillStyle = color;
    ctx.lineWidth = Math.max(1.5, radius * .02);
    for (const ring of [1, .86]) { ctx.beginPath(); ctx.arc(0, 0, radius * ring, 0, Math.PI * 2); ctx.stroke(); }
    for (let i = 0; i < 8; i++) {
      const long = radius * (i % 2 ? .4 : .76), side = radius * .11;
      ctx.beginPath();
      ctx.moveTo(0, -long);
      ctx.lineTo(side, -side);
      ctx.lineTo(0, 0);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(0, -long);
      ctx.lineTo(-side, -side);
      ctx.lineTo(0, 0);
      ctx.closePath();
      ctx.stroke();
      ctx.rotate(Math.PI / 4);
    }
    ctx.restore();
  }

  // 사진 자리. 사진이 없으면 지도를, 지도도 없으면 나침반을 그린다.
  function drawScene(ctx, postcard, photo, box, colors) {
    const { x, y, w, h } = box;
    ctx.fillStyle = colors.sea;
    ctx.fillRect(x, y, w, h);
    if (photo) {
      const width = photo.naturalWidth || photo.width, height = photo.naturalHeight || photo.height, scale = Math.max(w / width, h / height);
      ctx.drawImage(photo, (width - w / scale) / 2, (height - h / scale) / 2, w / scale, h / scale, x, y, w, h);
      return;
    }
    const map = mapOf(postcard), pin = map && drawShapes(ctx, map, box, 44, colors, 2);
    if (!map) drawCompass(ctx, x + w / 2, y + h / 2, Math.min(w, h) * .3, colors.edge);
    if (pin) drawPin(ctx, pin, colors.pin, colors.goldInk);
  }

  // ── 우표와 소인 ──
  // 가장자리를 둥글게 파낸 우표. 안에는 다녀온 곳의 모양을 넣는다.
  function drawStamp(ctx, postcard, { x, y, w, h }, colors) {
    const hole = 6, across = Math.round(w / 19), down = Math.round(h / 19), stepX = w / across, stepY = h / down;
    ctx.save();
    ctx.shadowColor = 'rgba(60, 40, 10, .22)';
    ctx.shadowBlur = 8;
    ctx.shadowOffsetY = 3;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let i = 0; i < across; i++) ctx.arc(x + stepX * (i + .5), y, hole, Math.PI, 0, true);
    ctx.lineTo(x + w, y);
    for (let i = 0; i < down; i++) ctx.arc(x + w, y + stepY * (i + .5), hole, -Math.PI / 2, Math.PI / 2, true);
    ctx.lineTo(x + w, y + h);
    for (let i = across - 1; i >= 0; i--) ctx.arc(x + stepX * (i + .5), y + h, hole, 0, Math.PI, true);
    ctx.lineTo(x, y + h);
    for (let i = down - 1; i >= 0; i--) ctx.arc(x, y + stepY * (i + .5), hole, Math.PI / 2, -Math.PI / 2, true);
    ctx.closePath();
    ctx.fillStyle = colors.gold;
    ctx.fill();
    ctx.restore();
    const face = { x: x + 15, y: y + 15, w: w - 30, h: h - 30 };
    ctx.strokeStyle = '#fffaf0';
    ctx.lineWidth = 3;
    ctx.strokeRect(face.x, face.y, face.w, face.h);
    const map = mapOf(postcard), picture = { x: face.x, y: face.y + 4, w: face.w, h: face.h - 36 };
    if (map) {
      // 우표에는 이웃 나라 없이 그 나라만 넣는다. 국내는 시·도의 모양을 함께 보인다.
      const shapes = postcard.map.kind === 'domestic' ? map.shapes : map.shapes.filter(shape => shape.mark);
      drawShapes(ctx, { ...map, shapes }, picture, 6, { land: 'rgba(255, 250, 240, .38)', edge: 'rgba(255, 250, 240, .75)', mark: '#fffaf0', markEdge: '#fffaf0' }, 1);
    } else drawCompass(ctx, picture.x + picture.w / 2, picture.y + picture.h / 2, picture.h * .38, '#fffaf0');
    write(ctx, postcard.map.kind === 'domestic' ? postcard.regionName : postcard.map.countryName || 'TRAVEL', x + w / 2, y + h - 24, { size: 19, weight: 700, color: '#fffaf0', align: 'center', width: face.w - 8 });
  }

  function drawWaves(ctx, x, y, width, color) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.globalAlpha = .55;
    ctx.lineWidth = 2.5;
    for (let row = 0; row < 6; row++) {
      ctx.beginPath();
      for (let step = 0; step <= width; step += 4) {
        const level = y + row * 15 + Math.sin(step / 17) * 5;
        if (step) ctx.lineTo(x + step, level); else ctx.moveTo(x, level);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawPostmark(ctx, postcard, x, y, radius, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-.16);
    ctx.globalAlpha = .72;
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    for (const ring of [1, .74]) { ctx.beginPath(); ctx.arc(0, 0, radius * ring, 0, Math.PI * 2); ctx.stroke(); }
    const [year, month, day] = String(postcard.date || '').split('-');
    if (day) {
      write(ctx, `${month}.${day}`, 0, 6, { size: radius * .42, weight: 800, color, align: 'center' });
      write(ctx, year, 0, radius * .42, { size: radius * .27, weight: 700, color, align: 'center' });
    }
    write(ctx, 'SULSUL', 0, -radius * .42, { size: radius * .19, weight: 800, color, align: 'center' });
    ctx.restore();
  }

  const drawName = (ctx, x, y, size, color, align) => write(ctx, 'Sulsul Travel', x, y, { size, weight: 400, family: SCRIPT, color, align });
  const addressOf = ({ appUrl }) => String(appUrl || '').replace(/^https?:\/\//, '');

  function drawRule(ctx, x1, y1, x2, y2, color, width) {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }

  // ── 세 가지 엽서 ──
  // 클래식: 큰 사진 아래에 한 줄과 우표
  function paintClassic(ctx, postcard, photo, colors) {
    drawScene(ctx, postcard, photo, { x: 54, y: 54, w: 972, h: 936 }, colors);
    const phrase = fit(ctx, postcard.oneLine || postcard.title, { width: 660, tall: 200, leading: 1.36, sizes: [64, 58, 52, 46, 40] }), rest = (phrase.lines.length - 1) * phrase.size * 1.36;
    const last = writeLines(ctx, phrase, 74, 1128 - rest / 2 + phrase.size * .12, { color: colors.ink, leading: 1.36 });
    write(ctx, aboutOf(postcard), 74, Math.max(last + 74, 1262), { size: 30, color: colors.soft, width: 660 });
    drawStamp(ctx, postcard, { x: 850, y: 1036, w: 152, h: 176 }, colors);
    drawWaves(ctx, 768, 1078, 196, colors.soft);
    drawName(ctx, 1004, 1274, 46, colors.goldInk, 'right');
  }

  // 저널: 잡지의 한 면처럼 제목을 먼저 읽는다
  function paintJournal(ctx, postcard, photo, colors) {
    write(ctx, '여행 저널', 64, 88, { size: 26, weight: 700, color: colors.mark });
    write(ctx, dateOf(postcard), W - 64, 88, { size: 26, weight: 600, color: colors.soft, align: 'right' });
    drawRule(ctx, 64, 114, W - 64, 114, colors.ink, 5);
    drawRule(ctx, 64, 124, W - 64, 124, colors.ink, 1.5);
    const title = fit(ctx, postcard.title, { width: W - 128, tall: 182, leading: 1.32, sizes: [68, 60, 52, 46], weight: 700 }), bottom = writeLines(ctx, title, 64, 150 + title.size, { color: colors.ink, weight: 700, leading: 1.32 });
    const top = bottom + 44, foot = 1236, quote = fit(ctx, postcard.oneLine === postcard.title ? '' : postcard.oneLine, { width: 840, tall: 190, leading: 1.55, sizes: [40, 36, 32], weight: 500 }), quoteTall = quote.lines.length * quote.size * 1.55;
    const tags = postcard.tags.map(tag => `#${tag}`).join('  '), sceneTall = foot - top - quoteTall - (quote.lines.length ? 88 : 56);
    drawScene(ctx, postcard, photo, { x: 64, y: top, w: W - 128, h: sceneTall }, colors);
    let y = top + sceneTall + 46;
    write(ctx, placeOf(postcard), 64, y, { size: 28, weight: 700, color: colors.mark, width: 560 });
    if (tags) write(ctx, tags, W - 64, y, { size: 25, weight: 500, color: colors.soft, align: 'right', width: 380 });
    if (quote.lines.length) {
      y += 28 + quote.size;
      drawRule(ctx, 67, y - quote.size * .86, 67, y + (quote.lines.length - 1) * quote.size * 1.55 + quote.size * .22, colors.gold, 6);
      writeLines(ctx, quote, 98, y, { color: colors.ink, weight: 500, leading: 1.55 });
    }
    drawRule(ctx, 64, 1262, W - 64, 1262, colors.line, 2);
    drawName(ctx, 64, 1314, 44, colors.ink);
    write(ctx, addressOf(postcard), W - 64, 1308, { size: 24, color: colors.soft, align: 'right' });
  }

  // 빈티지: 바랜 사진 아래에 옛 엽서의 뒷면을 잇는다
  function paintVintage(ctx, postcard, photo, colors) {
    const shade = ctx.createRadialGradient(W / 2, H / 2, 420, W / 2, H / 2, 900);
    shade.addColorStop(0, 'rgba(120, 78, 32, 0)');
    shade.addColorStop(1, 'rgba(120, 78, 32, .26)');
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, W, H);
    // 종이의 티. 늘 같은 자리에 찍어 다시 그려도 그림이 달라지지 않는다.
    ctx.fillStyle = 'rgba(96, 62, 28, .16)';
    for (let i = 0, seed = 7; i < 260; i++) {
      seed = (seed * 48271) % 2147483647;
      const x = seed % W, y = Math.floor(seed / 1499) % H;
      ctx.fillRect(x, y, 1 + seed % 3, 1 + seed % 2);
    }
    for (const [inset, width] of [[30, 4], [42, 1.5]]) { ctx.strokeStyle = colors.line; ctx.lineWidth = width; ctx.strokeRect(inset, inset, W - inset * 2, H - inset * 2); }
    const scene = { x: 88, y: 88, w: W - 176, h: 660 };
    ctx.fillStyle = '#f8efda';
    ctx.fillRect(scene.x - 16, scene.y - 16, scene.w + 32, scene.h + 32);
    drawScene(ctx, postcard, photo, scene, colors);
    if (photo) {
      ctx.save();
      for (const [mode, color] of [['color', 'rgba(134, 104, 72, .9)'], ['multiply', 'rgba(248, 230, 194, .8)'], ['screen', 'rgba(74, 52, 30, .4)']]) {
        ctx.globalCompositeOperation = mode;
        ctx.fillStyle = color;
        ctx.fillRect(scene.x, scene.y, scene.w, scene.h);
      }
      ctx.restore();
    }
    writeSpaced(ctx, 'POST CARD', W / 2, 838, 14, { size: 38, color: colors.ink });
    for (const side of [-1, 1]) drawRule(ctx, W / 2 + side * 196, 825, W / 2 + side * 420, 825, colors.line, 2);
    drawRule(ctx, 624, 878, 624, 1262, colors.line, 2);
    const phrase = fit(ctx, postcard.oneLine || postcard.title, { width: 500, tall: 300, leading: 1.5, sizes: [48, 44, 40, 36, 32] });
    writeLines(ctx, phrase, 88, 900 + phrase.size, { color: colors.ink, leading: 1.5 });
    drawName(ctx, 88, 1262, 50, colors.ink);
    drawStamp(ctx, postcard, { x: 852, y: 872, w: 140, h: 164 }, colors);
    drawPostmark(ctx, postcard, 806, 968, 74, colors.goldInk);
    [placeOf(postcard), dateOf(postcard), addressOf(postcard)].forEach((text, i) => {
      const y = 1118 + i * 66;
      drawRule(ctx, 656, y + 14, W - 88, y + 14, colors.line, 1.5);
      write(ctx, text, 664, y, { size: i === 2 ? 23 : 30, weight: 600, family: SERIF, color: colors.ink, width: W - 88 - 672 });
    });
  }

  const PAINTERS = Object.freeze({ classic: paintClassic, journal: paintJournal, vintage: paintVintage });

  function paint(canvas, postcard, { style = 'classic', photo = null } = {}) {
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d'), colors = PAPERS[style] || PAPERS.classic;
    if (!ctx) return false;
    ctx.fillStyle = colors.paper;
    ctx.fillRect(0, 0, W, H);
    (PAINTERS[style] || paintClassic)(ctx, postcard, photo, colors);
    return true;
  }

  function loadFonts(postcard, patience = 1500) {
    const faces = root.document?.fonts;
    if (!faces?.load) return Promise.resolve();
    const words = `${postcard.title}${postcard.oneLine}${placeOf(postcard)}POST CARD0123456789.`;
    return Promise.race([
      Promise.all([500, 600, 700].map(weight => faces.load(font(weight, 40, SERIF), words)).concat(faces.load(font(400, 40, SCRIPT), 'Sulsul Travel'))).catch(() => {}),
      new Promise(resolve => setTimeout(resolve, patience))
    ]);
  }

  T.PostcardArt = Object.freeze({ STYLES, paint, loaderOf, loadFonts });
})(typeof window !== 'undefined' ? window : globalThis);
