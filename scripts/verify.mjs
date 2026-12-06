import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

function run(cmd, extraEnv = {}) {
  console.log(`\n==> ${cmd}`);
  execSync(cmd, { stdio: 'inherit', env: { ...process.env, ...extraEnv } });
}

function checkReadmeZeroEmojis() {
  const readme = fs.readFileSync('README.md', 'utf8');
  const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/u;
  if (emojiRegex.test(readme)) {
    throw new Error('README.md contains emoji characters');
  }
  console.log('==> README.md zero-emoji check: PASS');
}

function checkForbiddenStrings() {
  const forbidden = /UNYKORN 7777|BitGo|2549008J7LUHSQ73SI26|\bUBEC\b|TROPTIONS/i;
  const hits = [];
  for (const root of ['public', 'src']) {
    if (!fs.existsSync(root)) continue;
    const stack = [root];
    while (stack.length > 0) {
      const dir = stack.pop();
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          stack.push(full);
        } else if (entry.isFile()) {
          const text = fs.readFileSync(full, 'utf8');
          if (forbidden.test(text)) hits.push(full);
        }
      }
    }
  }
  if (hits.length > 0) {
    throw new Error(`Forbidden strings found in: ${hits.join(', ')}`);
  }
  console.log('==> Forbidden strings check: PASS');
}

run('forge --version');
run('forge test');
run('forge test', { FOUNDRY_PROFILE: 'v1' });
run('npm test');
checkForbiddenStrings();
checkReadmeZeroEmojis();
console.log('\nALL STABLECOINS-UNYKORN CHECKS PASSED');
