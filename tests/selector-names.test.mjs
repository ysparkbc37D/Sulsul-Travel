// 화면 코드가 찾는 id와 클래스는 마크업 어딘가에 있어야 한다(v3.0.1).
// 창을 새 틀로 옮기면서 이름만 바뀌고 찾는 쪽이 남아, '메모로 옮기기'가 멈추고 저장 중 단추가 잠기지 않는 일이 있었다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const at = file => new URL(`../${file}`, import.meta.url);
const folders = ['js/app', 'js/application', 'js/domain', 'js/infrastructure', 'js/presentation', 'js/services'].filter(folder => { try { return readdirSync(at(folder)).length; } catch { return false; } });
const files = folders.flatMap(folder => readdirSync(at(folder)).filter(name => name.endsWith('.js') && !/korea-map|world-map\.js/.test(name)).map(name => `${folder}/${name}`));
const sources = new Map(files.map(file => [file, readFileSync(at(file), 'utf8')]));
const all = [readFileSync(at('index.html'), 'utf8'), ...sources.values()].join('\n');
const words = text => text.match(/[A-Za-z][\w-]*/g) || [];

const ids = new Set(), classes = new Set();
// 통째로 끼워 넣은 id(id="${…}")는 무엇인지 알 수 없다. 아는 이름으로 치면 아무 id나 통과한다.
for (const [, value] of all.matchAll(/(?<![\w-])id=\\?["']([^"'\\]+)/g)) for (const id of value.split(/\s+/)) ids.add(id.replace(/\$\{.*$/, '*'));
for (const [, value] of all.matchAll(/\.id\s*=\s*['"`]([^'"`]+)/g)) ids.add(value.replace(/\$\{.*$/, '*'));
for (const [, value] of all.matchAll(/(?:_ID|\bID|MODAL)\s*=\s*['"]([\w-]+)['"]/g)) ids.add(value);
for (const pattern of [/\bclass=\\?"((?:[^"$\\]|\$\{(?:[^{}]|\{[^{}]*\})*\}|\$)*)/g, /classList\.(?:add|toggle|replace)\(([^)]*)\)/g, /className\s*=\s*([^;\n]*)/g, /(?:className|class|cls)\s*:\s*['"`]([^'"`]*)/g])
  for (const [, value] of all.matchAll(pattern)) for (const word of words(value)) classes.add(word);
const hasId = id => ids.has(id) || [...ids].some(known => known.length > 1 && known.endsWith('*') && id.startsWith(known.slice(0, -1)));

test('화면 코드가 찾는 이름이 마크업에 있다', () => {
  const missing = [];
  let seen = 0;
  for (const [file, text] of sources) {
    const where = index => `${file}:${text.slice(0, index).split('\n').length}`;
    for (const match of text.matchAll(/(?:\$|getElementById)\(\s*['"]([\w-]+)['"]\s*\)/g)) { seen++; if (!hasId(match[1])) missing.push(`${where(match.index)} #${match[1]}`); }
    for (const match of text.matchAll(/(?:querySelector(?:All)?|closest|matches)\(\s*(['"`])((?:(?!\1).)*)\1/g)) {
      // 끼워 넣은 값이 이름에 붙어 있으면(.share-ring-${name}) 무엇을 찾는지 알 수 없으므로 건너뛴다.
      const selector = match[2].replace(/[.#][\w-]*\$\{[^}]*\}[\w-]*/g, '').replace(/\[[^\]]*\]?/g, '');
      for (const [, kind, name] of selector.matchAll(/([.#])([A-Za-z][\w-]*)/g)) {
        if (name.startsWith('leaflet')) continue;
        seen++;
        if (kind === '.' ? !classes.has(name) : !hasId(name)) missing.push(`${where(match.index)} ${kind}${name}`);
      }
    }
  }
  assert.ok(seen > 900, `찾는 이름 ${seen}개`);
  assert.deepEqual(missing, []);
});
