#!/usr/bin/env python3
"""Targeted refresh of the packed refs layer (data/refs, data/refs-in, refs/index, references.summary.json).

Reads the CURRENT packed layer from data/ (which already holds the AI merge: T-19 Claude, P3 contextual,
P3 Sefaria), replaces only the corpora given on the command line with a fresh deterministic extraction
(/workspace/refs-extract/out/<slug>.pkl from tools/refs/extract.py), carries every AI resolution and every
`sefaria` path over onto the refreshed rows, optionally adds extra rows (Sefaria `links`, see
sefaria_links.py), and rebuilds the backlinks, the index and the summary. Untouched corpora keep their
chunk files byte for byte. Nothing is lost: an old AI/Sefaria row whose span no longer exists in the new
extraction is kept as is.

  python3 tools/refs/targeted_refresh.py --app . [--slug S ...] [--extra rows.jsonl] [--check-noop]
"""
import sys, os, json, glob, zlib, pickle, argparse, collections, datetime
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
TYPES=['tanakh','shas','yerushalmi','mishna','tosefta','midrash','zohar','kabbalah','rambam','halacha','tanya','chassidus','maamar','igrot','sichot','other']
METHODS=['link','chassidus','kabbalah','regex','dh','ai','sefaria']
STATUS=['ok','canonical','ambiguous','volume_only','missing','unresolved']
COLS=['src_nid','src_unit','note_id','note_label','start','end','type','key','conf','method','status','t_slug','t_nid','t_unit','label','sefaria']
NSH=64
OUT=os.path.join(os.environ.get('CHAVRUTA_REFS_WORK', '/workspace/refs-extract'), 'out')
def L(p):
    s=open(p,encoding='utf-8').read(); a=s.index('window.__D('); c=s.index(',',a)
    r=s[c+1:].rstrip().rstrip(';').rstrip(); assert r.endswith(')'); return json.loads(r[:-1])
def dumps(obj): return json.dumps(obj,ensure_ascii=False,separators=(',',':'))
def W(path,name,obj):
    os.makedirs(os.path.dirname(path),exist_ok=True)
    open(path,'w',encoding='utf-8').write(f'window.__D("{name}",{dumps(obj)});\n')
def shard(k): return zlib.crc32(k.encode())%NSH

def load_layer(app):
    idx=L(f'{app}/data/refs/index.js')
    assert idx['cols']==COLS, idx['cols']
    slugs=idx['slugs']; rows={}
    for s in idx['src_slugs']:
        rs=[]
        for ch in idx['chunks'].get(s,[]):
            d=L(f'{app}/data/refs/{s}/{ch}.js')
            for r in d['rows']:
                r=list(r); r[7]=d['keys'][r[7]]; r[11]=slugs[r[11]] if r[11]>=0 else None
                rs.append((ch,r))
        rows[s]=rs
    return idx,rows

def chunk_map(app,slug):
    m={}
    for f in sorted(glob.glob(f'{app}/data/text/{slug}/c*.js')):
        ch=os.path.basename(f)[:-3]
        for p in L(f).get('p',[]): m[p[0]]=ch
    return m

def from_pkl(app,slug,old):
    """fresh deterministic rows for slug, with AI resolutions / sefaria paths carried over from old rows"""
    recs,st=pickle.load(open(f'{OUT}/{slug}.pkl','rb'))
    cm=chunk_map(app,slug)
    keep={}
    for ch,r in old:
        if r[9]==METHODS.index('ai') or r[15]:
            keep.setdefault((r[0],r[2],r[4],r[7]),r)
    used=set(); out=[]; c=collections.Counter()
    for x in recs:
        if x.get('self'): continue
        stt=x['st'] if x['st'] in STATUS else 'unresolved'
        m=x['m'] if x['m'] in METHODS else 'regex'
        tu=-1 if x.get('tu') is None else x['tu']
        r=[x['src'],-1 if x.get('su') is None else x['su'],x['seg'],x['nl'],x['start'],x['end'],TYPES.index(x['type']),x['key'],x['conf'],
           METHODS.index(m),STATUS.index(stt),x.get('ts'),x.get('tn') or 0,tu,x['lbl'],'']
        k=(r[0],r[2],r[4],r[7]); o=keep.get(k)
        if o is not None:
            used.add(k)
            if o[9]==METHODS.index('ai') and r[10] not in (0,1):
                r[8],r[9],r[10],r[11],r[12],r[13]=o[8],o[9],o[10],o[11],o[12],o[13]; c['ai_carried']+=1
            elif o[9]==METHODS.index('ai'): c['ai_superseded_by_deterministic_ok']+=1
            if o[15]: r[15]=o[15]; c['sefaria_carried']+=1
        out.append((cm.get(r[0],'c000'),r))
    for k,o in keep.items():
        if k not in used:
            out.append((cm.get(o[0],'c000'),list(o))); c['old_kept_unmatched']+=1
    out.sort(key=lambda t:(t[0],))  # stable: chunk order, extraction order inside
    return out,st,c

