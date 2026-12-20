import json,glob,sys,re
from urllib.parse import urlparse
root=sys.argv[1]
facts=[]
for f in sorted(glob.glob(root+'/research/ws*.json')):
    for x in json.load(open(f,encoding='utf-8')):
        x['workstream']=f.split('\\')[-1].split('/')[-1].split('-')[0].upper()
        facts.append(x)
def norm(u):
    u=(u or '').strip()
    return re.sub(r'^http://','https://',u.replace('://www.','://')).rstrip('/')
src={}
for x in facts:
    u=norm(x.get('source_url'))
    if not u: continue
    s=src.setdefault(u,{'url':u,'title':x.get('source_title',''),'publisher':x.get('publisher',''),'type':x.get('source_type',''),'domain':urlparse(u).netloc.replace('www.',''),'facts':[]})
    s['facts'].append(x['id'])
order={'official':0,'legal':1,'research':2,'news':3,'social':4}
sources=sorted(src.values(),key=lambda s:(order.get(s['type'],5),s['domain']))
for i,s in enumerate(sources,1): s['sid']=f'S{i:03d}'
sid={s['url']:s['sid'] for s in sources}
for x in facts: x['sid']=sid.get(norm(x.get('source_url')),'')
json.dump({'generated':'2026-12-20','facts':facts,'sources':sources},open(root+'/dossier/data.json','w',encoding='utf-8'),ensure_ascii=False,indent=1)
from collections import Counter
print(len(facts),'facts',len(sources),'sources',Counter(s['type'] for s in sources))
