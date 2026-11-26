// mini.js — Signals × 仮想DOM でつくる、100行のUIフレームワーク

// ===== Part 1. Signals:「いつ」更新するか ====================================
let activeEffect = null; // 実行中の effect。signal はこれを見て「誰に読まれたか」を知る

export function signal(value) {
  const subscribers = new Set(); // この signal を読んだ effect たち
  const read = () => {
    if (activeEffect) {
      subscribers.add(activeEffect); // 読んだ effect を購読者として登録
      activeEffect.deps.add(subscribers); // effect 側からも辿れるようにする(cleanup 用)
    }
    return value;
  };
  const write = (next) => {
    if (typeof next === 'function') next = next(value); // setCount((c) => c + 1) にも対応
    if (Object.is(value, next)) return; // 値が変わらなければ何もしない
    value = next;
    [...subscribers].forEach((run) => run()); // コピーしてから実行(ループ中に Set が変わるため)
  };
  return [read, write];
}

export function effect(fn) {
  const run = () => {
    cleanup(run); // 依存は毎回つくり直す(条件分岐で読む signal が変わるため)
    const prev = activeEffect;
    activeEffect = run;
    try { fn(); } // この中で読まれた signal が run を購読する
    finally { activeEffect = prev; } // ネストした effect のために元に戻す
  };
  run.deps = new Set();
  run();
  return () => cleanup(run); // 購読をやめる関数を返す
}

function cleanup(run) {
  run.deps.forEach((subscribers) => subscribers.delete(run));
  run.deps.clear();
}

export function computed(fn) {
  const [read, write] = signal();
  effect(() => write(fn())); // 依存が変わるたびに計算し直して書き込む
  return read;
}

// ===== Part 2. 仮想DOM:「どう」更新するか ===================================
const text = (value) => ({ type: '#text', props: { nodeValue: String(value) }, children: [] });

// h('button', { onClick }, 'count: ', 0) → { type: 'button', props: {...}, children: [...] }
export function h(type, props, ...children) {
  children = children.flat(Infinity)
    .filter((c) => c != null && typeof c !== 'boolean') // null / false は描画しない
    .map((c) => (typeof c === 'object' ? c : text(c)));
  if (typeof type === 'function') return type({ ...props, children }); // 関数コンポーネントは即展開
  return { type, props: props ?? {}, children };
}

// 仮想ノード → 本物のDOM
export function createDom(vnode) {
  const el = vnode.type === '#text' ? document.createTextNode('') : document.createElement(vnode.type);
  patchProps(el, {}, vnode.props);
  vnode.children.forEach((child) => el.appendChild(createDom(child)));
  vnode.el = el; // 次の patch のために本物のDOMを覚えておく
  return el;
}

// props の差分だけをDOMに反映する
function patchProps(el, oldProps, newProps) {
  for (const key in { ...oldProps, ...newProps }) {
    const [oldValue, newValue] = [oldProps[key], newProps[key]];
    if (oldValue === newValue || key === 'key') continue;
    if (key.startsWith('on')) el[key.toLowerCase()] = newValue ?? null; // onClick → el.onclick
    else if (key in el) el[key] = newValue ?? ''; // value / checked / nodeValue はプロパティで
    else if (newValue == null || newValue === false) el.removeAttribute(key);
    else el.setAttribute(key, newValue);
  }
}

// 古い仮想DOMと新しい仮想DOMを比べて、本物のDOMを最小限だけ書き換える
export function patch(parent, oldVNode, newVNode) {
  if (!oldVNode) return parent.appendChild(createDom(newVNode)); // ① 追加
  if (!newVNode) return oldVNode.el.remove(); // ② 削除
  if (oldVNode.type !== newVNode.type) return oldVNode.el.replaceWith(createDom(newVNode)); // ③ 置換
  const el = (newVNode.el = oldVNode.el); // ④ 同じ種類ならDOMを使い回し、中身だけ更新
  patchProps(el, oldVNode.props, newVNode.props);
  const length = Math.max(oldVNode.children.length, newVNode.children.length);
  for (let i = 0; i < length; i++) patch(el, oldVNode.children[i], newVNode.children[i]);
}

// ===== Part 3. 合体: signal が変わる → 再レンダー → patch =====================
export function mount(component, container) {
  let oldVNode = null;
  effect(() => {
    const newVNode = component(); // ここで読まれた signal を自動で購読する
    patch(container, oldVNode, newVNode);
    oldVNode = newVNode;
  });
}
