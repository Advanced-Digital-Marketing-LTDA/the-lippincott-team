import json,re,glob,os,html
root='/home/claude/the-lippincott-team/dist/client'
def nodes(path):
    h=open(path,encoding='utf8').read(); out=[]
    for b in re.findall(r'<script[^>]*type="application/ld\+json"[^>]*>(.*?)</script>',h,re.S):
        j=json.loads(b)
        def walk(o):
            if isinstance(o,dict):
                yield o
                for v in o.values(): yield from walk(v)
            elif isinstance(o,list):
                for v in o: yield from walk(v)
        out+=list(walk(j))
    return h,out
def summ(n): return {k:(v if not isinstance(v,(dict,list)) else '…') for k,v in n.items() if k in('@type','@id','name','url','jobTitle')}
for p in ['/','/about/']:
    h,ns=nodes(root+p+'index.html')
    print('##',p,[summ(n) for n in ns if n.get('@type') not in (None,)][:12])
    print(' breadcrumb',[ [i.get('name') for i in n.get('itemListElement',[])] for n in ns if n.get('@type')=='BreadcrumbList'])
ids={}
for d in sorted(glob.glob(root+'/about/*/')):
    slug=os.path.basename(d.rstrip('/')); h,ns=nodes(d+'index.html')
    types=[n.get('@type') for n in ns if '@type' in n]
    per=[n for n in ns if n.get('@type')=='Person']; pp=[n for n in ns if n.get('@type')=='ProfilePage']
    bc=[[i.get('name') for i in n.get('itemListElement',[])] for n in ns if n.get('@type')=='BreadcrumbList']
    h1=html.unescape(re.sub('<[^>]+>','',re.search(r'<h1[^>]*>(.*?)</h1>',h,re.S).group(1))).strip()
    canon=re.search(r'<link rel="canonical" href="([^"]*)"',h).group(1)
    names={n.get('name') for n in per}
    print('##',slug,'| h1:',h1,'| canon-ok:',canon.endswith(f'/about/{slug}/'))
    print('   types',sorted(set(map(str,types))),'| person names',names,'| bc',bc,'| ids',[n.get('@id') for n in per])
    for n in per: ids.setdefault(n.get('@id'),[]).append(slug)
dups={k:v for k,v in ids.items() if len(v)>1}
print('duplicate person @id across profiles:',dups)
