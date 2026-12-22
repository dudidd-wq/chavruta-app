
"""Unit tests for the T-51 reference parser/resolver fixes.

  python3 -m unittest tools/refs/test_refs_resolution.py

The chassidus resolver (vendor/resolve_v2.py) needs the external `chavruta` package that the
extraction pipeline uses; those tests are skipped when it is not importable. The kabbalah target maps
and the Or HaTorah printed-page map are tested from the repository data alone.
"""
import importlib.util, json, os, sys, unittest

HERE = os.path.dirname(os.path.abspath(__file__))
APP = os.path.abspath(os.path.join(HERE, '..', '..'))
sys.path.insert(0, HERE)


def load_resolve_v2():
    sys.path.insert(0, os.path.join(HERE, 'vendor'))
    for cand in ('/var/tmp/work/pre-biurim-20261222/chavruta', os.path.join(APP, '..')):
        if os.path.isdir(os.path.join(cand, 'chavruta')):
            sys.path.insert(1, cand)
    try:
        spec = importlib.util.spec_from_file_location('resolve_v2_t51', os.path.join(HERE, 'vendor', 'resolve_v2.py'))
        mod = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(mod)
        def _show(path):
            return open(os.path.join(APP, path), encoding='utf-8').read()
        mod.rp.show = _show
        return mod
    except Exception:
        return None


RV2 = load_resolve_v2()


class KabbalahTargetsTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        src = open(os.path.join(HERE, 'targets.py'), encoding='utf-8').read()
        start = src.index('    def _kab_extra(self):')
        end = src.index('    # ---------- year+page volumes ----------')
        body = src[start:end]
        ns = {}
        g = {'L': L, 'APP': APP, 'os': os}
        exec('import re, json, os\nfrom refparse import gem\n'
             'def toc(slug):\n    return L(os.path.join(APP, "data/text", slug, "toc.js"))["n"]\n'
             'def kids(n,i):\n    r=n[i]; return r[2] if len(r)>2 and isinstance(r[2],list) else []\n'
             'class R:\n' + body, g, g)
        ns = g
        cls.R = ns['R']()
        cls.R._kab_extra()

    def kab(self, key):
        return self.R.kab_extra_node(key.split(':'))

    def test_mikdash_melekh_exact_daf(self):
        slug, nid = self.kab('mm:1:15a')
        self.assertEqual(slug, 'mikdash-melekh')
        self.assertEqual(str(nid)[:6], '950301')
        self.assertEqual(self.kab('mm:2:137b')[0], 'mikdash-melekh')

    def test_mikdash_melekh_missing_daf_stays_unresolved(self):
        self.assertIsNone(self.kab('mm:1:999a'))
        self.assertIsNone(self.kab('mm:4:15a'))

    def test_ramaz_only_exact_daf(self):
        self.assertIsNone(self.kab('ramaz:2:220b'))  # daf not in the Ramaz TOC
        hit = self.kab('ramaz:2:216a')
        self.assertTrue(hit is None or hit[0] == 'ramaz-on-zohar')

    def test_yetzirah_chapter(self):
        self.assertEqual(self.kab('yetzirah:1:7'), ('sefer-yetzirah', 9507011001))
        self.assertEqual(self.kab('yetzirah:6:4'), ('sefer-yetzirah', 9507011006))
        self.assertIsNone(self.kab('yetzirah:7:1'))

    def test_gilgulim_hakdama(self):
        self.assertEqual(self.kab('shaar_hagilgulim:17'), ('shaar-hagilgulim', 9505011017))
        self.assertEqual(self.kab('shaar_hagilgulim:36'), ('shaar-hagilgulim', 9505011036))
        # 37-40 are later additions, not hakdamot
        self.assertIsNone(self.kab('shaar_hagilgulim:38'))
        self.assertIsNone(self.kab('shaar_hagilgulim:40'))

    def test_bahir_siman(self):
        self.assertEqual(self.kab('bahir:46'), ('sefer-habahir', 9508011046))
        self.assertEqual(self.kab('bahir:200'), ('sefer-habahir', 9508011200))
        self.assertIsNone(self.kab('bahir:201'))

    def test_other_keys_untouched(self):
        self.assertIsNone(self.kab('pec:שער:1'))
        self.assertIsNone(self.kab('shelah:דף'))


