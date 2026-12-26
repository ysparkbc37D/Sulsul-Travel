// 코드가 쓰는 이름은 그 자리에서 보이는 곳에 있어야 한다(v3.0.1).
// 다른 함수 안에서 꺼내 둔 iconHtml을 불러, 여행 날짜 밖의 순간이 있는 여행만 기록 탭이 열리지 않은 일이 있었다. 그 줄은 실행되기 전까지 드러나지 않는다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const at = file => new URL(`../${file}`, import.meta.url);
const walk = folder => readdirSync(at(folder), { withFileTypes: true }).flatMap(item => item.isDirectory() ? walk(`${folder}/${item.name}`) : /\.m?js$/.test(item.name) ? [`${folder}/${item.name}`] : []);
const WORD = /[A-Za-z_$][\w$]*/g;
const KEYWORDS = new Set('if for while switch catch return typeof function await async new delete void in of do else try finally throw case yield super import export from as class extends static get set let const var instanceof break continue default this null true false undefined arguments debugger'.split(' '));
const BROWSER = 'window document navigator location history localStorage sessionStorage indexedDB alert confirm prompt requestAnimationFrame cancelAnimationFrame matchMedia getComputedStyle scrollTo scrollBy Image FileReader Notification caches self clients XMLHttpRequest MutationObserver ResizeObserver IntersectionObserver Node NodeFilter HTMLElement Element KeyboardEvent DOMParser CSS Path2D speechSynthesis SpeechSynthesisUtterance createImageBitmap FontFace IDBKeyRange visualViewport innerWidth innerHeight scrollX scrollY devicePixelRatio isSecureContext L module require'.split(' ');

