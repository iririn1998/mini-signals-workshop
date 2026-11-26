# 発展課題

勉強会のあとに持ち帰って挑戦する課題です。どれも「100行に入らなかったもの」で、
本物のフレームワークが実際に解いている問題です。難易度は ★ の数で表しています。

各課題には `test/` に **【既知の制限】** というテストがあるものがあります。
実装できたら、そのテストの期待値を「あるべき姿」に書き換えて通してみてください。

---

## 1. `batch()` で更新をまとめる ★

**問題:** 2つの signal を続けて変えると、effect(=描画)が2回走る。

```js
batch(() => {
  setFirstName('Hanako');
  setLastName('Suzuki');
}); // ← effect はここで1回だけ走ってほしい
```

<details>
<summary>ヒント</summary>

「いま batch の中かどうか」を数えるカウンタと、保留中の effect を入れておく Set を用意します。
`write` では、batch の中なら実行せずに保留するだけにします。

```js
let batchDepth = 0;
const pending = new Set();

export function batch(fn) {
  batchDepth++;
  try { fn(); }
  finally {
    if (--batchDepth === 0) {
      const effects = [...pending];
      pending.clear();
      effects.forEach((run) => run());
    }
  }
}

// signal の write の最後を差し替える
[...subscribers].forEach((run) => (batchDepth > 0 ? pending.add(run) : run()));
```

カウンタにしているのは、`batch` の中で `batch` を呼んでも(ネストしても)動くようにするためです。

</details>

**さらに:** React 18 の「自動バッチ」のように、`batch` を書かなくても同じ処理の中の更新が
まとまるようにするには? (ヒント: `queueMicrotask`)

---

## 2. `htm` で JSX っぽく書く ★

ビルドなしで JSX に近い書き方ができる [htm](https://github.com/developit/htm) は、
`h(type, props, ...children)` の形の関数なら何でも使えます。mini.js の `h` もそのまま使えます。

```js
import htm from 'https://esm.sh/htm@3';
import { signal, h, mount } from '../src/mini.js';

const html = htm.bind(h);
const [count, setCount] = signal(0);

mount(() => html`
  <button onClick=${() => setCount((c) => c + 1)}>count: ${count()}</button>
`, document.getElementById('app'));
```

**考えてみよう:** JSX をビルドツールで使う場合(esbuild の `--jsx-factory=h` など)も同じ `h` が使えるのはなぜ?

---

## 3. effect の後片付け `onCleanup` ★

**問題:** effect の中で `setInterval` や `addEventListener` をすると、再実行のたびに増えていく。

```js
effect(() => {
  const id = setInterval(() => console.log(count()), 1000);
  onCleanup(() => clearInterval(id)); // 次に再実行される前 / dispose 時に呼ばれてほしい
});
```

<details>
<summary>ヒント</summary>

`run.cleanups = []` を持たせ、`onCleanup(fn)` は `activeEffect.cleanups.push(fn)` するだけ。
`cleanup(run)` の中で、それらを全部呼んでから空にします。

</details>

---

## 4. key を使った差分 ★★

**問題:** `examples/05-why-keys.html` のように、先頭を削除すると入力中の値がずれる。
`patch` が子要素を **添字** で比べているのが原因。

<details>
<summary>ヒント</summary>

1. 古い子要素を `Map<key, vnode>` にする
2. 新しい子要素を順に見て、同じ key の古い vnode があれば `patch` し、なければ `createDom`
3. 本物のDOMを正しい位置に並べ直す(`parent.insertBefore(el, 期待する位置にある今のノード)`)
4. 使われなかった古い vnode の DOM を削除する

DOM の移動回数を最小にしたい場合は「最長増加部分列(LIS)」を使います(Vue 3 の手法)。
まずは「全部 `insertBefore` し直す」素朴な版で十分です。

</details>

---

## 5. コンポーネントごとの状態と再レンダー ★★

**問題:** コンポーネントの中で `signal()` を作ると、再レンダーのたびに作り直されて 0 に戻る
(`test/vdom.test.js` の【既知の制限】)。また、どこか1つが変わるとアプリ全体が再実行される。

**目標:** Vue の `setup()` / Solid のように、「準備は1回だけ・描画は何度でも」の形にする。

```js
function Counter() {
  const [count, setCount] = signal(0);          // ← 1回だけ実行される
  return () => h('button', { onClick: () => setCount((c) => c + 1) }, count()); // ← 描画関数
}
```

<details>
<summary>ヒント</summary>

- `h` で関数コンポーネントをその場で展開するのをやめ、`{ type: Counter, props }` のまま返す
- `createDom` で関数コンポーネントに出会ったら、`type(props)` を **1回だけ** 呼んで描画関数を受け取り、
  コンポーネント専用の `effect` の中で描画関数を呼んで、自分の部分木だけを `patch` する
- `patch` で同じコンポーネント同士なら、インスタンス(描画関数と前回の vnode)を引き継ぐ
- 消えるときは、そのコンポーネントの effect を dispose する

ここまで作ると、構造はかなり Vue に近づきます。

</details>

---

## 6. グリッチのない computed ★★★

**問題:** ダイヤモンド依存で、途中の不整合な値が見える(`examples/01-signals.html` の ⑤)。

```
      a
     / \
    b   c      setA(2) で b + c は 5 → 10 になってほしいが、
     \ /       実際は 5 → 7 → 10 と途中の値が見える
   effect
```

<details>
<summary>ヒント</summary>

通知を **2段階** に分けます(いわゆる push-pull)。

1. **push:** `write` されたら、下流の computed / effect すべてに「汚れた(dirty)」印を付けるだけ。
   effect は実行せず、リストに集める
2. **pull:** 集めた effect を実行する。computed は **読まれたときに** 汚れていれば再計算する

computed は「今すぐ計算する effect」ではなく「読まれたら必要に応じて計算するキャッシュ」になります。
Preact Signals の実装(バージョン番号で「本当に変わったか」を判定する)が参考になります。

</details>

---

## 7. SVG 対応 ★

**問題:** `h('svg', ...)` を `document.createElement('svg')` で作ると表示されない。

<details>
<summary>ヒント</summary>

`document.createElementNS('http://www.w3.org/2000/svg', type)` を使う必要があります。
`svg` の子孫かどうかを `createDom` / `patch` に引数で伝えるのが定番です。

</details>

---

## 参考資料

- [TC39 Signals 提案(proposal-signals)](https://github.com/tc39/proposal-signals) — Signals を JavaScript 標準にする提案
- [Build your own React](https://pomb.us/build-your-own-react/) — 仮想DOM側をより深く(Fiber まで)作るチュートリアル
- [SolidJS](https://www.solidjs.com/) — Signals × 仮想DOMなしの代表格
- [Vue.js — Reactivity in Depth](https://vuejs.org/guide/extras/reactivity-in-depth.html) — 今日の `activeEffect` とほぼ同じ説明が載っている
- [Preact Signals](https://preactjs.com/guide/v10/signals/) — 仮想DOMと Signals の組み合わせ方の実例
