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

function checkSecretHygiene() {
  const tracked = execSync('git ls-files', { encoding: 'utf8' })
    .split(/\r?\n/)
    .filter(Boolean);
  const envFileRe = /(?:^|\/)(?:\.env(?:\.[^/]+)?|\.dev\.vars(?:\.[^/]+)?)$/i;
  const safeEnv = new Set(['.env.example', '.env.template', '.env.sample', '.env.schema', '.dev.vars.example']);
  const secretPatterns = [
    new RegExp('\\bsEd[1-9A-HJ-NP-Za-km-z]{25,35}\\b'),
    new RegExp('\\bS[A-Z2-7]{55}\\b'),
    new RegExp('\\b(?:sk|rk)_live_[A-Za-z0-9]{16,}\\b'),
    new RegExp('\\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}\\b'),
    new RegExp('\\bgithub_pat_[A-Za-z0-9_]{20,}\\b'),
    new RegExp('\\bxai-[A-Za-z0-9_-]{20,}\\b'),
    new RegExp('\\bsk-ant-[A-Za-z0-9_-]{20,}\\b'),
    new RegExp('\\bAKIA[0-9A-Z]{16}\\b'),
    new RegExp('-----BEGIN (?:RSA |EC |DSA |OPENSSH |PGP |ENCRYPTED )?PRIVATE KEY-----'),
  ];
  const hits = [];
  for (const rel of tracked) {
    if (rel === 'scripts/verify.mjs') continue;
    const base = path.posix.basename(rel).toLowerCase();
    if (envFileRe.test(rel) && !safeEnv.has(base)) {
      hits.push(`${rel} (forbidden env file)`);
      continue;
    }
    if (!fs.existsSync(rel) || fs.statSync(rel).isDirectory()) continue;
    const buf = fs.readFileSync(rel);
    if (buf.subarray(0, 4096).includes(0)) continue;
    const text = buf.toString('utf8');
    if (secretPatterns.some((re) => re.test(text))) {
      hits.push(`${rel} (secret pattern)`);
    }
  }
  if (hits.length > 0) {
    throw new Error(`Secret hygiene gate failed on: ${hits.join(', ')}`);
  }
  console.log('==> Secret hygiene gate: PASS');
}

run('forge --version');
run('forge test');
run('forge test', { FOUNDRY_PROFILE: 'v1' });
run('npm test');
checkSecretHygiene();
checkForbiddenStrings();
checkReadmeZeroEmojis();
console.log('\nALL STABLECOINS-UNYKORN CHECKS PASSED');