# ---------- Internal canonical targets (Phase 1 chitas-reader + Phase 2 chavruta-canon) ----------
# A row whose key resolves in canon_targets.py (Phase 1: tanakh/shas/mishna/yerushalmi/rambam -> chitas:...;
# Phase 2: midrash/tosefta/sa -> canon:...) has status ok and no reader node (t_slug/t_nid/t_unit empty);
# its target id sits in the chunk's `canon` list, aligned with `keys`.
_CANON={'C':None,'cache':{}}
def _canon_resolver():
    if _CANON['C'] is None:
        from canon_targets import CanonTargets
        _CANON['C']=CanonTargets()
    return _CANON['C']
def canon_id(key):
    """canonical key -> chitas:<path>[#locus] | canon:<slug>/<sec>[#seg] | '' (cached)."""
    cache=_CANON['cache']
    if key not in cache:
        hit=_canon_resolver().resolve(key)
        cache[key]=hit.id if hit else ''
    return cache[key]
def has_reader_target(r): return bool(r[11]) or bool(r[12]) or r[13]!=-1
def is_canon(r): return r[10]==STATUS.index('ok') and not has_reader_target(r) and bool(canon_id(r[7]))

def apply_canon(rows):
    """Mark every eligible row whose key resolves to an internal canonical target (and has no reader node) as ok.
    Never overwrites already resolved rows. Returns (changed corpora, Counter by type, Counter of previous statuses)."""
    C=_canon_resolver()
    changed=set(); by_type=collections.Counter(); prev=collections.Counter()
    for source,records in rows.items():
        for _,r in records:
            if r[10]==STATUS.index('ok') or has_reader_target(r) or not canon_id(r[7]):
                continue
            if not C.row_eligible(r[7], METHODS[r[9]], r[14], r[15]):
                continue
            prev[STATUS[r[10]]]+=1
            p=r[7].split(':',1)[0]
            r[10]=STATUS.index('ok'); changed.add(source); by_type['halacha' if p=='sa' else p]+=1
    return changed,by_type,prev

def count_row(b,r):
    """per-type / per-corpus resolution counters of one row"""
    b['refs']+=1; b['st_'+STATUS[r[10]]]+=1
    if r[13]!=-1: b['to_unit']+=1
    if r[12]: b['to_node']+=1
    canon=is_canon(r)
    if canon: b['to_canon']+=1
    if r[13]!=-1 or r[12] or canon: b['resolved']+=1

def chunk_obj(s,ch,rs,SL):
    loc={}; out=[]
    for r in rs:
        r=list(r); r[7]=loc.setdefault(r[7],len(loc)); r[11]=SL[r[11]] if r[11] else -1; out.append(r)
    obj={'schema':1,'slug':s,'chunk':ch,'n':len(out),'cols':COLS,'keys':list(loc),'rows':out}
    canon=[canon_id(k) for k in loc]
    if any(canon): obj['canon']=canon
    return obj

def summarize(rs):
    c=collections.Counter(); ct=collections.Counter()
    for ch,r in rs:
        c['note' if r[2] else 'body']+=1
        count_row(c,r)
        if r[9]==METHODS.index('ai'): c['ai']+=1
        if r[9]==METHODS.index('sefaria'): c['sefaria_links']+=1
        if r[15]: c['sefaria']+=1
        ct[TYPES[r[6]]]+=1
    return c,ct

