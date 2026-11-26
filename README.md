# 100行でフレームワークを自作 — Signals × 仮想DOM

**Signals を使ったリアクティブUI** と **仮想DOM** を、ゼロから100行で実装するフロントエンド勉強会(40分)の教材です。
React や Vue が「いつ」「どう」画面を更新しているのかを、自分の手で作って理解します。

```js
import { signal, computed, h, mount } from './src/mini.js';

const [count, setCount] = signal(0);
const doubled = computed(() => count() * 2);

const App = () =>
  h('div', null,
    h('h1', null, count()),
    h('p', null, `× 2 = ${doubled()}`),
    h('button', { onClick: () => setCount((c) => c + 1) }, '+1'));

mount(App, document.getElementById('app'));
```

```
$ npm run lines
src/mini.js
  全体       : 100 行
  コードのみ : 81 行(空行・コメント行を除く)
```

## 40分の流れ

| 時間 | パート | 内容 |
| --- | --- | --- |
| 0:00 – 0:03 | イントロ | フレームワークの仕事は「いつ」と「どう」の2つだけ |
| 0:03 – 0:15 | **Part 1 Signals** | `signal` / `effect` / `computed` — 自動依存追跡 |
| 0:15 – 0:28 | **Part 2 仮想DOM** | `h` / `createDom` / `patch` — 差分更新の4パターン |
| 0:28 – 0:34 | **Part 3 合体** | `mount` = `effect` + `patch` でカウンターを動かす |
| 0:34 – 0:40 | まとめ | React / Vue / Solid との比較、100行に入らなかったもの、Q&A |

細かい進行(話すこと・書くコード・動作確認・時間調整・想定Q&A)は **[進行台本 docs/guide.md](docs/guide.md)** にまとめています。

## クイックスタート

依存パッケージなしで動きます(Node.js 18 以上)。

```bash
npm run dev
```

<http://localhost:3000/> を開くと目次が表示されます。ES Modules は `file://` では動かないため、ローカルサーバー経由で開いてください。

テストを動かす場合のみ、jsdom をインストールします。

```bash
npm install
```

```bash
npm test
```

## ディレクトリ構成

```
.
├── src/mini.js          完成版フレームワーク(100行)
├── workshop/            ライブコーディング用(当日はここを埋める)
│   ├── mini.js          雛形(ステップごとのコメントだけ)
│   ├── app.js           Part 3 でアプリを書くファイル
│   └── index.html       Playground(実装の進み具合を表示、コンソールから関数を直接呼べる)
├── examples/            完成版を使ったデモ
│   ├── 01-signals.html  Signals を UI なしで試す
│   ├── 02-why-vdom.html 全部作り直す vs 差分だけ反映(フォーカスが消える問題)
│   ├── 03-counter.html  カウンター
│   ├── 04-todo.html     Todo(リスト・フォーム・フィルタ・派生値)
│   └── 05-why-keys.html key がないと何が起きるか(mini.js の限界)
├── docs/
│   ├── guide.md         進行台本(発表者向け)
│   ├── slides.md        スライド(Marp 形式)
│   └── challenges.md    発展課題(持ち帰り用)
├── test/                Signals と仮想DOM のテスト(node:test + jsdom)
└── scripts/             開発サーバーと行数カウント
```

## 発表者向け

1. [docs/guide.md](docs/guide.md) の「事前準備チェックリスト」を確認
2. スライド [docs/slides.md](docs/slides.md) を開く(下記)
3. `npm run dev` → エディタで `workshop/mini.js`、ブラウザで <http://localhost:3000/workshop/> を並べる
4. 終わったら `git checkout workshop/` で雛形に戻せます

### スライドの表示

`docs/slides.md` は [Marp](https://marp.app/) 形式です。

- VS Code の拡張機能「Marp for VS Code」でプレビュー・PDF 出力ができます
- コマンドラインで HTML や PDF に変換することもできます

```bash
npx @marp-team/marp-cli docs/slides.md -o slides.html
```

## 参加者向け

- 当日はスクリーンを見ながら一緒に読み進めるだけで OK です
- 手元で動かしたい人は、このリポジトリを clone して `npm run dev`
- 完成版は `src/mini.js`、デモは `examples/`、持ち帰りの課題は [docs/challenges.md](docs/challenges.md)

## mini.js の API

| 関数 | 役割 |
| --- | --- |
| `signal(initial)` | `[read, write]` を返す。`read()` した effect を自動で購読者として記録する |
| `effect(fn)` | `fn` を実行し、中で読まれた signal が変わるたびに再実行する。購読をやめる関数を返す |
| `computed(fn)` | 派生した値を返す読み取り関数(`signal` + `effect` で実装) |
| `h(type, props, ...children)` | 仮想ノード(ただのオブジェクト)を作る。関数コンポーネントにも対応 |
| `createDom(vnode)` | 仮想ノードから本物の DOM を作る |
| `patch(parent, oldVNode, newVNode)` | 2つの仮想ノードを比べて、本物の DOM を最小限だけ書き換える |
| `mount(component, container)` | `effect` の中で `component()` を呼び、変化があれば `patch` する |

### わざと入れていないもの

学習用に、次の機能は入れていません(詳しくは [docs/challenges.md](docs/challenges.md))。
`test/` にはこれらの「既知の制限」を確かめるテストも入っています。

- key を使った差分(子要素は添字で比較)
- 更新のバッチ処理・スケジューリング
- グリッチ対策(ダイヤモンド依存で途中の値が見える)
- コンポーネント単位の状態と再レンダー
- effect の後片付け(`onCleanup`)、SVG
