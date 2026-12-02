// Lit data.js (qui déclare `const BOOKS` et `const RESOURCES`) et affiche {BOOKS, RESOURCES} en JSON.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const code = readFileSync(process.argv[2], 'utf8');
const { BOOKS, RESOURCES } = vm.runInNewContext(`${code}\n;({ BOOKS, RESOURCES })`);
console.log(JSON.stringify({ BOOKS, RESOURCES }));
