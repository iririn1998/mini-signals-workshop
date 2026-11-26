---
marp: true
theme: default
paginate: true
title: 100行でフレームワークを自作
description: Signals × 仮想DOM で React / Vue の中身をのぞく
style: |
  section {
    font-family: 'Hiragino Sans', 'Noto Sans JP', 'Yu Gothic', sans-serif;
    font-size: 28px;
    padding: 56px 72px;
    color: #1d2330;
  }
  h1 { font-size: 1.6em; color: #1d2330; }
  h2 { font-size: 1.25em; color: #3b5bdb; border-bottom: 3px solid #e7ecff; padding-bottom: 8px; }
  strong { color: #3b5bdb; }
  code { font-size: 0.9em; }
  pre { font-size: 0.72em; line-height: 1.5; border-radius: 8px; }
  table { font-size: 0.78em; }
  th { background: #e7ecff; }
  blockquote { border-left: 6px solid #3b5bdb; color: #475467; font-size: 0.9em; }
  section.lead { justify-content: center; text-align: center; }
  section.lead h1 { font-size: 2em; }
  section.part { justify-content: center; background: #3b5bdb; color: #fff; }
  section.part h1 { color: #fff; font-size: 2em; }
  section.part p { color: #dbe4ff; }
  .small { font-size: 0.75em; color: #667085; }
  .cols { display: grid; grid-template-columns: 1fr 1fr; gap: 32px; }
---

<!-- _class: lead -->
<!-- _paginate: false -->

# 100行でフレームワークを自作

Signals × 仮想DOM で React / Vue の中身をのぞく

<span class="small">フロントエンド勉強会 / 40分</span>

---

## 今日のゴール

- React や Vue が「**いつ**」「**どう**」画面を更新しているかを、自分の言葉で説明できる
- そのために、**100行** の UI フレームワークをゼロから作る
- 作り終わったら、本物との差から「なぜ React / Vue はこうなっているのか」を考える

> 対象: React か Vue でコンポーネントを書いたことがある人

---

## 完成形 — これが100行で動く

<div class="cols">
<div>

```js
import { signal, computed, h, mount } from './mini.js';

const [count, setCount] = signal(0);
const doubled = computed(() => count() * 2);

function App() {
  return h('div', null,
    h('h1', null, count()),
    h('p', null, `× 2 = ${doubled()}`),
    h('button', {
      onClick: () => setCount((c) => c + 1),
    }, '+1'));
}

mount(App, document.getElementById('app'));
```

</div>
<div>

```
$ npm run lines

src/mini.js
  全体       : 100 行
  コードのみ : 81 行
```

使う API はこれだけ

- `signal` / `effect` / `computed`
- `h` / `createDom` / `patch`
- `mount`

</div>
</div>

---

## UIフレームワークの仕事は、実は2つだけ

| 仕事 | 問い | 今日の答え | 行数 |
| --- | --- | --- | --- |
| リアクティビティ | **いつ** 画面を更新する? | **Signals** | 約40行 |
| レンダリング | **どう** 画面を更新する? | **仮想DOM** | 約45行 |
| 2つをつなぐ | — | `mount` | 約10行 |

---

## 今日の流れ

| 時間 | 内容 |
| --- | --- |
| 0:00 – 0:03 | イントロ |
| 0:03 – 0:15 | **Part 1** Signals — 自動依存追跡 |
| 0:15 – 0:28 | **Part 2** 仮想DOM — 差分更新 |
| 0:28 – 0:34 | **Part 3** 合体 — カウンターを動かす |
| 0:34 – 0:40 | まとめ — React / Vue / Solid と比べる、Q&A |

---

<!-- _class: part -->

# Part 1. Signals

「いつ」更新するか

---

## signal — `useState` に似ているけど…

```js
const [count, setCount] = signal(0);

count();               // 0      ← 値ではなく「関数」
setCount(1);
setCount((c) => c + 1);

effect(() => {
  console.log(count()); // count が変わるたびに自動で再実行される
});
```

- `count` が **関数** なのがポイント
- 読まれた瞬間に「**誰が読んだか**」を記録できる
- だから依存配列(`useEffect(fn, [count])`)を書かなくていい

---

## 自動依存追跡のしくみ

| | きっかけ | 中で起きること |
| --- | --- | --- |
| ① | `effect(fn)` | `activeEffect = run` — 「いま実行中の人」をグローバル変数に置く |
| ② | `fn()` の中で `count()` | `subscribers.add(activeEffect)` — **読んだ人を覚える** |
| ③ | `setCount(2)` | `subscribers` を順に実行 — **覚えた人だけに知らせる** |

```js
let activeEffect = null;

const read = () => {
  if (activeEffect) subscribers.add(activeEffect); // 読んだ人を覚える
  return value;
};
```

---

## 依存は毎回つくり直す(cleanup)

```js
effect(() => console.log(show() ? name() : '(hidden)'));
setShow(false);
setName('Bob'); // ← name はもう表示していないのに再実行されてしまう
```

**解決:** 実行のたびに、前回登録した依存をすべて外してから読み直す

> ⚠️ 落とし穴: 通知のループで `[...subscribers]` とコピーしないと **無限ループ**
> 「自分を削除 → 読み直しで再追加」を `Set` の `forEach` は永遠に訪問し続ける

---

## computed は signal + effect で作れる

```js
export function computed(fn) {
  const [read, write] = signal();
  effect(() => write(fn())); // 依存が変わったら計算し直して書き込む
  return read;
}
```

```js
const total = computed(() => price() * qty());
```

**Part 1 完了: 約40行**

---

<!-- _class: part -->

# Part 2. 仮想DOM

「どう」更新するか

---

## なぜ差分が必要?

`examples/02-why-vdom.html`

| 毎回ぜんぶ作り直す | 差分だけ反映する |
| --- | --- |
| 1文字打つたびに **フォーカスが外れる** | 普通に入力できる |
| 毎回 DOMノードを12個作り直す | 書き換えはテキストノードだけ |

> 「いつ」が分かっても、「どう」を雑にやると UI は壊れる

---

## 仮想DOMは、ただのオブジェクト

```js
h('div', { id: 'app' }, 'Hello ', h('b', null, 'world'))
```

```js
{
  type: 'div',
  props: { id: 'app' },
  children: [
    { type: '#text', props: { nodeValue: 'Hello ' }, children: [] },
    { type: 'b', props: {}, children: [ /* ... */ ] },
  ],
}
```

JSX の `<div id="app">Hello <b>world</b></div>` は、**まさにこの呼び出し** にコンパイルされる

---

## patch — 差分更新は4パターンだけ

```js
export function patch(parent, oldVNode, newVNode) {
  if (!oldVNode) return parent.appendChild(createDom(newVNode));          // ① 追加
  if (!newVNode) return oldVNode.el.remove();                             // ② 削除
  if (oldVNode.type !== newVNode.type)
    return oldVNode.el.replaceWith(createDom(newVNode));                  // ③ 置換
  const el = (newVNode.el = oldVNode.el);                                 // ④ 更新
  patchProps(el, oldVNode.props, newVNode.props);
  const length = Math.max(oldVNode.children.length, newVNode.children.length);
  for (let i = 0; i < length; i++) patch(el, oldVNode.children[i], newVNode.children[i]);
}
```

- ④ で **DOMを使い回す** から、フォーカスや入力中の状態が保たれる
- 子要素は **添字** で比較している(→ あとで回収)

---

<!-- _class: part -->

# Part 3. 合体

mount = effect + patch

---

## mount — 10行で2つがつながる

```js
export function mount(component, container) {
  let oldVNode = null;
  effect(() => {
    const newVNode = component(); // ここで読まれた signal を自動で購読
    patch(container, oldVNode, newVNode);
    oldVNode = newVNode;
  });
}
```

`setCount(1)` → effect 再実行 → `App()` で新しい仮想DOM → `patch(古い, 新しい)` → 変わった所だけ書き換え

<span class="small">「いつ」= Signals が決める / 「どう」= 仮想DOM が決める</span>

---

## 有名フレームワークと比べると

| | いつ更新する? | どう更新する? | 再実行の単位 |
| --- | --- | --- | --- |
| **今日の mini.js** | Signals | 仮想DOM | アプリ全体 |
| React | `setState` | 仮想DOM | コンポーネント+子孫 |
| Vue 3 | `ref` / `reactive` | 仮想DOM + コンパイラ最適化 | コンポーネント |
| Solid / Svelte 5 | Signals / Runes | なし(DOMを直接更新) | 式・DOMノード |

- 今日作ったものは、構造的には **Vue にいちばん近い**
- Signals で「どこが変わったか」が細かく分かれば、**仮想DOMをなくす** こともできる

---

## クイズ: これ、何回押すと 2 になる?

```js
function Counter() {
  const [count, setCount] = signal(0);
  return h('button', { onClick: () => setCount((c) => c + 1) }, count());
}

mount(() => h('div', null, h(Counter)), app);
```

---

## 答え: 何回押しても 0 のまま

App が再実行されるたびに `signal(0)` が **作り直される** から

| | 解決策 |
| --- | --- |
| React | 状態を関数の外(Fiber)に置き、**呼び出し順** で対応付ける<br>→ だから「フックを条件分岐の中で呼んではいけない」 |
| Vue | `setup()` は **1回だけ** 実行し、描画関数だけを再実行する |
| Solid | コンポーネント関数そのものが **1回しか** 実行されない |

> Rules of Hooks がなぜあるのか、自分で作るとよく分かる

---

## 100行に入らなかったもの

| 足りないもの | 何が起きる? | 本物の解決策 |
| --- | --- | --- |
| key 付きの差分 | 先頭を消すと入力値がずれる | key で同じ項目を対応付ける |
| バッチ | 連続で変えると2回描画 | まとめて microtask で実行 |
| グリッチ対策 | 途中の不整合な値が見える | 汚れフラグ + 遅延評価 |
| コンポーネント単位の更新 | 毎回アプリ全体を再実行 | コンポーネントごとに effect |
| 後片付け | タイマーなどが残る | owner と `onCleanup` |

---

## まとめ

フレームワークの中身は魔法ではなく、2つの工夫

1. **誰が読んだかを覚える** — Signals(いつ更新するか)
2. **差分だけ書き換える** — 仮想DOM(どう更新するか)

あとは「それをどれだけ速く・安全に・細かくやるか」の工夫の積み重ね

---

## 持ち帰り

- コード: `src/mini.js`(100行)/ デモ: `examples/`
- 発展課題: `docs/challenges.md`
  - `batch()` / `onCleanup` / key 付き差分 / コンポーネント単位の状態 / グリッチのない computed
- 参考資料
  - TC39 Signals 提案 — github.com/tc39/proposal-signals
  - Build your own React — pomb.us/build-your-own-react
  - Vue.js: Reactivity in Depth / SolidJS / Preact Signals

<br>

### Q&A
