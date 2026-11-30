import json,glob,os,re
APP='/workspace/news-20261130/chavruta-app'
def L(p):
    s=open(p,encoding='utf-8').read(); a=s.index('window.__D('); c=s.index(',',a)
    r=s[c+1:].rstrip().rstrip(';').rstrip()
    assert r.endswith(')'); return json.loads(r[:-1])
def slugs():
    return sorted(d for d in os.listdir(APP+'/data/text') if os.path.isdir(APP+'/data/text/'+d))
def chunks(slug):
    fs=sorted(glob.glob(f'{APP}/data/text/{slug}/*.js'))
    return [f for f in fs if not f.endswith('/toc.js')]
def paras(slug):
    for f in chunks(slug):
        d=L(f)
        for p in d.get('p',[]):
            yield os.path.basename(f), p
