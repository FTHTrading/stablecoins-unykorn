# Rebuilds the "Published source hashes" table on /proof from the files actually being published.
import hashlib, os, re
root='public/contracts'
def rows(paths, note=None):
    out=[]
    for rel in paths:
        b=open(os.path.join(root,rel),'rb').read()
        n=f'<td class="mono mini">{note(rel)}</td>' if note else '<td></td>'
        out.append(f'<tr><td><a href="/contracts/{rel}">{rel}</a></td><td class="num">{len(b):,}</td><td class="hash">{hashlib.sha256(b).hexdigest()}</td>{n}</tr>')
    return out
cur=sorted(f for f in os.listdir(root) if f.endswith('.sol'))
revised={'QuantumShieldedDollar.sol','HolyGrailStablecoin.sol','InstitutionalSettlementDollar.sol'}
arch=sorted('archive/'+f for f in os.listdir(root+'/archive'))
tests=sorted('tests/'+f for f in os.listdir(root+'/tests') if f.endswith('.sol'))
body=''.join(rows(cur, lambda r: 'revised 10 Nov 2026' if r in revised else 'unchanged since 17 Sep 2026')
             + rows(arch, lambda r: 'original, as published 17 Sep 2026')
             + rows(tests, lambda r: 'Foundry test, 10 Nov 2026'))
p='public/proof.html'; s=open(p,encoding='utf-8',newline='').read()
head='<thead><tr><th>File</th><th class="num">Bytes</th><th>SHA-256</th></tr></thead>'
newhead='<thead><tr><th>File</th><th class="num">Bytes</th><th>SHA-256</th><th>Status</th></tr></thead>'
i=s.index(head) if head in s else s.index(newhead); j=s.index('<tbody>',i); k=s.index('</tbody>',j)
s=s[:i]+newhead+'\n    <tbody>'+body+s[k:]
open(p,'w',encoding='utf-8',newline='').write(s)
print(len(cur),'current',len(arch),'archived',len(tests),'tests')