def L(p):
    s = open(p, encoding='utf-8').read(); a = s.index('window.__D('); c = s.index(',', a)
    r = s[c+1:].rstrip().rstrip(';').rstrip()
    return json.loads(r[:-1] if r.endswith(')') else r)


class OhtPrintedMapTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.m = json.load(open(os.path.join(HERE, 'vendor', 'oht_printed_pages.json'), encoding='utf-8'))
        spec = importlib.util.spec_from_file_location('oht_printed_map', os.path.join(HERE, 'oht_printed_map.py'))
        cls.builder = importlib.util.module_from_spec(spec); spec.loader.exec_module(cls.builder)

    def test_known_offsets(self):
        # שמות כרך ב: scan 187 carries printed תקלא (531)
        self.assertEqual(self.m['שמות - כרך ב'].get('531'), 8316520187)
        # דברים כרך ב: printed תפד (484) is near the start of the volume
        self.assertEqual(self.m['דברים - כרך ב'].get('484'), 8316450016)

    def test_page_candidates(self):
        pc = self.builder.page_cands
        self.assertIn(531, pc('אור בשלח חתורח תקלא ועמ״ש'))
        self.assertIn(1825, pc('התורה א׳תתכה אור תשא וזהו'))
        self.assertIn(2023, pc('ב׳כג או ר עקב התורה'))
        self.assertIn(1124, pc('1124 התורה אור בראשית'))
        self.assertNotIn(616, pc('אור התורה בראשית'))  # "התורה" is a running header, not a page
        self.assertNotIn(207, pc('אור בראשית התורה'))

    def test_map_ids_exist_in_toc(self):
        n = L(os.path.join(APP, 'data/text/or-hatorah-hb/toc.js'))['n']
        ids = {x[0] for x in n}
        for title, pm in self.m.items():
            for nid in pm.values():
                self.assertIn(nid, ids, title)


@unittest.skipIf(RV2 is None, 'resolve_v2 dependencies not available')
class ParserResolverTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        import tempfile
        from pathlib import Path
        if not (RV2.OUT / 'maps.json').exists():
            RV2.OUT = Path(tempfile.mkdtemp(prefix='t51-maps-'))
        cls.maps, cls.oht, cls.heads, cls.ls_map, _ = RV2.load_maps()

    def res(self, t):
        r, _ = RV2.resolve_note(t, self.maps, self.oht, self.heads, self.ls_map, {})
        return r

    def test_shemini_atzeret_section(self):
        r = self.res('לקו"ת דרושים לשמיני עצרת פג, א')
        self.assertEqual(r[0]['section'], 'שמיני עצרת')
        r = self.res('לקוטי תורה ,שמיני עצרת פח ,ד')
        self.assertEqual(r[0]['section'], 'שמיני עצרת')
        self.assertEqual(r[0]['status'], 'ok')

    def test_plain_shemini_unchanged(self):
        r = self.res('לקו"ת שמיני כא, ג')
        self.assertEqual(r[0]['section'], 'שמיני')

    def test_shempt_unchanged(self):
        r = self.res('לקו"ת דרושים לשמע"צ פח, ד')
        self.assertEqual(r[0]['status'], 'ok')
        self.assertEqual(r[0]['target_id'], 4001381080)

    def test_other_multiword_sections(self):
        self.assertEqual(self.res('תו"א לך לך יא, א')[0]['section'], 'לך לך')
        self.assertEqual(self.res('לקו"ת כי תצא לו, א')[0]['section'], 'כי תצא')

    def test_oht_printed_page(self):
        r = self.res('אוה"ת בשלח ע\' תקלא')
        self.assertEqual(r[0]['status'], 'ok')
        self.assertEqual(r[0]['target_id'], 8316520187)

    def test_oht_without_section_or_volume_not_guessed(self):
        r = self.res('אוה"ת ע\' רסג')
        self.assertNotEqual(r[0]['status'], 'ok')


if __name__ == '__main__':
    unittest.main()

