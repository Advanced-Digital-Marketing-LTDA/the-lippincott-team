import json,re,glob,os,html
root='/home/claude/the-lippincott-team/dist/client'
rows=[];bad=[]
for d in sorted(glob.glob(root+'/blog/*/')):
    slug=os.path.basename(d.rstrip('/')); h=open(d+'index.html',encoding='utf8').read()
    blocks=re.findall(r'<script[^>]*type="application/ld\+json"[^>]*>(.*?)</script>',h,re.S)
    try: js=[json.loads(b) for b in blocks]
    except Exception as e: bad.append((slug,'parse',str(e))); continue
    bp=[n for j in js for n in (j if isinstance(j,list) else [j]) if n.get('@type')=='BlogPosting']
    if len(bp)!=1: bad.append((slug,'bp-count',len(bp))); continue
    bp=bp[0]
    h1=html.unescape(re.sub('<[^>]+>','',re.search(r'<h1[^>]*>(.*?)</h1>',h,re.S).group(1))).strip()
    byl=html.unescape(re.search(r'<b class="block text-sm font-semibold text-ink">([^<]*)</b>',h).group(1)).strip()
    tm=re.search(r'(Updated|Published)\s*<time datetime="([^"]*)"',h)
    vis=(tm.group(1),tm.group(2)) if tm else None
    issues=[]
    if bp['headline']!=h1: issues.append('headline!=h1')
    if bp.get('author',{}).get('name')!=byl: issues.append('author!=byline')
    exp = bp.get('dateModified') if vis and vis[0]=='Updated' else bp.get('datePublished')
    if not vis: issues.append('no visible date')
    else:
        iso=lambda s: s.replace('.000Z','Z')
        if iso(vis[1])!=iso(exp or ''): issues.append(f'visible {vis} != json {exp}')
    if not bp.get('datePublished'): issues.append('no datePublished')
    canon=re.search(r'<link rel="canonical" href="([^"]*)"',h).group(1)
    if canon!=bp['mainEntityOfPage']: issues.append('canonical!=mainEntityOfPage')
    au=bp['author'].get('url'); 
    if au and not os.path.exists(root+au.replace('http://localhost:4321','')+'index.html'): issues.append('author url 404')
    rows.append((slug,h1,byl,vis,bp.get('datePublished'),bp.get('dateModified'),issues))
print(len(rows),'posts; parse failures/non-single BlogPosting:',bad)
for r in rows:
    if r[-1]: print('ISSUE',r[0],r[-1])
print('clean',sum(1 for r in rows if not r[-1]))
print('authors',{r[2] for r in rows})
print('pubDate>modDate',[r[0] for r in rows if r[5] and r[4] and r[5]<r[4]])
# static 'Published' only labels: whose JSON dateModified == datePublished
print('mod==pub',[(r[0],r[3][0]) for r in rows if r[4]==r[5]])