def fix_devarim_rabbah(app, rows):
    """Reassign unresolved Devarim Rabbah ch > 11 rows misparsed from במדב"ר to Bamidbar Rabbah.
    Only reassigns when the exact source text clearly supports Bamidbar Rabbah AND the target
    passage in chavruta-canon exists and is nonempty. Never overwrites resolved rows."""
    from extract import strip

    C = _canon_resolver()
    needed = collections.defaultdict(set)
    candidates = []
    for source, records in rows.items():
        for ch, r in records:
            if r[10] == STATUS.index('ok') or has_reader_target(r) or r[15]:
                continue
            if r[9] in (METHODS.index('ai'), METHODS.index('sefaria')):
                continue
            if not r[7].startswith('midrash:Devarim Rabbah:'):
                continue
            parts = r[7].split(':')
            if len(parts) < 3 or not parts[2].isdigit() or int(parts[2]) <= 11:
                continue
            bm_key = 'midrash:Bamidbar Rabbah:' + ':'.join(parts[2:])
            if not C.resolve(bm_key):
                continue   # target passage missing or empty in chavruta-canon
            needed[source].add(r[0])
            candidates.append((source, r, bm_key))
    if not candidates:
        return set(), collections.Counter()

    para_map = {}
    for source, nids in needed.items():
        for f in sorted(glob.glob(f'{app}/data/text/{source}/c*.js')):
            for p in L(f).get('p', []):
                if p[0] in nids:
                    para_map[(source, p[0])] = p

    changed = set()
    stats = collections.Counter()
    for source, r, bm_key in candidates:
        p = para_map.get((source, r[0]))
        if not p:
            stats['skipped_no_source_text'] += 1
            continue
        note_id = r[2]
        if note_id:
            notes = p[2] if len(p) > 2 and isinstance(p[2], list) else []
            nt = None
            if note_id.startswith('#') and note_id[1:].isdigit():
                ni = int(note_id[1:])
                if ni < len(notes) and isinstance(notes[ni], (list, tuple)) and len(notes[ni]) >= 3:
                    nt = notes[ni][2]
            else:
                for nr in notes:
                    if isinstance(nr, (list, tuple)) and len(nr) >= 3 and str(nr[0]) == note_id:
                        nt = nr[2]
                        break
            if nt is None:
                stats['skipped_no_note'] += 1
                continue
            plain, _ = strip(str(nt), True)
        else:
            plain, _ = strip(str(p[1] if len(p) > 1 else ''))

        st, en = r[4], r[5]
        pre = plain[max(0, st - 4):st]
        mid = plain[st:en]
        new_st = None
        if pre.endswith('במ') and mid.startswith('דב"ר'):
            new_st = st - 2
            stats['reassigned_bm_prefix'] += 1
        elif pre.endswith('ב מ') and mid.startswith('דב"ר'):
            new_st = st - 3
            stats['reassigned_bm_space'] += 1
        elif 'במדב"ר' in (pre + mid):
            idx_bm = (pre + mid).find('במדב"ר')
            new_st = max(0, st - 4) + idx_bm
            stats['reassigned_bm_span'] += 1
        else:
            stats['skipped_unsupported_text'] += 1
            continue

        r[4] = new_st
        r[7] = bm_key
        r[14] = plain[new_st:en][:60]
        r[10] = STATUS.index('ok')
        changed.add(source)
        stats['reassigned'] += 1
    return changed, stats


def backfill_round2(rows, targets):
    """Add only reader destinations to the existing deterministic rows."""
    from refparse import parse_classical

    changed = set()
    counts = collections.Counter()
    for source, records in rows.items():
        for _, row in records:
            if row[10] not in (STATUS.index('canonical'), STATUS.index('missing'),
                               STATUS.index('ambiguous'), STATUS.index('unresolved'),
                               STATUS.index('volume_only')):
                continue
            if row[11] or row[12] or row[13] != -1 or row[15]:
                continue
            if row[9] in (METHODS.index('ai'), METHODS.index('sefaria')):
                continue
            key = row[7]
            if key.startswith('igrot:?:'):
                # An explicit author in the source label can refine a legacy key.
                refined = {r['key'] for r in parse_classical(row[14], src_slug=source)
                           if r['key'].startswith('igrot:') and r['key'].split(':')[2:] == key.split(':')[2:]}
                if len(refined) == 1:
                    key = refined.pop()
            target = targets.resolve_key(key, row[14])
            if not target or target == (source, row[0]):
                continue
            row[10] = STATUS.index('ok')
            row[11], row[12] = target
            unit = targets.unit_of(row[12])
            if unit is not None:
                row[13] = unit
            changed.add(source)
            counts[key.split(':', 1)[0]] += 1
    return changed, counts

