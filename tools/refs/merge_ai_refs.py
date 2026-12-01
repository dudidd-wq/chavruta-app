#!/usr/bin/env python3
"""Merge high/med AI resolutions into the packed refs layer and rebuild data/refs + data/refs-in.
Sources: T-19 Claude (PC + Codi fill-ins), P3 contextual, P3 Sefaria.
Does not overwrite deterministic ok/canonical rows. Low picks are left unchanged.
"""
import sys, os, json, pickle, glob, zlib, collections, datetime, re

APP = sys.argv[1] if len(sys.argv)>1 else '/workspace/news-20261130/chavruta-app'
OUT = '/workspace/refs-extract/out'
PC = '/tmp/t19-results'
CODI = '/workspace/anthropic-refs-t19-20261201/results'
P3C = '/workspace/openai-pilots-20261201/enrichment-full/p3/p3_contextual_verified.jsonl'
P3S = '/workspace/openai-pilots-20261201/enrichment-full/p3/p3_sefaria_verified.jsonl'
TREE = '/workspace/refs-extract/tree.pkl'
NMAP = '/workspace/refs-extract/nodemap.pkl'

TYPES=['tanakh','shas','yerushalmi','mishna','tosefta','midrash','zohar','kabbalah','rambam','halacha','tanya','chassidus','maamar','igrot','sichot','other']
METHODS=['link','chassidus','kabbalah','regex','dh','ai']
STATUS=['ok','canonical','ambiguous','volume_only','missing','unresolved']
NSH=64
COLS=['src_nid','src_unit','note_id','note_label','start','end','type','key','conf','method','status','t_slug','t_nid','t_unit','label','sefaria']

def W(path,name,obj):
    os.makedirs(os.path.dirname(path),exist_ok=True)
    s=json.dumps(obj,ensure_ascii=False,separators=(',',':'))
    open(path,'w',encoding='utf-8').write(f'window.__D("{name}",{s});\n')
    return len(s.encode())
def shard(k): return zlib.crc32(k.encode())%NSH
def conf_num(c):
    return 3 if c=='high' else 2 if c in ('med','medium') else 1

def load_targets():
    T,units=pickle.load(open(TREE,'rb'))
    nid2u,node=pickle.load(open(NMAP,'rb'))
    u2nid={}
    for nid,u in nid2u.items():
        u2nid.setdefault(u,nid)
    def resolve_unit(u):
        if u not in units: return None
        nid=u2nid.get(u)
        if nid and nid in node:
            slug=node[nid][0]; tu=node[nid][1]
            return dict(tu=u, ts=slug, tn=nid)
        # unit exists but no reader node
        return dict(tu=u, ts=None, tn=None)
    def resolve_nid(nid):
        if nid not in node: return None
        slug,tu,_,_=node[nid]
        return dict(tu=tu, ts=slug, tn=nid)
    return units,node,resolve_unit,resolve_nid

def load_t19():
    files={}
    for f in glob.glob(PC+'/**/b[0-9][0-9][0-9][0-9][0-9].json', recursive=True):
        files[os.path.basename(f)]=f
    filled=[]
    for f in glob.glob(CODI+'/b[0-9][0-9][0-9][0-9][0-9].json'):
        n=os.path.basename(f)
        if n not in files:
            files[n]=f; filled.append(n)
    m={}
    stats=collections.Counter()
    for n,f in files.items():
        j=json.load(open(f,encoding='utf-8'))
        if j.get('failed'):
            stats['failed_batches']+=1; continue
        stats['batches']+=1
        for r in j.get('res',[]):
            stats['rows']+=1
            if r.get('invalid') or not r.get('pick'): continue
            c=r.get('conf')
            if c not in ('high','med','medium'): continue
            m[r['id']]=(r['pick'], 'med' if c=='medium' else c, r.get('why') or '')
            stats['t19_hm']+=1
    return m,filled,sorted(files),stats

def load_p3_ctx():
    m={}; st=collections.Counter()
    for l in open(P3C,encoding='utf-8'):
        r=json.loads(l); st['rows']+=1
        if r.get('confidence') not in ('high','med','medium'): continue
        if r.get('pick_status')!='ok' or not r.get('target_unit_id'): continue
        m[r['ref_id']]=(int(r['target_unit_id']), 'med' if r['confidence']=='medium' else r['confidence'], r.get('evidence_quote') or '')
        st['hm']+=1
    return m,st

def load_p3_sef():
    m={}; st=collections.Counter()
    for l in open(P3S,encoding='utf-8'):
        r=json.loads(l); st['rows']+=1
        if r.get('confidence') not in ('high','med','medium'): continue
        ref=r.get('sefaria_ref') or ''
        url=r.get('sefaria_url') or ''
        if not ref or not url.startswith('https://www.sefaria.org/'): continue
        if url != 'https://www.sefaria.org/'+ref:
            st['url_mismatch']+=1; continue
        m[r['ref_id']]=ref; st['hm']+=1
    return m,st

