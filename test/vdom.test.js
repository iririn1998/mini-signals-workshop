// Part 2 & 3: 仮想DOM と mount のテスト(jsdom 上で実行)
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { signal, computed, h, createDom, patch, mount } from '../src/mini.js';

let container;
beforeEach(() => {
  const { window } = new JSDOM('<!doctype html><div id="app"></div>');
  globalThis.document = window.document;
  container = window.document.getElementById('app');
});

const click = (el) => el.dispatchEvent(new el.ownerDocument.defaultView.Event('click'));

test('h: ただのオブジェクトを返す', () => {
  assert.deepEqual(h('p', { id: 'x' }, 'hello'), {
    type: 'p',
    props: { id: 'x' },
    children: [{ type: '#text', props: { nodeValue: 'hello' }, children: [] }],
  });
});

test('h: 配列は平らにし、null / false / true は描画しない。数値は文字列になる', () => {
  const vnode = h('ul', null, [h('li', null, 'a'), [h('li', null, 'b')]], null, false, true, 0);
  assert.deepEqual(
    vnode.children.map((c) => c.type),
    ['li', 'li', '#text'],
  );
  assert.equal(vnode.children[2].props.nodeValue, '0');
});

test('h: 関数コンポーネントはその場で展開され、children を受け取る', () => {
  const Box = ({ title, children }) => h('section', null, h('h2', null, title), children);
  const vnode = h(Box, { title: 'T' }, 'body');
  assert.equal(vnode.type, 'section');
  assert.equal(vnode.children[1].props.nodeValue, 'body');
});

test('createDom: 仮想DOMから本物のDOMを作る', () => {
  const el = createDom(h('p', { class: 'msg', title: 'hi' }, 'hello ', h('b', null, 'world')));
  assert.equal(el.outerHTML, '<p class="msg" title="hi">hello <b>world</b></p>');
});

test('patch: 同じ種類の要素は作り直さず、テキストと属性だけ更新する', () => {
  const v1 = h('p', { class: 'a' }, 'one');
  patch(container, null, v1);
  const p = container.firstChild;
  const textNode = p.firstChild;

  patch(container, v1, h('p', { class: 'b' }, 'two'));
  assert.equal(container.innerHTML, '<p class="b">two</p>');
  assert.equal(container.firstChild, p, '<p> は同じ DOM ノードのまま');
  assert.equal(p.firstChild, textNode, 'テキストノードも同じまま');
});

test('patch: 子の追加・削除', () => {
  const list = (...items) => h('ul', null, items.map((i) => h('li', null, i)));
  const v1 = list('a', 'b');
  patch(container, null, v1);
  const v2 = list('a', 'b', 'c');
  patch(container, v1, v2);
  assert.equal(container.innerHTML, '<ul><li>a</li><li>b</li><li>c</li></ul>');
  patch(container, v2, list('a'));
  assert.equal(container.innerHTML, '<ul><li>a</li></ul>');
});

test('patch: 種類が違えば置き換える', () => {
  const v1 = h('div', null, h('p', null, 'x'));
  patch(container, null, v1);
  patch(container, v1, h('div', null, h('span', null, 'x')));
  assert.equal(container.innerHTML, '<div><span>x</span></div>');
});

test('patch: 不要になった属性は消える', () => {
  const v1 = h('button', { disabled: true, 'data-id': '1' }, 'ok');
  patch(container, null, v1);
  patch(container, v1, h('button', null, 'ok'));
  const button = container.firstChild;
  assert.equal(button.disabled, false);
  assert.equal(button.hasAttribute('data-id'), false);
});

test('patch: value / checked はプロパティとして反映される', () => {
  const v1 = h('input', { type: 'checkbox', checked: true });
  patch(container, null, v1);
  assert.equal(container.firstChild.checked, true);
  patch(container, v1, h('input', { type: 'checkbox', checked: false }));
  assert.equal(container.firstChild.checked, false);
});

test('patch: イベントハンドラは付け替えられ、二重登録されない', () => {
  const log = [];
  const v1 = h('button', { onClick: () => log.push('first') });
  patch(container, null, v1);
  const v2 = h('button', { onClick: () => log.push('second') });
  patch(container, v1, v2);
  click(container.firstChild);
  assert.deepEqual(log, ['second']);
  patch(container, v2, h('button', null));
  click(container.firstChild);
  assert.deepEqual(log, ['second']);
});

test('mount: signal が変わると必要な部分だけ再描画される', () => {
  const [count, setCount] = signal(0);
  const doubled = computed(() => count() * 2);
  const App = () =>
    h('div', null,
      h('span', null, count()),
      h('button', { onClick: () => setCount((c) => c + 1) }, '+1'),
      h('em', null, doubled()));

  mount(App, container);
  const button = container.querySelector('button');
  assert.equal(container.innerHTML, '<div><span>0</span><button>+1</button><em>0</em></div>');

  click(button);
  click(button);
  assert.equal(container.innerHTML, '<div><span>2</span><button>+1</button><em>4</em></div>');
  assert.equal(container.querySelector('button'), button, 'ボタンは作り直されない');
});

test('mount: 条件付きレンダリング', () => {
  const [show, setShow] = signal(false);
  mount(() => h('div', null, show() && h('p', null, 'hello')), container);
  assert.equal(container.innerHTML, '<div></div>');
  setShow(true);
  assert.equal(container.innerHTML, '<div><p>hello</p></div>');
  setShow(false);
  assert.equal(container.innerHTML, '<div></div>');
});

test('mount: 入力中の <input> は作り直されないのでフォーカスが保たれる', () => {
  const [name, setName] = signal('');
  mount(
    () =>
      h('div', null,
        h('input', { value: name(), onInput: (e) => setName(e.target.value) }),
        h('p', null, `Hello, ${name()}`)),
    container,
  );
  const input = container.querySelector('input');
  input.focus();
  input.value = 'Ada';
  input.dispatchEvent(new input.ownerDocument.defaultView.Event('input'));
  assert.equal(container.querySelector('p').textContent, 'Hello, Ada');
  assert.equal(input.ownerDocument.activeElement, input);
});

test('【既知の制限】key を無視するので、先頭を消すと非制御 input の中身がずれる', () => {
  const [items, setItems] = signal(['りんご', 'みかん']);
  mount(() => h('ul', null, items().map((item) => h('li', { key: item }, item, h('input')))), container);
  container.querySelectorAll('input')[0].value = 'りんごのメモ';
  setItems(['みかん']); // 先頭を削除
  // 本来は「みかん」の行には何も入っていてほしいが、index で比較するため li[0] が使い回される
  assert.equal(container.querySelector('li').textContent, 'みかん');
  assert.equal(container.querySelector('input').value, 'りんごのメモ');
});

test('【既知の制限】コンポーネントの中で作った signal は、再レンダーのたびに作り直される', () => {
  function Counter() {
    const [count, setCount] = signal(0); // ← App が再実行されるたびに新しい signal(0) になる
    return h('button', { onClick: () => setCount((c) => c + 1) }, count());
  }
  mount(() => h('div', null, h(Counter)), container);
  click(container.querySelector('button'));
  click(container.querySelector('button'));
  // 本来は 2 になってほしいが、毎回 0 から作り直されるので 0 のまま。
  // React は「フック呼び出し順」で Fiber に状態を保存し、Vue / Solid はコンポーネント関数を1回しか呼ばない。
  assert.equal(container.querySelector('button').textContent, '0');
});