def apply_ai_picks(rows, picks):
    """Apply pre-validated AI picks (apply_wave3.py output) to still-unresolved rows only.
    A row that is already ok (incl. Phase 1 canon refs), has a reader target, a Sefaria path or an AI
    resolution is never overwritten. Returns (changed corpora, Counter)."""
    want={}
    for p in picks:
        want.setdefault((p['slug'],p['src'],p['seg'],p['start'],p['key']),[]).append(p)
    changed=set(); c=collections.Counter()
    for source,records in rows.items():
        for _,r in records:
            ps=want.get((source,r[0],r[2],r[4],r[7]))
            if not ps: continue
            if len(ps)!=1 or r[5]!=ps[0]['end']:
                c['skipped_conflict']+=1; continue
            if r[10]==STATUS.index('ok') or has_reader_target(r) or r[15] or r[9] in (METHODS.index('ai'),METHODS.index('sefaria')):
                c['skipped_resolved']+=1; continue
            p=ps[0]
            r[8]=int(p['conf']); r[9]=METHODS.index('ai'); r[10]=STATUS.index('ok')
            r[11]=p['t_slug']; r[12]=int(p['t_nid']); r[13]=-1
            changed.add(source); c['applied']+=1
    c['not_found']=len(picks)-c['applied']-c['skipped_conflict']-c['skipped_resolved']
    return changed,c

