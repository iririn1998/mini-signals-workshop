# 進行台本 — 100行でフレームワークを自作(40分)

ライブコーディングで `workshop/mini.js` を埋めながら進めるための台本です。
各ステップに **話すこと / 書くコード / 動作確認** をまとめています。完成版は [`src/mini.js`](../src/mini.js)。

---

## タイムテーブル

| 時間 | 長さ | パート | ゴール | 使うもの |
| --- | --- | --- | --- | --- |
| 0:00 – 0:03 | 3分 | イントロ | 今日作るものと「2つの仕事」を共有 | スライド、`examples/04-todo.html` |
| 0:03 – 0:15 | 12分 | **Part 1 Signals** | 自動依存追跡を理解する | `workshop/` + DevTools コンソール |
| 0:15 – 0:28 | 13分 | **Part 2 仮想DOM** | 差分更新の4パターンを理解する | `examples/02-why-vdom.html` → `workshop/` |
| 0:28 – 0:34 | 6分 | **Part 3 合体** | `mount` = `effect` + `patch` | `workshop/app.js` |
| 0:34 – 0:40 | 6分 | まとめ・Q&A | React / Vue / Solid との違い、100行に入らなかったもの | スライド、`examples/05-why-keys.html` |

> **持ち時間の目安:** Part 1・2 はそれぞれ「コードを書く 7〜8 分 + 動かす 3〜4 分」。
> 押したときの削り方は [時間調整](#時間調整) を参照。

---

## 事前準備チェックリスト

- [ ] Node.js 18 以上(`node -v`)
- [ ] `npm run dev` → <http://localhost:3000/> が開ける(ポート変更は `PORT=8080 npm run dev`)
- [ ] エディタとブラウザを左右に並べる。フォントサイズは **20px 以上**
- [ ] DevTools はコンソールと Elements パネルを使う。Elements の「変更箇所がハイライトされる」演出を事前に確認
- [ ] `workshop/mini.js` が雛形の状態か確認(`git status` / `git checkout workshop/` で戻せる)
- [ ] 一度通しでリハーサル(40分に収まるか)
- [ ] 万一のとき用に、完成版を流し込むコマンドを手元に置く

```bash
cp src/mini.js workshop/mini.js
```

---

## イントロ(0:00 – 0:03)

### 話すこと

1. 「React や Vue を毎日使っているけど、中で何が起きているかを説明できますか?」
2. 今日はそれを **100行** で作る。完成形はこれ → `examples/04-todo.html` を見せる
3. `npm run lines` を実行して「本当に100行」を見せる(コードだけなら81行)
4. UIフレームワークの仕事は大きく **2つ** しかない

   | 仕事 | 問い | 今日の答え |
   | --- | --- | --- |
   | リアクティビティ | **いつ** 画面を更新する? | Signals |
   | レンダリング | **どう** 画面を更新する? | 仮想DOM |

5. 今日の API はこれだけ: `signal` `effect` `computed` / `h` `patch` / `mount`

---

## Part 1. Signals(0:03 – 0:15)

### Step 1-1 ただの「箱」を作る(1分)

**話すこと:** 「signal は値を入れておく箱。読む関数と書く関数のペアを返す。`useState` に似ているけど、`count` は値ではなく **関数**。ここが全ての鍵」

```js
export function signal(value) {
  const read = () => value;
  const write = (next) => {
    if (typeof next === 'function') next = next(value); // setCount((c) => c + 1) にも対応
    if (Object.is(value, next)) return; // 値が同じなら何もしない
    value = next;
  };
  return [read, write];
}
```

**動作確認(コンソール):**

```js
const [count, setCount] = signal(0);
count();      // 0
setCount(1);
count();      // 1
```

「でもこれだと、値が変わったことを誰にも伝えられない。**誰が読んだか** を覚えておく必要がある」

---

### Step 1-2 effect と自動依存追跡(4分)★今日いちばん大事

**話すこと:**
- 「読む関数が呼ばれた瞬間に『いま誰が実行中か』が分かれば、その人を購読者として登録できる」
- 「それがグローバル変数 `activeEffect`。effect は自分を `activeEffect` にセットしてから関数を実行する」
- 「`count` が関数なのは、**読まれた瞬間に処理を挟むため**」

```js
let activeEffect = null;

export function signal(value) {
  const subscribers = new Set();
  const read = () => {
    if (activeEffect) subscribers.add(activeEffect); // 読んだ effect を登録
    return value;
  };
  const write = (next) => {
    if (typeof next === 'function') next = next(value);
    if (Object.is(value, next)) return;
    value = next;
    [...subscribers].forEach((run) => run()); // 購読者に通知(コピーする理由は Step 1-3 で)
  };
  return [read, write];
}

export function effect(fn) {
  const run = () => {
    const prev = activeEffect;
    activeEffect = run;
    try { fn(); }
    finally { activeEffect = prev; }
  };
  run();
}
```

**動作確認:**

```js
const [count, setCount] = signal(0);
effect(() => console.log('count =', count()));  // count = 0
setCount(1);                                     // count = 1
setCount(1);                                     // (何も出ない)
```

**説明の流れ(スライド「自動依存追跡のしくみ」):**

| | きっかけ | 中で起きること |
| --- | --- | --- |
| ① | `effect(fn)` | `activeEffect = run` — 「いま実行中の人」をグローバル変数に置く |
| ② | `fn()` の中で `count()` | `subscribers.add(activeEffect)` — 読んだ人を覚える |
| ③ | `setCount(2)` | `subscribers` を順に実行 — 覚えた人だけに知らせる |

> `prev` を保存して戻すのは、effect の中で effect が作られる(ネストする)ケースのため。
> `computed` を effect の中で使うとすぐ起きるので、最初から入れておく。

---

### Step 1-3 依存の掃除(cleanup)(3分)

**話すこと:** 「条件分岐で読む signal が変わるとどうなる?」

```js
const [show, setShow] = signal(true);
const [name, setName] = signal('Alice');
effect(() => console.log(show() ? name() : '(hidden)'));
setShow(false);  // (hidden)
setName('Bob');  // ← もう name は表示していないのに、また (hidden) が出てしまう
```

「effect が **前回読んだ signal に登録されたまま** だから。実行のたびに依存を作り直せばいい」

```js
export function signal(value) {
  const subscribers = new Set();
  const read = () => {
    if (activeEffect) {
      subscribers.add(activeEffect);
      activeEffect.deps.add(subscribers); // ← 追加: effect 側からも辿れるようにする
    }
    return value;
  };
  // write はそのまま
}

export function effect(fn) {
  const run = () => {
    cleanup(run); // ← 追加: 前回の依存をリセット
    const prev = activeEffect;
    activeEffect = run;
    try { fn(); }
    finally { activeEffect = prev; }
  };
  run.deps = new Set(); // ← 追加
  run();
  return () => cleanup(run); // ← 追加: 購読をやめる関数
}

function cleanup(run) {
  run.deps.forEach((subscribers) => subscribers.delete(run));
  run.deps.clear();
}
```

もう一度さっきのコードを実行して、`setName('Bob')` で何も出ないことを確認。

**落とし穴(ここで種明かし):** `write` の `[...subscribers]` をコピーせずに `subscribers.forEach(...)` と書くと **無限ループ** になる。

- 実行 → `cleanup` で自分を Set から削除 → `fn()` の中で読まれて再び Set に追加
- `Set` の `forEach` は **ループ中に追加された要素も訪問する** ので、永遠に終わらない
- ブラウザのタブが固まるので、会場では実演しない(テスト `test/signals.test.js` に記録あり)

---

### Step 1-4 computed(2分)

**話すこと:** 「派生した値は、signal と effect の組み合わせだけで作れる」

```js
export function computed(fn) {
  const [read, write] = signal();
  effect(() => write(fn()));
  return read;
}
```

**動作確認:**

```js
const [price, setPrice] = signal(100);
const [qty, setQty] = signal(2);
const total = computed(() => price() * qty());
effect(() => console.log('合計', total()));  // 合計 200
setQty(3);                                   // 合計 300
```

> ここで **Part 1 終了(約40行)**。`examples/01-signals.html` の ⑤ に「グリッチ」の例があるが、まとめで触れるので今は飛ばす。

---

## Part 2. 仮想DOM(0:15 – 0:28)

### 導入: なぜ差分が必要?(1分)

`examples/02-why-vdom.html` を開いて、左右の入力欄に文字を打つ。

- 左(毎回ぜんぶ作り直す): **1文字打つたびにフォーカスが外れる**。DOMノードも毎回12個作られる
- 右(差分だけ反映): 普通に入力できる。書き換えはテキストノードだけ

「Signals で『いつ』は分かった。でも『どう』更新するかを雑にやると、これが起きる」

---

### Step 2-1 h — 仮想DOMはただのオブジェクト(3分)

**話すこと:** 「仮想DOMは特別な技術ではなく、**DOMの設計図をオブジェクトで表したもの**」

```js
const text = (value) => ({ type: '#text', props: { nodeValue: String(value) }, children: [] });

export function h(type, props, ...children) {
  children = children.flat(Infinity)
    .filter((c) => c != null && typeof c !== 'boolean') // null / false は描画しない
    .map((c) => (typeof c === 'object' ? c : text(c)));
  if (typeof type === 'function') return type({ ...props, children }); // 関数コンポーネント
  return { type, props: props ?? {}, children };
}
```

**動作確認:**

```js
h('div', { id: 'app' }, 'Hello ', h('b', null, 'world'))
// → { type: 'div', props: { id: 'app' }, children: [ {type:'#text',...}, {type:'b',...} ] }
```

**ポイント:**
- JSX `<div id="app">Hello <b>world</b></div>` はコンパイルすると **まさにこの呼び出し** になる(`/** @jsx h */`)
- `false` / `null` を捨てるのは `cond && h(...)` の条件付きレンダリングのため
- テキストも `{ type: '#text', props: { nodeValue } }` にそろえると、次の `patchProps` がそのまま使える(小技)

---

### Step 2-2 createDom と patchProps(4分)

**話すこと:** 「設計図から本物のDOMを作る。属性の反映は、あとで差分更新にも使うので **『古い props と新しい props の差分を反映する関数』** として書いておく」

```js
export function createDom(vnode) {
  const el = vnode.type === '#text' ? document.createTextNode('') : document.createElement(vnode.type);
  patchProps(el, {}, vnode.props); // 「空っぽ → 新しい props」の差分 = 全部セット
  vnode.children.forEach((child) => el.appendChild(createDom(child)));
  vnode.el = el; // 本物のDOMを覚えておく(次の patch で使う)
  return el;
}

function patchProps(el, oldProps, newProps) {
  for (const key in { ...oldProps, ...newProps }) {
    const [oldValue, newValue] = [oldProps[key], newProps[key]];
    if (oldValue === newValue || key === 'key') continue;
    if (key.startsWith('on')) el[key.toLowerCase()] = newValue ?? null; // onClick → el.onclick
    else if (key in el) el[key] = newValue ?? ''; // value / checked / nodeValue
    else if (newValue == null || newValue === false) el.removeAttribute(key);
    else el.setAttribute(key, newValue);
  }
}
```

**patchProps の4分岐を説明:**

| 条件 | やること | 例 |
| --- | --- | --- |
| `on` で始まる | `el.onclick = fn` で代入(付け替えても二重登録されない) | `onClick`, `onInput` |
| DOMプロパティとして存在 | プロパティに代入 | `value`, `checked`, `nodeValue` |
| 値がない / `false` | 属性を削除 | `disabled: false` |
| それ以外 | 属性をセット | `class`, `aria-*`, `data-*` |

> `value` や `checked` を `setAttribute` でやると「ユーザーが入力した後」に効かない。プロパティで書くのが正解。

**動作確認:**

```js
document.body.append(createDom(h('button', { onClick: () => alert('hi') }, 'click me')));
```

---

### Step 2-3 patch — 差分更新の4パターン(5分)★

**話すこと:** 「古い設計図と新しい設計図を見比べて、違うところだけ本物のDOMに反映する。パターンは4つだけ」

```js
export function patch(parent, oldVNode, newVNode) {
  if (!oldVNode) return parent.appendChild(createDom(newVNode));                       // ① 追加
  if (!newVNode) return oldVNode.el.remove();                                          // ② 削除
  if (oldVNode.type !== newVNode.type) return oldVNode.el.replaceWith(createDom(newVNode)); // ③ 置換
  const el = (newVNode.el = oldVNode.el);                                              // ④ 更新
  patchProps(el, oldVNode.props, newVNode.props);
  const length = Math.max(oldVNode.children.length, newVNode.children.length);
  for (let i = 0; i < length; i++) patch(el, oldVNode.children[i], newVNode.children[i]);
}
```

**動作確認(Elements パネルを開いておく):**

```js
const app = document.getElementById('app');
const v1 = h('p', { class: 'a' }, 'Hello');
patch(app, null, v1);
const v2 = h('p', { class: 'b' }, 'World');
patch(app, v1, v2);  // <p> はそのまま。class とテキストだけがハイライトされる
```

**ポイント:**
- ④の `newVNode.el = oldVNode.el` が「DOMの使い回し」。だからフォーカスや入力中の状態が保たれる
- 子要素は **添字(index)で** 比べている。これが後で「key がない問題」になる(まとめで回収)
- React の差分アルゴリズムも基本の考え方は同じ: 「型が違えば作り直す」「同じなら props と子を比べる」

> ここで **Part 2 終了(約35行)**

---

## Part 3. 合体(0:28 – 0:34)

### Step 3-1 mount(2分)

**話すこと:** 「`effect` の中で仮想DOMを作れば、読まれた signal が自動で購読される。変わったら作り直して `patch`。それだけ」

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

`setCount(1)` → effect が再実行 → `App()` で新しい仮想DOM → `patch(古い, 新しい)` → 変わった所だけ書き換え
(「いつ」= Signals が決める / 「どう」= 仮想DOM が決める)

### Step 3-2 カウンターを作る(3分)

`workshop/app.js` に書く:

```js
import { signal, computed, h, mount } from './mini.js';

const [count, setCount] = signal(0);
const doubled = computed(() => count() * 2);

function App() {
  return h('section', { class: 'card' },
    h('h2', null, count()),
    h('p', null, `× 2 = ${doubled()}`),
    h('button', { onClick: () => setCount((c) => c + 1) }, '+1'),
    count() >= 5 && h('p', { class: 'note' }, '5 以上になりました'));
}

mount(App, document.getElementById('app'));
```

**動作確認:** ボタンを押す → 数字が増える → 5 を超えるとメッセージが出る。Elements パネルでテキストだけ光ることを確認。

**締め:** ターミナルで行数を見せる。

```bash
node scripts/lines.js workshop/mini.js
```

時間があれば `examples/04-todo.html` を開いて「同じ100行でここまで作れる」と見せる。

---

## まとめ(0:34 – 0:40)

### 1. 有名フレームワークとの比較(1.5分)

| | いつ更新する? | どう更新する? | 再実行される単位 |
| --- | --- | --- | --- |
| **今日の mini.js** | Signals(自動追跡) | 仮想DOM | アプリ全体(effect が1つ) |
| React | `setState` | 仮想DOM | コンポーネント(+子孫) |
| Vue 3 | `ref` / `reactive`(自動追跡) | 仮想DOM + コンパイラ最適化 | コンポーネント |
| Solid / Svelte 5 | Signals / Runes | 仮想DOMなし(DOMを直接更新) | 式・DOMノード単位 |

- 「今日作ったものは、構造としては **Vue にいちばん近い**(Vue はコンポーネントごとに effect を持つ)」
- 「Signals があれば『どこが変わったか』が細かく分かるので、Solid のように **仮想DOMをなくす** 方向もある」
- Angular や Preact(`@preact/signals`)も Signals を導入。TC39 では Signals の標準化も提案されている

### 2. クイズ: コンポーネントの中で signal を作ると?(1.5分)

```js
function Counter() {
  const [count, setCount] = signal(0);
  return h('button', { onClick: () => setCount((c) => c + 1) }, count());
}
```

**答え:** 何回押しても `0` のまま。App が再実行されるたびに `signal(0)` が作り直されるから。

| フレームワーク | 解決策 |
| --- | --- |
| React | 状態を関数の **外**(Fiber)に保存し、**呼び出し順** で対応付ける → だから「フックは条件分岐の中で呼んではいけない」 |
| Vue | `setup()` はコンポーネントごとに **1回だけ** 実行し、描画関数だけを再実行する |
| Solid | コンポーネント関数そのものが **1回しか** 実行されない |

「Rules of Hooks がなぜあるのか、自分で作るとよく分かる」

### 3. 100行に入らなかったもの(2分)

`examples/05-why-keys.html` で key の問題を実演してから:

| 足りないもの | 何が起きる? | 本物の解決策 |
| --- | --- | --- |
| key 付きの差分 | 先頭を削除すると入力中の値がずれる | key で同じ項目を対応付けて移動する |
| バッチ・スケジューラ | 2つの signal を続けて変えると2回描画 | 更新をまとめて microtask などで実行 |
| グリッチ対策 | ダイヤモンド依存で途中の値が見える(`01-signals` の ⑤) | 汚れフラグ + 遅延評価(push-pull) |
| コンポーネント単位の更新 | 1つ変わるとアプリ全体を再実行 | コンポーネントごとに effect を持つ |
| 後片付け | ネストした effect やタイマーが残る | 所有関係(owner)と `onCleanup` |

### 4. 締め・Q&A(1分〜)

- 「フレームワークの中身は魔法ではなく、**『誰が読んだかを覚える』と『差分だけ書き換える』** の2つの工夫」
- 発展課題は [`docs/challenges.md`](./challenges.md)。持ち帰って挑戦してみてください

---

## 時間調整

### 押しているとき(優先度の低い順に削る)

1. Step 1-1 を飛ばし、Step 1-2 の完成形から書き始める(−1分)
2. `patchProps` はタイピングせず貼り付けて、4分岐の表だけ説明する(−3分)
3. Step 1-3 の「cleanup がない場合」の実演を省き、口頭で説明する(−1.5分)
4. まとめの比較表をスライドを見せるだけにする(−1分)
5. 最終手段: `cp src/mini.js workshop/mini.js` で完成版に切り替えて、Part 3 のアプリ作りに集中する

### 余っているとき

- `examples/04-todo.html` のコードを一緒に読む
- クイズの Counter を実際に `workshop/app.js` に書いて動かす
- 発展課題の `batch()` をその場で実装する(10行程度)

---

## 想定 Q&A

**Q. React は Signals を採用しないの?**
React 本体は Signals を採用しておらず、「状態が変わったらコンポーネントを再実行する」モデルを維持しています。再実行のコストは React Compiler による自動メモ化で下げる方向です。

**Q. Vue の `ref` と何が違う?**
仕組みはほぼ同じです。Vue は `.value` のゲッター/セッター(`reactive` は Proxy)で読み書きを検知し、実行中の effect を依存として記録します。今日の `activeEffect` + `subscribers` がその骨格です。本物はメモリ効率や実行順序の工夫がたくさん入っています。

**Q. Signals があるなら仮想DOMはいらないのでは?**
Solid や Svelte 5 はその方向です。コンパイラがテンプレートを解析し、signal と DOMノードを直接結びつけます。一方で仮想DOMには「UIを普通の JavaScript の値として自由に組み立てられる」「描画先(DOM / ネイティブ / Canvas)を差し替えやすい」といった利点があります。

**Q. computed を effect で作るのは本物と同じ?**
考え方は同じですが、本物は **遅延評価**(読まれるまで計算しない)と **キャッシュ**、依存が変わったら「汚れた」印を付けるだけにする仕組みで、無駄な計算とグリッチを防いでいます。

**Q. `[count, setCount]` ではなく `count.value` の形にもできる?**
できます。`read` / `write` の代わりにゲッター/セッターを持つオブジェクトを返せば Vue や Preact Signals の形になります。関数呼び出しの形(Solid と同じ)にしたのは、「読んだ瞬間に処理を挟んでいる」ことがコードから見えやすいからです。

**Q. イベントハンドラを `el.onclick = fn` で付けるのはアリ?**
1要素に1つだけ付ける前提なら、付け替えが代入だけで済むので簡潔です。Vue は「invoker」という1つのリスナーを登録しておき、中身の関数だけ差し替える工夫をしています。
