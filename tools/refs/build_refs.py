"""Pack out/*.pkl into chavruta-app data files (forward refs per source corpus + sharded backlinks + summary)."""
import sys, os, json, pickle, glob, zlib, collections, datetime
APP=sys.argv[1] if len(sys.argv)>1 else '/workspace/news-20261130/chavruta-app'
OUT='/workspace/refs-extract/out'
TYPES=['tanakh','shas','yerushalmi','mishna','tosefta','midrash','zohar','kabbalah','rambam','halacha','tanya','chassidus','maamar','igrot','sichot','other']
METHODS=['link','chassidus','kabbalah','regex','dh']
STATUS=['ok','canonical','ambiguous','volume_only','missing','unresolved']
NSH=64
COLS=['src_nid','src_unit','note_id','note_label','start','end','type','key','conf','method','status','t_slug','t_nid','t_unit','label']
def W(path,name,obj):
    os.makedirs(os.path.dirname(path),exist_ok=True)
    s=json.dumps(obj,ensure_ascii=False,separators=(',',':'))
    open(path,'w',encoding='utf-8').write(f'window.__D("{name}",{s});\n')
    return len(s.encode())
def shard(k): return zlib.crc32(k.encode())%NSH
def main():
    files=sorted(glob.glob(OUT+'/*.pkl'))
    slugs=[os.path.basename(f)[:-4] for f in files]
    SL={s:i for i,s in enumerate(slugs)}
    tslugs=list(slugs)
    back=collections.defaultdict(list)
    summ={'schema':1,'generated':datetime.date.today().isoformat(),'timezone':'Asia/Jerusalem','corpora':{},'by_type':{},'totals':{}}
    tot=collections.Counter(); bytype=collections.defaultdict(collections.Counter)
    sizes=0
    sys.path.insert(0,'/workspace/refs-extract')
    from common import paras
    for f,slug in zip(files,slugs):
        recs,st=pickle.load(open(f,'rb'))
        chunk_of={p[0]:fn[:-3] for fn,p in paras(slug)}
        keys={}; rows=[]; rows_by=collections.defaultdict(list)
        c=collections.Counter(); ct=collections.Counter()
        for r in recs:
            if r.get('self'): continue
            st_=r['st'] if r['st'] in STATUS else 'unresolved'
            k=r['key']; ki=keys.setdefault(k,len(keys))
            ts=r.get('ts'); 
            if ts and ts not in SL: SL[ts]=len(tslugs); tslugs.append(ts)
            tu=r.get('tu'); tu=-1 if tu is None else tu
            row=[r['src'], -1 if r.get('su') is None else r['su'], r['seg'], r['nl'], r['start'], r['end'], TYPES.index(r['type']), ki, r['conf'],
                 METHODS.index(r['m']), STATUS.index(st_), SL[ts] if ts else -1, r.get('tn') or 0, tu, r['lbl']]
            rows.append(row); rows_by[chunk_of.get(r['src'],'c000')].append(row)
            seg='note' if r['seg'] else 'body'
            c['refs']+=1; c[seg]+=1; c['st_'+st_]+=1
            if tu!=-1: c['to_unit']+=1
            if r.get('tn'): c['to_node']+=1
            if tu!=-1 or r.get('tn'): c['resolved']+=1
            ct[r['type']]+=1
            b=bytype[r['type']]; b['refs']+=1; b['st_'+st_]+=1
            if tu!=-1: b['to_unit']+=1
            if r.get('tn'): b['to_node']+=1
            if tu!=-1 or r.get('tn'): b['resolved']+=1
            # backlink: most specific resolved target
            if tu!=-1: bk=f'u:{tu}'
            elif r.get('tn'): bk=f"n:{ts}:{r['tn']}"
            else: bk=f'k:{k}'
            back[bk].append([SL[slug],r['src'],-1 if r.get('su') is None else r['su'],r['seg'],r['conf'],TYPES.index(r['type'])])
            if tu!=-1 and r.get('tn'):
                back[f"n:{ts}:{r['tn']}"].append([SL[slug],r['src'],-1 if r.get('su') is None else r['su'],r['seg'],r['conf'],TYPES.index(r['type'])])
        kl=list(keys)
        for ch,rws in sorted(rows_by.items()):
            # per text chunk (same split as data/text/<slug>/cNNN.js) so the reader loads only what it shows; keys are chunk-local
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
    idx={'schema':1,'cols':COLS,'chunks':summ.get('chunks',{}),'generated':summ['generated'],'slugs':tslugs,'src_slugs':slugs,'types':TYPES,'methods':METHODS,'statuses':STATUS,'shards':NSH,
         'shard_fn':'crc32(utf8(key)) % shards','conf':{'3':'high','2':'medium','1':'low'},'totals':T}
    sizes+=W(f'{APP}/data/refs/index.js','refs/index',idx)
    summ.pop('chunks',None)
    json.dump(summ,open(f'{APP}/data/references.summary.json','w',encoding='utf-8'),ensure_ascii=False,indent=1)
    print('bytes',sizes); print(json.dumps(T,ensure_ascii=False))
if __name__=='__main__': main()
