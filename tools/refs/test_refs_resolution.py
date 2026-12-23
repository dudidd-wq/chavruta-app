
"""Reference parser and resolver tests using the repository's TOCs.

Run from the repository root with python -m unittest tools/refs/test_refs_resolution.py.
"""
import importlib.util
import json
import os
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

HERE = os.path.dirname(os.path.abspath(__file__))
APP = os.path.abspath(os.path.join(HERE, '..', '..'))
sys.path.insert(0, HERE)
os.environ.setdefault("CHAVRUTA_APP", APP)

from common import L
from extract import Ex
from refparse import parse_classical
from rv2 import R as RV2
from targeted_refresh import METHODS, STATUS, backfill_round2
from targets import Targets
from toc_targets import DiburHamatchil, toc


class KabbalahTargetsTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.R = Targets()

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


class OhtPrintedMapTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.m = json.loads(Path(HERE, 'vendor', 'oht_printed_pages.json').read_text(encoding='utf-8'))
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


class ParserResolverTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cache = TemporaryDirectory(prefix='refs-test-maps-')
        cls.addClassCleanup(cache.cleanup)
        cls.addClassCleanup(setattr, RV2, "OUT", RV2.OUT)
        RV2.OUT = Path(cache.name)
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

    def test_extraction_routes_classical_and_vendor_fallbacks(self):
        ex = Ex.__new__(Ex)
        ex.R = Targets()
        ex.maps, ex.oht, ex.heads, ex.ls_map = self.maps, self.oht, self.heads, self.ls_map
        note = 'סה״מ תרל״ג ח״א ע׳ כט. תניא אגרת כג. אוה״ת בלק ע׳ תתקצז.'
        refs, _ = ex.segment_refs(note, {}, 'note', None)
        destinations = {(r.get('ts'), r.get('tn')) for r in ex.pick(refs) if r['st'] == 'ok'}
        self.assertIn(('torat-shmuel', 2000600078), destinations)
        self.assertIn(('tanya', 3401310106), destinations)
        self.assertIn(('or-hatorah', 1801390435), destinations)