/** 글·주석·정규식을 지운 코드. 글 안에 끼워 넣은 값(${…})은 코드로 남긴다. */
function strip(source) {
  let out = '', i = 0;
  const stack = [];
  const template = from => {
    let j = from;
    for (; source[j] !== '`'; j++) { if (source[j] === '\\') j++; else if (source[j] === '$' && source[j + 1] === '{') { stack.push('`'); out += '0+('; return j + 2; } }
    out += '0';
    return j + 1;
  };
  while (i < source.length) {
    const c = source[i], pair = c + source[i + 1];
    if (pair === '//') { while (i < source.length && source[i] !== '\n') i++; continue; }
    if (pair === '/*') { const end = source.indexOf('*/', i + 2) + 2; out += source.slice(i, end).replace(/[^\n]+/g, ' '); i = end; continue; }
    if (c === '"' || c === "'") { let j = i + 1; while (source[j] !== c) j += source[j] === '\\' ? 2 : 1; out += '0'; i = j + 1; continue; }
    if (c === '`') { i = template(i + 1); continue; }
    if (c === '/' && (/(?:^|[(,=:[!&|?{};+\-*%~^<>])\s*$/.test(out.slice(-40)) || /\b(?:return|typeof|case|in|of|delete|void|throw)\s*$/.test(out.slice(-40)))) {
      let j = i + 1, group = false;
      while (group || source[j] !== '/') { if (source[j] === '\\') j++; else if (source[j] === '[') group = true; else if (source[j] === ']') group = false; j++; }
      for (j++; /[a-z]/.test(source[j]); j++);
      out += '0'; i = j; continue;
    }
    if (c === '{') stack.push('{');
    if (c === '}' && stack.pop() === '`') { out += ')+'; i = template(i + 1); continue; }
    out += c; i++;
  }
  return out;
}

/** 이름마다 보이는 범위 [시작, 끝]을 모은다. */
function scopesOf(code) {
  const outer = new Int32Array(code.length + 1).fill(-1), ends = new Map(), stack = [], scopes = new Map();
  for (let i = 0; i < code.length; i++) { outer[i] = stack.length ? stack[stack.length - 1] : -1; if (code[i] === '{') stack.push(i); else if (code[i] === '}') ends.set(stack.pop(), i); }
  const block = i => outer[i] < 0 ? [0, code.length] : [outer[i], ends.get(outer[i]) ?? code.length];
  const pairEnd = i => { let depth = 0; for (; i < code.length; i++) { if ('([{'.includes(code[i])) depth++; else if (')]}'.includes(code[i]) && !--depth) return i; } return code.length; };
  const skip = i => { while (/\s/.test(code[i])) i++; return i; };
  const add = (name, [from, to]) => { if (!KEYWORDS.has(name)) scopes.set(name, [...(scopes.get(name) || []), [from, to]]); };
  const pattern = (from, to, range) => { for (const match of code.slice(from, to).matchAll(/([A-Za-z_$][\w$]*)\s*(:?)/g)) if (!match[2]) add(match[1], range); };
  for (const match of code.matchAll(/(?<![.\w$])(?:function|class)\s*\*?\s*([A-Za-z_$][\w$]*)/g)) add(match[1], block(match.index));
  for (const match of code.matchAll(/(?<![.\w$])(?:const|let|var)\s+/g)) {
    const range = block(match.index);
    for (let i = match.index + match[0].length; ; i++) {
      i = skip(i);
      const name = /^[A-Za-z_$][\w$]*/.exec(code.slice(i, i + 80));
      if ('{['.includes(code[i])) { const end = pairEnd(i); pattern(i, end, range); i = end + 1; } else if (name) { add(name[0], range); i += name[0].length; } else break;
      for (let depth = 0; i < code.length; i++) { if ('([{'.includes(code[i])) depth++; else if (')]}'.includes(code[i])) { if (!depth--) break; } else if (!depth && (code[i] === ',' || code[i] === ';')) break; }
      if (code[i] !== ',') break;
    }
  }
  for (let i = 0; i < code.length; i++) {
    if (code[i] !== '(') continue;
    const end = pairEnd(i), next = skip(end + 1), arrow = code.startsWith('=>', next);
    if (!arrow && (code[next] !== '{' || /(?:^|[^\w$])(?:if|for|while|switch|with)\s*(?:await\s*)?$/.test(code.slice(Math.max(0, i - 20), i)))) continue;
    const body = arrow ? skip(next + 2) : next;
    pattern(i, end, [i, code[body] === '{' ? pairEnd(body) : block(i)[1]]);
  }
  for (const match of code.matchAll(/([A-Za-z_$][\w$]*)\s*=>/g)) { const body = skip(match.index + match[0].length); add(match[1], [match.index, code[body] === '{' ? pairEnd(body) : block(match.index)[1]]); }
  for (const match of code.matchAll(/(?<![.\w$])import\s*\{([^}]*)\}/g)) for (const [name] of match[1].matchAll(WORD)) add(name, [0, code.length]);
  return { scopes, depth: i => outer[i] };
}

function missingNames(sources, shell = '') {
  const codes = new Map([...sources].map(([file, text]) => [file, strip(text)])), known = new Set([...Object.getOwnPropertyNames(globalThis), ...BROWSER]);
  const scoped = new Map([...codes].map(([file, code]) => [file, scopesOf(code)]));
  // 묶음 밖에 적은 이름과 root에 붙인 이름은 모든 스크립트가 함께 쓴다.
  for (const [file, code] of codes) {
    for (const [name, ranges] of scoped.get(file).scopes) if (ranges.some(([from, to]) => from === 0 && to === code.length)) known.add(name);
    for (const match of code.matchAll(/(?<![.\w$])(?:root|window|globalThis)\s*\.\s*([A-Za-z_$][\w$]*)\s*=(?!=)/g)) known.add(match[1]);
    for (const match of code.matchAll(/Object\.assign\(\s*(?:root|window)\s*,\s*\{([^{}]*)\}/g)) for (const [name] of match[1].matchAll(WORD)) known.add(name);
  }
  for (const match of shell.matchAll(/\b(?:function|const|let|var)\s+([A-Za-z_$][\w$]*)|window\.([A-Za-z_$][\w$]*)\s*=(?!=)/g)) known.add(match[1] || match[2]);
  const missing = [];
  for (const [file, code] of codes) {
    const { scopes } = scoped.get(file);
    for (const match of code.matchAll(/(?<![.#\w$])([A-Za-z_$][\w$]*)(?!\s*:)(?![\w$])/g)) {
      const name = match[1], q = match.index;
      if (KEYWORDS.has(name) || known.has(name) || (scopes.get(name) || []).some(([from, to]) => from <= q && q <= to)) continue;
      if (/^\s*\(/.test(code.slice(q + name.length))) { let depth = 0, k = code.indexOf('(', q); for (; k < code.length; k++) { if (code[k] === '(') depth++; else if (code[k] === ')' && !--depth) break; } if (/^\s*\{/.test(code.slice(k + 1, k + 6))) continue; } // 메서드 줄임 표기
      missing.push(`${file}:${code.slice(0, q).split('\n').length} ${name}`);
    }
  }
  return [...new Set(missing)];
}

test('코드가 쓰는 이름은 그 자리에서 보인다', () => {
  const files = [...walk('js'), 'kb-travel.js', 'sw.js'];
  assert.deepEqual(missingNames(new Map(files.map(file => [file, readFileSync(at(file), 'utf8')])), readFileSync(at('index.html'), 'utf8')), []);
});

test('다른 함수 안에서만 꺼낸 이름을 쓰면 찾아낸다', () => {
  const names = text => missingNames(new Map([['a.js', text]]));
  assert.deepEqual(names("function open() { const { iconHtml } = T; return iconHtml('a'); }\nfunction draw() {\n  return `<b>${iconHtml('down')}</b>`;\n}\nconst T = {};"), ['a.js:3 iconHtml']);
  assert.deepEqual(names("(root => { const a = 1, b = ({ c, d: [e] }, ...rest) => c + e + rest.length + a; for (const [k, v] of Object.entries({ k: 1 })) b(k, v); /* zz */ const r = /x\\/y'/g; return { b, r, go(x) { return `${x}${`${a}`}`; } }; })(this);"), []);
  assert.deepEqual(names('const list = [1].map(change);'), ['a.js:1 change']);
});