def apply_pick(rec, resolved, conf, method='ai'):
    rec=dict(rec)
    rec['m']=method
    rec['conf']=conf_num(conf)
    rec['st']='ok'
    rec['tu']=resolved.get('tu')
    rec['ts']=resolved.get('ts')
    rec['tn']=resolved.get('tn')
    return rec

def main():
    sys.path.insert(0,'/workspace/refs-extract')
    from common import paras
    units,node,resolve_unit,resolve_nid=load_targets()
    t19,filled,batch_files,t19st=load_t19()
    p3c,p3cst=load_p3_ctx()
    p3s,p3sst=load_p3_sef()
    print('t19 batches',t19st['batches'],'filled_from_codi',filled,'hm',t19st['t19_hm'])
    print('p3ctx hm',p3cst['hm'],'p3sef hm',p3sst['hm'])

    files=sorted(glob.glob(OUT+'/*.pkl'))
    slugs=[os.path.basename(f)[:-4] for f in files]
    SL={s:i for i,s in enumerate(slugs)}
    tslugs=list(slugs)
    back=collections.defaultdict(list)
    summ={'schema':1,'generated':datetime.date.today().isoformat(),'timezone':'Asia/Jerusalem','corpora':{},'by_type':{},'totals':{},'ai_merge':{}}
    tot=collections.Counter(); bytype=collections.defaultdict(collections.Counter)
    sizes=0
    merge=collections.Counter()
    qa={'t19':[],'p3ctx':[],'p3sef':[]}

    def pack_back(slug,r,k):
        tu=-1 if r.get('tu') is None else r['tu']
        ts=r.get('ts'); tn=r.get('tn')
        if tu!=-1: bk=f'u:{tu}'
        elif tn: bk=f"n:{ts}:{tn}"
        else: bk=f'k:{k}'
        ent=[SL[slug],r['src'],-1 if r.get('su') is None else r['su'],r['seg'],r['conf'],TYPES.index(r['type'])]
        back[bk].append(ent)
        if tu!=-1 and tn:
            back[f"n:{ts}:{tn}"].append(ent)

    for f,slug in zip(files,slugs):
        recs,st=pickle.load(open(f,'rb'))
        chunk_of={p[0]:fn[:-3] for fn,p in paras(slug)}
        keys={}; rows_by=collections.defaultdict(list)
        c=collections.Counter(); ct=collections.Counter()
        for r in recs:
            if r.get('self'): continue
            rid=f"{slug}|{r['src']}|{r['seg']}|{r['start']}"
            ridk=rid+'|'+r['key']
            # sefaria annotation (does not change resolution)
            sef=p3s.get(ridk) or p3s.get(rid)
            if sef:
                merge['p3sef_applied']+=1
                if len(qa['p3sef'])<12:
                    qa['p3sef'].append(dict(id=ridk,label=r['lbl'],key=r['key'],sefaria=sef,st=r['st']))
            # AI target, only if not already deterministically resolved
            if r['st'] not in ('ok','canonical'):
                applied=False
                hit=t19.get(rid) or t19.get(ridk)
                if hit:
                    pick,cf,_=hit
                    res=None
                    if isinstance(pick,str) and pick.startswith('u') and pick[1:].isdigit():
                        res=resolve_unit(int(pick[1:]))
                    elif isinstance(pick,str) and pick.startswith('n') and pick[1:].isdigit():
                        res=resolve_nid(int(pick[1:]))
                    if res:
                        r=apply_pick(r,res,cf); merge['t19_applied']+=1; merge[f't19_{cf}']+=1; applied=True
                        if len(qa['t19'])<12:
                            qa['t19'].append(dict(id=rid,label=r['lbl'],key=r['key'],pick=pick,cf=cf,ts=r.get('ts'),tn=r.get('tn'),tu=r.get('tu')))
                    else:
                        merge['t19_invalid_target']+=1
                if not applied:
                    hit=p3c.get(ridk) or p3c.get(rid)
                    if hit:
                        u,cf,_=hit
                        res=resolve_unit(u)
                        if res:
                            r=apply_pick(r,res,cf); merge['p3ctx_applied']+=1; merge[f'p3ctx_{cf}']+=1
                            if len(qa['p3ctx'])<12:
                                qa['p3ctx'].append(dict(id=ridk,label=r['lbl'],key=r['key'],unit=u,cf=cf,ts=r.get('ts'),tn=r.get('tn'),tu=r.get('tu')))
                        else:
                            merge['p3ctx_invalid_target']+=1
            st_=r['st'] if r['st'] in STATUS else 'unresolved'
            k=r['key']; ki=keys.setdefault(k,len(keys))
            ts=r.get('ts')
            if ts and ts not in SL: SL[ts]=len(tslugs); tslugs.append(ts)
            tu=-1 if r.get('tu') is None else r['tu']
            m=r['m'] if r['m'] in METHODS else 'regex'
            row=[r['src'], -1 if r.get('su') is None else r['su'], r['seg'], r['nl'], r['start'], r['end'], TYPES.index(r['type']), ki, r['conf'],
                 METHODS.index(m), STATUS.index(st_), SL[ts] if ts else -1, r.get('tn') or 0, tu, r['lbl'], sef or '']
            rows_by[chunk_of.get(r['src'],'c000')].append(row)
            seg='note' if r['seg'] else 'body'
            c['refs']+=1; c[seg]+=1; c['st_'+st_]+=1
            if tu!=-1: c['to_unit']+=1
            if r.get('tn'): c['to_node']+=1
            if tu!=-1 or r.get('tn'): c['resolved']+=1
            if m=='ai': c['ai']+=1
            if sef: c['sefaria']+=1
            ct[r['type']]+=1
            b=bytype[r['type']]; b['refs']+=1; b['st_'+st_]+=1
            if tu!=-1: b['to_unit']+=1
            if r.get('tn'): b['to_node']+=1
            if tu!=-1 or r.get('tn'): b['resolved']+=1
            pack_back(slug,r,k)
        kl=list(keys)
        for ch,rws in sorted(rows_by.items()):
            loc={}; out=[]
            for rw in rws:
                rw=list(rw); k=kl[rw[7]]; rw[7]=loc.setdefault(k,len(loc)); out.append(rw)
            obj={'schema':1,'slug':slug,'chunk':ch,'n':len(out),'cols':COLS,'keys':list(loc),'rows':out}
            sizes+=W(f'{APP}/data/refs/{slug}/{ch}.js',f'refs/{slug}/{ch}',obj)
        summ.setdefault('chunks',{})[slug]=sorted(rows_by)
        cc=dict(c); cc['by_type']=dict(ct); cc['notes_scanned']=st.get('notes',0); cc['paras_scanned']=st.get('paras',0); cc['parens_scanned']=st.get('parens',0)
        cc['resolved_pct']=round(100*c['resolved']/c['refs'],1) if c['refs'] else 0
        cc['to_unit_pct']=round(100*c['to_unit']/c['refs'],1) if c['refs'] else 0
        summ['corpora'][slug]=cc; tot.update(c)

    shards=[{} for _ in range(NSH)]
    for k,v in back.items(): shards[shard(k)][k]=v
    for i,sh in enumerate(shards):
        sizes+=W(f'{APP}/data/refs-in/{i:02d}.js',f'refs-in/{i:02d}',{'schema':1,'shard':i,'byKey':sh})
    for t,b in bytype.items():
        bb=dict(b); bb['resolved_pct']=round(100*b['resolved']/b['refs'],1); bb['to_unit_pct']=round(100*b['to_unit']/b['refs'],1); summ['by_type'][t]=bb
    T=dict(tot); T['resolved_pct']=round(100*tot['resolved']/tot['refs'],1); T['to_unit_pct']=round(100*tot['to_unit']/tot['refs'],1); T['to_node_pct']=round(100*tot['to_node']/tot['refs'],1)
    summ['totals']=T; summ['backlink_keys']=len(back)
    summ['ai_merge']=dict(merge, t19_batches=t19st['batches'], t19_missing_on_pc=filled, t19_hm_picks=t19st['t19_hm'], p3ctx_hm=p3cst['hm'], p3sef_hm=p3sst['hm'])
    idx={'schema':1,'cols':COLS,'chunks':summ.get('chunks',{}),'generated':summ['generated'],'slugs':tslugs,'src_slugs':slugs,'types':TYPES,'methods':METHODS,'statuses':STATUS,'shards':NSH,
         'shard_fn':'crc32(utf8(key)) % shards','conf':{'3':'high','2':'medium','1':'low'},'totals':T,
         'sefaria_col':'sefaria_ref path (English) for Sefaria; UI of PR #288 builds URLs from `key` via canonicalUrl and does not yet read this column for rambam/sa-admur'}
    sizes+=W(f'{APP}/data/refs/index.js','refs/index',idx)
    summ.pop('chunks',None)
    json.dump(summ,open(f'{APP}/data/references.summary.json','w',encoding='utf-8'),ensure_ascii=False,indent=1)
    json.dump(qa,open('/tmp/refs-merge-qa.json','w',encoding='utf-8'),ensure_ascii=False,indent=1)
    print('bytes',sizes); print(json.dumps(T,ensure_ascii=False)); print(json.dumps(dict(merge),ensure_ascii=False))
if __name__=='__main__':
    main()