def main():
    ap=argparse.ArgumentParser()
    ap.add_argument('--app',default='.'); ap.add_argument('--slug',nargs='*',default=[])
    ap.add_argument('--extra',nargs='*',default=[],help='jsonl rows: {"slug":..,"row":[16 cols, key/t_slug as strings]}')
    ap.add_argument('--check-noop',action='store_true'); ap.add_argument('--report',default='')
    ap.add_argument('--resolve-sa-admur',action='store_true',help='link canonical sa-admur: keys in all corpora to the digital Shulchan Aruch HaRav (sa_harav.py)')
    ap.add_argument('--resolve-round2',action='store_true',help='add Round 2 TOC destinations to unresolved deterministic rows')
    ap.add_argument('--resolve-canon',action='store_true',help='Phase 1: mark rows whose canonical key resolves to an internal chitas-reader target (canon_targets.py) as ok')
    ap.add_argument('--resolve-round4',action='store_true',help='Round 4: reassign verified Devarim Rabbah>11 -> Bamidbar Rabbah, backfill deterministic targets, and apply canon')
    ap.add_argument('--ai-picks',nargs='*',default=[],help='validated AI pick jsonl (apply_wave3.py --out); applied only to unresolved rows')
    a=ap.parse_args(); app=os.path.abspath(a.app)
    if (a.resolve_round2 or a.resolve_canon or a.resolve_round4 or a.ai_picks) and a.check_noop:
        ap.error('--resolve-round2 / --resolve-canon / --resolve-round4 / --ai-picks modify the reference layer and cannot be combined with --check-noop')
    idx,rows=load_layer(app)
    summ=json.load(open(f'{app}/data/references.summary.json',encoding='utf-8'))
    before=dict(summ['totals'])
    changed=set(); rep={'carry':{}}
    for s in a.slug:
        new,st,cc=from_pkl(app,s,rows.get(s,[])); rows[s]=new; changed.add(s); rep['carry'][s]=dict(cc)
        e=summ['corpora'].setdefault(s,{}); e['notes_scanned']=st.get('notes',0); e['paras_scanned']=st.get('paras',0); e['parens_scanned']=st.get('parens',0)
    extra=collections.Counter()
    for f in a.extra:
        cms={}
        for l in open(f,encoding='utf-8'):
            x=json.loads(l); s=x['slug']
            if s not in cms: cms[s]=chunk_map(app,s)
            rows.setdefault(s,[]).append((cms[s].get(x['row'][0],'c000'),x['row'])); changed.add(s); extra[s]+=1
    if a.resolve_sa_admur:
        from sa_harav import SAHarav, SLUG as SASLUG
        SH=SAHarav(app); sa=collections.Counter()
        nid2u,node=pickle.load(open('/workspace/refs-extract/nodemap.pkl','rb'))
        for s_,rs in rows.items():
            for ch,r in rs:
                if not r[7].startswith('sa-admur:') or r[10]!=STATUS.index('canonical') or r[9]==METHODS.index('ai'): continue
                tn=SH.resolve(r[7])
                if not tn: sa['unresolved']+=1; continue
                nd=node.get(tn)
                r[10]=STATUS.index('ok'); r[11]=SASLUG; r[12]=tn; r[13]=nd[1] if nd and nd[1] is not None else -1
                changed.add(s_); sa['resolved']+=1; sa['in_'+s_]+=1
        rep['sa_admur']=dict(sa)
    if a.resolve_round4:
        os.environ['CHAVRUTA_APP'] = app
        upd_dr, dr_stats = fix_devarim_rabbah(app, rows)
        changed.update(upd_dr)
        rep['devarim_rabbah_fix'] = dict(dr_stats)
        from targets import Targets
        from pathlib import Path

        work = Path(os.environ.get('CHAVRUTA_REFS_WORK', '/workspace/refs-extract'))
        node = None
        if (work / 'nodemap.pkl').is_file():
            with (work / 'nodemap.pkl').open('rb') as f:
                _, node = pickle.load(f)
        upd_r2, r2_counts = backfill_round2(rows, Targets(node=node))
        changed.update(upd_r2)
        rep['round4_deterministic'] = dict(r2_counts)
        upd_c, c_counts, c_prev = apply_canon(rows)
        changed.update(upd_c)
        rep['round4_canon'] = {'upgraded': sum(c_counts.values()), 'by_type': dict(c_counts), 'previous_status': dict(c_prev)}
    if a.resolve_round2:
        os.environ['CHAVRUTA_APP'] = app
        from targets import Targets
        from pathlib import Path

        work = Path(os.environ.get('CHAVRUTA_REFS_WORK', '/workspace/refs-extract'))
        node = None
        if (work / 'nodemap.pkl').is_file():
            with (work / 'nodemap.pkl').open('rb') as f:
                _, node = pickle.load(f)
        updated, counts = backfill_round2(rows, Targets(node=node))
        changed.update(updated)
        rep['round2'] = dict(counts)
    if a.resolve_canon:
        updated,counts,prev=apply_canon(rows)
        changed.update(updated)
        rep['canon']={'upgraded':sum(counts.values()),'by_type':dict(counts),'previous_status':dict(prev)}
    if a.ai_picks:
        picks=[json.loads(l) for f in a.ai_picks for l in open(f,encoding='utf-8') if l.strip()]
        updated,counts=apply_ai_picks(rows,picks)
        changed.update(updated)
        rep['ai_picks']=dict(counts)
    for s in changed: rows[s].sort(key=lambda t:t[0])
    rep['extra']=dict(extra)
    src=sorted(set(idx['src_slugs'])|set(rows)); tsl=list(idx['slugs'])
    for s in src:
        if s not in tsl: tsl.append(s)
    for s in src:
        for ch,r in rows[s]:
            if r[11] and r[11] not in tsl: tsl.append(r[11])
    SL={s:i for i,s in enumerate(tsl)}
    # backlinks: keep the current shard order for untouched corpora, re-add entries of changed corpora at the end
    chg={SL[s] for s in changed}
    back={}
    for i in range(NSH):
        for k,v in L(f'{app}/data/refs-in/{i:02d}.js')['byKey'].items():
            v=[e for e in v if e[0] not in chg]
            if v: back[k]=v
    tot=collections.Counter(); bytype=collections.defaultdict(collections.Counter)
    chunks=dict(idx['chunks'])
    for s in src:
        rs=rows[s]
        for ch,r in rs:
            count_row(bytype[TYPES[r[6]]],r)
            if s not in changed:
                continue
            ent=[SL[s],r[0],r[1],r[2],r[8],r[6]]
            if r[13]!=-1: bk=f'u:{r[13]}'
            elif r[12]: bk=f'n:{r[11]}:{r[12]}'
            else: bk=f'k:{r[7]}'   # canonical rows (also chitas-resolved ones) stay keyed by their canonical key
            back.setdefault(bk,[]).append(ent)
            if r[13]!=-1 and r[12]: back.setdefault(f'n:{r[11]}:{r[12]}',[]).append(ent)
        c,ct=summarize(rs); tot.update(c)
        if s in changed:
            by=collections.defaultdict(list)
            for ch,r in rs: by[ch].append(r)
            for f in glob.glob(f'{app}/data/refs/{s}/c*.js'): os.remove(f)
            for ch in sorted(by):
                W(f'{app}/data/refs/{s}/{ch}.js',f'refs/{s}/{ch}',chunk_obj(s,ch,by[ch],SL))
            chunks[s]=sorted(by)
            e=summ['corpora'].setdefault(s,{})
            keep={k:e[k] for k in ('notes_scanned','paras_scanned','parens_scanned') if k in e}
            e.clear(); e.update(dict(c)); e['by_type']=dict(ct); e.update(keep)
            e['resolved_pct']=round(100*c['resolved']/c['refs'],1) if c['refs'] else 0
            e['to_unit_pct']=round(100*c['to_unit']/c['refs'],1) if c['refs'] else 0
    shards=[{} for _ in range(NSH)]
    for k,v in back.items(): shards[shard(k)][k]=v
    diff_shards=0
    for i,sh in enumerate(shards):
        p=f'{app}/data/refs-in/{i:02d}.js'; new=f'window.__D("refs-in/{i:02d}",{dumps({"schema":1,"shard":i,"byKey":sh})});\n'
        if open(p,encoding='utf-8').read()!=new:
            diff_shards+=1
            if not a.check_noop: open(p,'w',encoding='utf-8').write(new)
    T=dict(tot); T['resolved_pct']=round(100*tot['resolved']/tot['refs'],1); T['to_unit_pct']=round(100*tot['to_unit']/tot['refs'],1); T['to_node_pct']=round(100*tot['to_node']/tot['refs'],1)
    if tot['to_canon']: T['to_canon_pct']=round(100*tot['to_canon']/tot['refs'],1)
    if a.check_noop:
        print('noop check: shards differing',diff_shards,'totals equal',{k:v for k,v in T.items() if k!='sefaria_links'}=={k:v for k,v in before.items() if k!='sefaria_links'},T); return
    bt={}
    for t,b in bytype.items():
        bb=dict(b); bb['resolved_pct']=round(100*b['resolved']/b['refs'],1); bb['to_unit_pct']=round(100*b['to_unit']/b['refs'],1); bt[t]=bb
    summ['by_type']=bt; summ['totals']=T; summ['backlink_keys']=len(back); summ['generated']=datetime.date.today().isoformat()
    summ['corpora']={s:summ['corpora'][s] for s in src if s in summ['corpora']}
    idx.update(chunks={s:chunks[s] for s in src if s in chunks},slugs=tsl,src_slugs=src,methods=METHODS,totals=T,generated=summ['generated'])
    idx['method_notes']={'sefaria':'paragraph-level source link from Sefaria `links` (Sefaria-hosted texts); start=end=0, label = Hebrew Sefaria ref, `sefaria` = target ref path'}
    if tot['to_canon']:
        idx['canon']={'id':'chitas:{path}[#locus] | canon:{slug}/{section}[#seg]',
                      'field':'chunk `canon` list, aligned with `keys`; used for rows with status ok and no reader node',
                      'types':['tanakh','shas','yerushalmi','mishna','rambam','midrash','tosefta','halacha'],
                      'source':'data/data-sources.json "canon" & "canon2"'}
    W(f'{app}/data/refs/index.js','refs/index',idx)
    json.dump(summ,open(f'{app}/data/references.summary.json','w',encoding='utf-8'),ensure_ascii=False,indent=1)
    rep.update(before=before,after=T,backlink_keys=len(back),shards_changed=diff_shards)
    print(json.dumps(rep,ensure_ascii=False,indent=1))
    if a.report: json.dump(rep,open(a.report,'w'),ensure_ascii=False,indent=1)
if __name__=='__main__': main()
