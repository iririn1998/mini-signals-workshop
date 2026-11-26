// Part 1: Signals のテスト(DOM 不要)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { signal, effect, computed } from '../src/mini.js';

test('signal: 読み書きできる', () => {
  const [count, setCount] = signal(0);
  assert.equal(count(), 0);
  setCount(1);
  assert.equal(count(), 1);
  setCount((c) => c + 10); // 関数を渡すと前の値から計算できる
  assert.equal(count(), 11);
});

test('effect: 最初に1回実行され、読んだ signal が変わると再実行される', () => {
  const [count, setCount] = signal(0);
  const log = [];
  effect(() => log.push(count()));
  setCount(1);
  setCount(2);
  assert.deepEqual(log, [0, 1, 2]);
});

test('effect: 同じ値を書き込んでも再実行されない', () => {
  const [count, setCount] = signal(0);
  let runs = 0;
  effect(() => (count(), runs++));
  setCount(0);
  assert.equal(runs, 1);
});

test('effect: 読んでいない signal の変更では再実行されない', () => {
  const [a, setA] = signal(1);
  const [, setB] = signal(1);
  let runs = 0;
  effect(() => (a(), runs++));
  setB(2);
  assert.equal(runs, 1);
  setA(2);
  assert.equal(runs, 2);
});

test('effect: 依存は動的に変わる(条件分岐で読まなくなった signal は購読解除)', () => {
  const [show, setShow] = signal(true);
  const [name, setName] = signal('Alice');
  const log = [];
  effect(() => log.push(show() ? name() : '(hidden)'));
  setShow(false); // ここで name は読まれなくなる
  setName('Bob'); // → 再実行されない
  assert.deepEqual(log, ['Alice', '(hidden)']);
  setShow(true);
  assert.deepEqual(log, ['Alice', '(hidden)', 'Bob']);
});

test('effect: 戻り値の関数で購読をやめられる', () => {
  const [count, setCount] = signal(0);
  const log = [];
  const dispose = effect(() => log.push(count()));
  dispose();
  setCount(1);
  assert.deepEqual(log, [0]);
});

test('effect: 実行中の effect の中で signal を読んでも無限ループしない', () => {
  // [...subscribers] でコピーせずに Set を直接回すと、ここで無限ループになる
  const [count, setCount] = signal(0);
  let runs = 0;
  effect(() => (count(), runs++));
  setCount(1);
  assert.equal(runs, 2);
});

test('computed: 派生した値が自動で更新される', () => {
  const [count, setCount] = signal(2);
  const doubled = computed(() => count() * 2);
  const quadrupled = computed(() => doubled() * 2);
  assert.equal(quadrupled(), 8);
  setCount(5);
  assert.equal(doubled(), 10);
  assert.equal(quadrupled(), 20);
});

test('computed: effect から購読できる', () => {
  const [first, setFirst] = signal('Taro');
  const [last] = signal('Yamada');
  const full = computed(() => `${last()} ${first()}`);
  const log = [];
  effect(() => log.push(full()));
  setFirst('Hanako');
  assert.deepEqual(log, ['Yamada Taro', 'Yamada Hanako']);
});

test('【既知の制限】ダイヤモンド依存で一瞬だけ不整合な値が見える(グリッチ)', () => {
  //      a
  //     / \
  //    b   c      b = a * 2, c = a * 3
  //     \ /
  //    effect     b + c を表示
  const [a, setA] = signal(1);
  const b = computed(() => a() * 2);
  const c = computed(() => a() * 3);
  const log = [];
  effect(() => log.push(b() + c()));
  setA(2);
  // 本来は [5, 10] であってほしいが、b だけ更新された瞬間の 4 + 3 = 7 が見えてしまう。
  // 本物のライブラリは「汚れフラグ + 遅延評価(push-pull)」などでこれを防いでいる。
  assert.deepEqual(log, [5, 7, 10]);
});
