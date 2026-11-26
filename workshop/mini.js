// mini.js — ライブコーディング用の雛形(当日はこのファイルを埋めていきます)
// 完成版: ../src/mini.js   進行台本: ../docs/guide.md

// ===== Part 1. Signals:「いつ」更新するか ====================================
// Step 1-1  signal(value)   → [read, write] を返す。read されたら「誰に読まれたか」を覚える
// Step 1-2  effect(fn)      → fn を実行し、その中で読まれた signal を自動で購読する
// Step 1-3  cleanup(run)    → 再実行の前に古い依存を外す(条件分岐に対応)
// Step 1-4  computed(fn)    → signal + effect の組み合わせだけで作れる



// ===== Part 2. 仮想DOM:「どう」更新するか ===================================
// Step 2-1  h(type, props, ...children) → ただのオブジェクト { type, props, children } を返す
// Step 2-2  createDom(vnode)            → 仮想ノードから本物のDOMを作る
// Step 2-3  patchProps(el, old, new)    → 属性・プロパティ・イベントの差分を反映
// Step 2-4  patch(parent, old, new)     → ①追加 ②削除 ③置換 ④更新 の4パターン



// ===== Part 3. 合体: signal が変わる → 再レンダー → patch =====================
// Step 3-1  mount(component, container) → effect の中で component() を呼んで patch する

