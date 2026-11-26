// 「本当に100行?」を確かめるスクリプト
// 使い方: npm run lines  (引数でファイルを指定: node scripts/lines.js workshop/mini.js)
import { readFileSync } from 'node:fs';

const file = process.argv[2] ?? 'src/mini.js';
const lines = readFileSync(file, 'utf8').trimEnd().split('\n');
const code = lines.filter((line) => !/^\s*(\/\/.*)?$/.test(line));

console.log(`${file}`);
console.log(`  全体       : ${lines.length} 行`);
console.log(`  コードのみ : ${code.length} 行(空行・コメント行を除く)`);