class Round2TargetsTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.targets = Targets()

    def check_target(self, key, slug, nid, toc_title, label=None):
        self.assertEqual(self.targets.resolve_key(key, label), (slug, nid))
        self.assertEqual(next(row[1] for row in toc(slug) if row[0] == nid), toc_title)

    def test_torat_shmuel_uses_printed_hebrew_page_and_part(self):
        self.check_target('shm:5633:1:p29', 'torat-shmuel', 2000600078, 'כט')
        self.check_target('shm:5635:2:p353', 'torat-shmuel', 2000500099, 'שנג')
        self.assertIsNone(self.targets.resolve_key('shm:5633:2:p29'))
        self.assertIsNone(self.targets.resolve_key('shm:5630::p29'))

    def test_rayatz_series_with_explicit_part(self):
        target = ('sefer-hamaamarim-rayatz-col', 9430221011)
        self.assertEqual(self.targets.resolve_key('shm:קונטרסים::2:p551'), target)
        self.assertEqual(self.targets.resolve_key('shm:קונטרסים ח"ב:::p551'), target)
        self.assertIsNone(self.targets.resolve_key('shm:קונטרסים ח"ב::1:p551'))
        self.assertIsNone(self.targets.resolve_key('shm:קונטרסים::2:p159'))
        self.assertIsNone(self.targets.resolve_key('shm:מלוקט::1:p101'))
        self.assertIsNone(self.targets.resolve_key('shm:במדבר::2:p129'))

    def test_year_collision_and_missing_scan_page_stay_unresolved(self):
        self.assertIsNone(self.targets.resolve_key('shm:5680::p25'))
        self.assertIsNone(self.targets.resolve_key('shm:5688::p146'))
        self.assertIsNone(self.targets.resolve_key('sh:5711::p149'))

    def test_sichot_print_pagination_and_missing_parts(self):
        self.check_target('sh:5751:2:p501', 'sefer-hasichos-5751-5752', 9370010051,
                          'ש״פ תזויע־מצווע , ו׳ אייר ו 50')
        self.check_target('sh:5751:1:p186', 'sefer-hasichos-5751-5752', 9370000201,
                          '86 ו ספר השיחות - היתנש״א')
        self.assertEqual(self.targets.resolve_key('sh:5752:1:p98'), ('sefer-hasichos-5751-5752', 9370020106))
        self.assertIsNone(self.targets.resolve_key('sh:5751:1:p501'))
        self.assertIsNone(self.targets.resolve_key('sh:5752:2:p483'))

    def test_torat_menachem_annual_part(self):
        self.check_target('tm:5748:2:p99', 'torat-menachem-5742-5752', 9200271111, '99')
        self.assertEqual(self.targets.tm_pages.early_volume(5713, 3), 9)
        self.assertIsNone(self.targets.resolve_key('tm:5748:8:p99'))
        self.assertIsNone(self.targets.resolve_key('tm:5748::p99'))

    def test_explicit_igrot_author_with_honorifics(self):
        cases = {
            'אג״ק כ״ק אדמו״ר מהרש״ב נ״ע ח״א ע׳ רנט': 'igrot:rashab:1:p259',
            'אג״ק כ״ק אדמו״ר (מהורש״ב) נ״ע ח״א ע׳ רנט': 'igrot:rashab:1:p259',
            'אג״ק כ״ק מו״ח אדמו״ר ח״ד עמ׳ 384': 'igrot:rayatz:4:p384',
            'אג״ק כ״ק אדמו״ר מהוריי״צ חט״ו ע׳ קסו': 'igrot:rayatz:15:p166',
            'אג״ק כ״ק אדמו״ר שליט״א ח״ב עמ׳ פ': 'igrot:rebbe:2:p80',
            'אג״ק כרך ל אגרת יא׳שא': 'igrot:?:30:letter11301',
            'אג״ק כ״ק אדמו״ר ח״ו ע׳ רכח': 'igrot:?:6:p228',
            'אג״ק נ״ע ח״ו ע׳ רכח': 'igrot:?:6:p228',
        }
        for citation, key in cases.items():
            with self.subTest(citation=citation):
                self.assertIn(key, [r['key'] for r in parse_classical(citation, 'rebbe')])
        self.assertFalse(any(r['type'] == 'igrot' for r in parse_classical('אגה״ק פרק ג')))

    def test_igrot_exact_letters_and_author_ranges(self):
        self.check_target('igrot:tzemach-tzedek:1:letter9', 'igrot-tzemach-tzedek', 6702230016, 'אגרת ט')
        self.check_target('igrot:?:30:letter11301', 'igrot-rebbe', 9133011301, 'יא׳שא')
        self.check_target('igrot:rayatz:4:letter1000', 'igrot-rayatz', 9100401000, 'א׳')
        self.assertIsNone(self.targets.resolve_key('igrot:?:2:letter1'))
        self.assertIsNone(self.targets.resolve_key('igrot:?:18:p283'))
        self.assertIsNone(self.targets.resolve_key('igrot:?:6:p228'))
        self.assertIsNone(self.targets.resolve_key('igrot:rayatz:30:letter11301'))
        self.assertEqual(parse_classical('אג״ק שבספר זה אגרת ט', src_slug='igrot-rayatz')[0]['key'],
                         'igrot:rayatz::letter9')
        self.assertEqual(parse_classical('אג״ק שבספר זה אגרת ט', src_slug='likkutei-sichot')[0]['key'],
                         'igrot:?::letter9')

    def test_igrot_page_requires_printed_page_evidence(self):
        nodes = [[1, 'אגרות קודש', [1]], [2, 'כרך יח', [2, 3]],
                 [3, 'עמ׳ 283', 0], [4, 'רפד', 0]]
        resolver = Targets.__new__(Targets)
        with patch('targets.toc', side_effect=lambda slug: nodes if slug == 'igrot-rebbe' else [[1, '', []]]):
            resolver._igrot()
        self.assertEqual(resolver.igrot_page('?', 18, 283), ('igrot-rebbe', 3))
        self.assertIsNone(resolver.igrot_page('?', 18, 284))
        self.assertEqual(resolver.igrot_letter('?', 18, 284), ('igrot-rebbe', 4))

    def test_series_parser_keeps_part_and_thousands(self):
        for text, key in (
            ('סה״מ במדבר ח״ב ס״ע קכט', 'shm:במדבר::2:p129'),
            ('סה״מ קונטרסים ח״ב ע׳ תקנא', 'shm:קונטרסים::2:p551'),
            ('סה״ש תנש״א חלק ב עמ׳ 501', 'sh:5751:2:p501'),
            ('תורת מנחם – התוועדויות תשמ״ח ח״ב עמוד צט', 'tm:5748:2:p99'),
            ('תו״מ תשמ״ח ח״ג ע׳ א׳קב', 'tm:5748:3:p1102'),
        ):
            with self.subTest(text=text):
                self.assertIn(key, [r['key'] for r in parse_classical(text)])
        self.assertFalse(parse_classical('סה״ש ח״ב ע׳ 501'))
        self.assertFalse(parse_classical('סה״מ תרל״ג ח״א ע׳ דברים'))

    def test_gate_chapter_crosswalk_and_bounds(self):
        self.check_target('pec:שער הקריאת שמע:15', 'pri-etz-chaim', 9512010100, 'פרק טו')
        self.check_target('pec:שער חג המצות:1', 'pri-etz-chaim', 9512010236, 'פרק א')
        self.check_target('reshit_chochmah:שער האהבה:6', 'reshit-chochmah', 9519010095, 'פרק ו')
        self.assertIsNone(self.targets.resolve_key('pec:שער הלולב:9'))
        self.assertIsNone(self.targets.resolve_key('reshit_chochmah:שער היראה:16'))

    def test_kabbalah_structural_starts_and_unmapped_editions(self):
        self.check_target('shaar_hapesukim:ויחי', 'shaar-hapesukim', 9516010605, 'paragraph א')
        self.check_target('shaar_maamarei_rashbi:פירוש ספרא דצניעותא', 'shaar-maamarei-rashbi', 9517010262, 'פרק א')
        self.check_target('shaar_maamarei_razal:פרקי אבות', 'shaar-maamarei-razal', 9518010079, 'פסקה א')
        self.check_target('shelah:תולדות אדם, שער הגדול', 'shenei-luchot-haberit', 9513010627, 'פסקה א')
        for key in ('shelah:דף סט, א', 'zh:34ג', 'ec:שער הכללים פ8',
                    'shaar_hakavanot:דרוש ט', 'shaar_maamarei_rashbi:ויחי', 'ramaz:2:220b', 'mm:3:286b'):
            with self.subTest(key=key):
                self.assertIsNone(self.targets.resolve_key(key))

    def test_or_hatorah_printed_aliases_and_conflicts(self):
        self.check_target('oht:בשלח:p531', 'or-hatorah-hb', 8316520187, 'עמ׳ 187')
        self.check_target('oht:בלק:p997', 'or-hatorah', 1801390435, 'תתקצז')
        for key in ('oht:145,2', 'oht:וישלח:231,2:p49', 'oht:סוכות:p1756', 'oht:1:p531',
                    'oht:1:בשלח:p531', 'oht:ואתחנן:p65'):
            self.assertIsNone(self.targets.resolve_key(key))

    def test_exact_folios_respect_sections_and_volumes(self):
        self.check_target('lt:דברים:42,2', 'likkutei-torah', 4001380886, 'מב ב')
        self.check_target('lt:דברים:62,2', 'likkutei-torah', 4001380968, 'סב ב')
        self.assertEqual(self.targets.resolve_key('to:לך:11,1'), ('torah-or', 3901370048))
        self.check_target('to:שמות:53,3', 'torah-or', 3901370239, 'הג,ג')
        self.check_target('tc:2:ויקהל:409,1', 'torat-chaim', 2300550758, 'תט, א')
        for key in ('lt:32,2', 'lt:ראה:32,2', 'tc:משפטים:409,1', 'tc:1:ויקהל:409,1', 'to:2:צו:112,1'):
            self.assertIsNone(self.targets.resolve_key(key))

    def test_ls_canonical_page_or_explicit_volume_only(self):
        self.check_target('ls:5:p100', 'likkutei-sichot', 1300051112, 'עמ׳ 100')
        self.check_target('ls:24', 'likkutei-sichot', 1300240000, 'כרך כד', 'לקו״ש חכ״ד בתחילתו')
        self.assertIsNone(self.targets.resolve_key('ls:5:p172'))
        self.assertIsNone(self.targets.resolve_key('ls:24', 'לקו״ש חכ״ד ע׳'))
        self.assertIsNone(self.targets.resolve_key('ls:24', 'לקו״ש שם'))

    def test_tanya_uses_explicit_chapter_or_letter(self):
        self.check_target('tanya:6:פסח', 'tanya', 3401310106, 'פרק כג', 'תניא אגרת כג')
        self.check_target('tanya:9:ויקרא', 'tanya', 3401310107, 'פרק כד', 'תניא אגרת כד')
        self.assertIsNone(self.targets.resolve_key('tanya:שמות', 'תניא שפעמים היתה מושלת'))
        self.assertIsNone(self.targets.resolve_key('tanya:6:פסח'))

    def test_dh_word_prefix_requires_unique_heading_and_year(self):
        index = DiburHamatchil()
        index.add('בס״ד. מאמר ד״ה להבין ענין קריאת שמע', 5700, (1,))
        index.add('להבין עניין קריאת התורה', 5701, (2,))
        self.assertEqual(index.lookup('להבין עניין קריאת', 5700), ((1,), 1))
        self.assertEqual(index.lookup('להבין עניין קריאת', None), (None, 0))
        self.assertEqual(index.lookup('להבין ענין קריאת שמ', 5700), (None, 0))
        index.add('להבין ענין קריאת התורה', 5700, (3,))
        self.assertEqual(index.lookup('להבין עניין קריאת', 5700), (None, 2))
        self.assertEqual(index.lookup('להבין עניין קריאת שמע', 5700), ((1,), 1))
        self.assertIsNone(self.targets.resolve_key('dh:באתי לגני'))
        self.check_target('dh:וכל העם רואים:5655', 'maamarei-rashab', 9100120039, 'וכל העם רואים')
        self.assertIsNone(self.targets.resolve_key('dh:וכל העם רואים:5646'))

    def test_backfill_is_idempotent_and_preserves_existing_links(self):
        def row(key, label, status='canonical', slug=None, node=0, unit=-1):
            return [42, -1, '1', '', 0, 5, 0, key, 3, METHODS.index('regex'),
                    STATUS.index(status), slug, node, unit, label, '']

        eligible = row('shm:5633:1:p29', 'סה״מ תרל״ג ח״א ע׳ כט')
        existing = row('shm:5633:1:p29', 'סה״מ תרל״ג ח״א ע׳ כט', 'ok', 'other', 43)
        external = row('pec:שער השבת:12', 'פע״ח שער השבת פי״ב')
        external[15] = 'Pri Etz Chaim, Gate of the Sabbath 12'
        rows = {'likkutei-sichot': [('c000', r) for r in (eligible, existing, external)]}
        before, external_before = existing.copy(), external.copy()
        self.assertEqual(backfill_round2(rows, self.targets), ({'likkutei-sichot'}, {'shm': 1}))
        self.assertEqual(eligible[10:13], [STATUS.index('ok'), 'torat-shmuel', 2000600078])
        self.assertEqual(existing, before)
        self.assertEqual(external, external_before)
        self.assertEqual(backfill_round2(rows, self.targets), (set(), {}))


if __name__ == '__main__':
    unittest.main()

