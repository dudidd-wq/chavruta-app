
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
from refparse import igrot_headers, parse_classical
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
        self.check_target('shaar_maamarei_rashbi:ויחי', 'shaar-maamarei-rashbi', 9517010189, 'פסקה א')
        self.check_target('shaar_maamarei_razal:פרקי אבות', 'shaar-maamarei-razal', 9518010079, 'פסקה א')
        self.check_target('shelah:תולדות אדם, שער הגדול', 'shenei-luchot-haberit', 9513010627, 'פסקה א')
        for key in ('shelah:דף סט, א', 'zh:34ג', 'ec:שער הכללים פ8',
                    'shaar_hakavanot:דרוש ט', 'shaar_maamarei_rashbi:וישב', 'ramaz:2:220b', 'mm:3:286b'):
            with self.subTest(key=key):
                self.assertIsNone(self.targets.resolve_key(key))

    def test_or_hatorah_printed_aliases_and_conflicts(self):
        self.check_target('oht:בשלח:p531', 'or-hatorah-hb', 8316520187, 'עמ׳ 187')
        self.check_target('oht:בלק:p997', 'or-hatorah', 1801390435, 'תתקצז')
        self.check_target('oht:סוכות:p1756', 'or-hatorah-hb', 8316610127, 'עמ׳ 127')
        for key in ('oht:145,2', 'oht:וישלח:231,2:p49', 'oht:סוכות:p1775', 'oht:שמע"צ:p1756',
                    'oht:1:p531', 'oht:1:בשלח:p531', 'oht:ואתחנן:p65'):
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

    def test_author_abbreviation_before_year_and_split_volume(self):
        self.check_target('shm:5564::p106', 'maamarei-admur-hazaken-col', 9410051113, '106')
        self.check_target('shm:5563:2:p500', 'maamarei-admur-hazaken-col', 9410031026, '500')
        # In part I the TOC lists scan ordinals. The printed headers are offset.
        self.check_target('shm:5563:1:p100', 'maamarei-admur-hazaken-col', 9410041106, '106')
        self.check_target('shm:5563:1:p260', 'maamarei-admur-hazaken-col', 9410041264, '264')
        for key in ('shm:5563:2:p100', 'shm:5563:1:p248', 'shm:5564::p1', 'shm:5564:2:p106'):
            self.assertIsNone(self.targets.resolve_key(key), key)

    def test_abbreviated_rashab_years_respect_dividers(self):
        self.check_target('shm:5661::p191', 'maamarei-rashab', 9100291232, '191')
        self.check_target('shm:5662::p229', 'maamarei-rashab', 9100291270, '229')
        for key in ('shm:5662::p191', 'shm:5661::p229', 'shm:5662::p249', 'shm:5662::p223'):
            self.assertIsNone(self.targets.resolve_key(key), key)

    def test_dated_openings_require_year_and_matching_text(self):
        for key, target in (
            ('dh:באתי לגני:5710', ('sefer-hamaamarim-rayatz-col', 9430181115)),
            ('dh:אחרי מות:5649', ('maamarei-rashab', 9100031002)),
            ('dh:ענין הגשת יהודה ליוסף:5629', ('torat-shmuel', 2000570068)),
        ):
            self.assertEqual(self.targets.resolve_key(key), target)
            self.assertIsNone(self.targets.resolve_key(key.rsplit(':', 1)[0]))
        self.assertIsNone(self.targets.resolve_key('dh:אחרי מות:5646'))

    def test_igrot_ocr_page_headers_are_not_letter_numbers(self):
        text = 'א׳מד\n\nשפד\n\nא\n\nגרות ־ קודש ) א׳מד (\n\nמכתב'
        self.assertEqual(list(igrot_headers(text)), [(1, 384)])
        self.assertEqual(list(igrot_headers('שפד\nאגרות־קודש\nמכתב')), [])
        self.assertEqual(list(igrot_headers('א׳מד\nשפד\nתוכן המכתב')), [])
        self.check_target('igrot:rayatz:4:p384', 'igrot-rayatz', 9100401044, 'א׳מד')
        self.check_target('igrot:rayatz:3:p326', 'igrot-rayatz', 9100300767, 'תשסז')
        for key in ('igrot:?:4:p384', 'igrot:rayatz::p384', 'igrot:rebbe:4:p384',
                    'igrot:rayatz:4:p380'):
            self.assertIsNone(self.targets.resolve_key(key), key)

    def test_igrot_continuous_number_disambiguates_only_outside_other_ranges(self):
        self.check_target('igrot:?:5:letter1124', 'igrot-rashab', 9110501124, 'א׳קכד')
        for key in ('igrot:?:5:letter1300', 'igrot:?::letter1124', 'igrot:rayatz:5:letter1124'):
            self.assertIsNone(self.targets.resolve_key(key), key)

    def test_ls_continuous_pagination_and_divider_gaps(self):
        self.check_target('ls:2:p357', 'likkutei-sichot', 1300021082, 'עמ׳ 82')
        self.check_target('ls:3:p782', 'likkutei-sichot', 1300031046, 'עמ׳ 46')
        self.check_target('ls:3:p907', 'likkutei-sichot', 1300031169, 'עמ׳ 169')
        self.check_target('ls:4:p1087', 'likkutei-sichot', 1300041089, 'עמ׳ 89')
        self.check_target('ls:4:p1175', 'likkutei-sichot', 1300041175, 'עמ׳ 175')
        for key in ('ls:3:p842', 'ls:3:p938', 'ls:4:p1174', 'ls:2:p356'):
            self.assertIsNone(self.targets.resolve_key(key), key)

    def test_explicit_sichot_volumes_only(self):
        self.check_target('ls:11', 'likkutei-sichot', 1300110000, 'כרך יא', 'לקו"ש חי"א בתחלתו')
        self.check_target('sk:5734:2', 'torat-menachem-sk-5734-5741', 9480020000, 'חלק ב׳',
                          'שיחות קודש תשל״ד ח״ב')
        for key, label in (('sk:5734:1', 'שיחות קודש תשל"ד ח"ב'),
                           ('sk:5734:2', 'שיחות קודש תשל"ד ח"ב ע׳'),
                           ('sk:5737:2', 'שיחות קודש תשל"ז ח"ב'),
                           ('ls:11', 'לקו"ש חי"א ע׳')):
            self.assertIsNone(self.targets.resolve_key(key, label))

    def test_bereshit_folios_require_volume_section_and_side_agreement(self):
        self.check_target('oht:בראשית:33,2', 'or-hatorah-hb', 8316500076, 'עמ׳ 76')
        self.check_target('oht:ויחי:385,2', 'or-hatorah-hb', 8316270324, 'עמ׳ 324')
        self.check_target('oht:6:בראשית:1026,2', 'or-hatorah-hb', 8316530020, 'עמ׳ 20')
        self.check_target('oht:בראשית:4,2:p2', 'or-hatorah-hb', 8316500018, 'עמ׳ 18',
                          'אוה"ת בראשית ד, סע"ב ואילך')
        for key in ('oht:2:בראשית:33,2', 'oht:ויחי:33,2', 'oht:33,2', 'oht:בראשית:33,3',
                    'oht:בראשית:4,2:p2', 'oht:6:בראשית:1080,1'):
            self.assertIsNone(self.targets.resolve_key(key), key)

    def test_named_kabbalah_loci_and_ambiguous_numbers(self):
        self.check_target('pec:שער ר״ח חנוכה ופורים:6', 'pri-etz-chaim', 9512010229, 'פרק ו')
        self.check_target('pec:שער הסליחות:8', 'pri-etz-chaim', 9512010153, 'פרק ח')
        self.check_target('shaar_hakavanot:דרושי ראש השנה', 'shaar-hakavanot', 9515271044, 'פרק א')
        self.check_target("shelah:מס' שבועות שלו", 'shenei-luchot-haberit', 9513013892, 'פסקה א')
        for key in ('shaar_hakavanot:דרוש יב', 'pec:שער הסליחות:12', "shelah:מס' שבועות קצא"):
            self.assertIsNone(self.targets.resolve_key(key), key)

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


class CanonTargetsTest(unittest.TestCase):
    """Phase 1: canonical keys resolve to internal chitas-reader targets, exactly, with no external URL."""

    @classmethod
    def setUpClass(cls):
        from canon_targets import CanonTargets
        cls.C = CanonTargets()

    def rid(self, key):
        hit = self.C.resolve(key)
        return hit.id if hit else None

    def test_tanakh_torah_nach_tehillim(self):
        self.assertEqual(self.rid('tanakh:Genesis:1:1'), 'chitas:torah/Genesis/1#1')
        self.assertEqual(self.rid('tanakh:Deuteronomy:34:12'), 'chitas:torah/Deuteronomy/34#12')
        self.assertEqual(self.rid('tanakh:I Samuel:2:3'), 'chitas:nach/I Samuel/2#3')
        self.assertEqual(self.rid('tanakh:Song of Songs:1:2'), 'chitas:nach/Song of Songs/1#2')
        self.assertEqual(self.rid('tanakh:Psalms:119:176'), 'chitas:tehillim/119#176')
        self.assertEqual(self.rid('tanakh:Isaiah:40'), 'chitas:nach/Isaiah/40')

    def test_tanakh_locus_must_exist(self):
        for key in ('tanakh:Genesis:1:32', 'tanakh:Genesis:51:1', 'tanakh:Psalms:151:1', 'tanakh:Psalms:119:177',
                    'tanakh:Judges:17:15', 'tanakh:Exodus:20:24', 'tanakh:Genesis:0:1', 'tanakh:Genesis:01:1',
                    'tanakh:Genesis:1:1:1', 'tanakh:Genesis', 'tanakh:Genesis:', 'tanakh:Gen:1:1', 'tanakh:Genesis:1a:1'):
            self.assertIsNone(self.C.resolve(key), key)

    def test_bavli_amud(self):
        self.assertEqual(self.rid('shas:Yoma:76a'), 'chitas:bavli/Yoma/76a')
        self.assertEqual(self.rid('shas:Bava Batra:2a'), 'chitas:bavli/Bava Batra/2a')
        self.assertEqual(self.rid('shas:Berakhot:64a'), 'chitas:bavli/Berakhot/64a')
        for key in ('shas:Berakhot:64b', 'shas:Berakhot:1a', 'shas:Yoma:76', 'shas:Yoma:76a:1', 'shas:Avot:2a', 'shas:Yoma'):
            self.assertIsNone(self.C.resolve(key), key)

    def test_mishnah_chapter_and_mishnah(self):
        self.assertEqual(self.rid('mishna:Avot:5:1'), 'chitas:mishnah/Avot/5#1')
        self.assertEqual(self.rid('mishna:Avot:1'), 'chitas:mishnah/Avot/1')
        self.assertEqual(self.rid("mishna:Ta'anit:1:1"), 'chitas:mishnah/Taanit/1#1')
        self.assertEqual(self.rid('mishna:Avot:6:11'), 'chitas:mishnah/Avot/6#11')
        for key in ('mishna:Avot:6:12', 'mishna:Avot:7', 'mishna:Rosh Hashanah:8:2', 'mishna:Avot:1:200', 'mishna:Nowhere:1:1'):
            self.assertIsNone(self.C.resolve(key), key)

    def test_yerushalmi_halacha_to_page(self):
        # page 7 is "1:1:36-2:8": halacha 1:2 begins there, not on page 8 where its "ref" starts
        self.assertEqual(self.rid('yerushalmi:Berakhot:1:1'), 'chitas:yerushalmi/Berakhot/1#1:1')
        self.assertEqual(self.rid('yerushalmi:Berakhot:1:2'), 'chitas:yerushalmi/Berakhot/7#1:2')
        self.assertEqual(self.rid('yerushalmi:Berakhot:2'), 'chitas:yerushalmi/Berakhot/12#2')
        self.assertEqual(self.rid('yerushalmi:Rosh Hashanah:1:3').split('#')[1], '1:3')

    def test_yerushalmi_other_edition_not_guessed(self):
        for key in ('yerushalmi:Shabbat:15:3',      # Vilna numbering; this edition's chapter 15 has 2 halachot
                    'yerushalmi:Shekalim:6a', 'yerushalmi:Sanhedrin:10a',   # daf/amud of another printing
                    'yerushalmi:Berakhot:12', 'yerushalmi:Zevachim:1:1', 'yerushalmi:Berakhot:1:0'):
            self.assertIsNone(self.C.resolve(key), key)

    def test_rambam_names_abbreviations_and_bounds(self):
        self.assertEqual(self.rid('rambam:תשובה:3:4'), 'chitas:rambam/Repentance/3#4')
        self.assertEqual(self.rid('rambam:הלכות תשובה:3:4'), 'chitas:rambam/Repentance/3#4')
        self.assertEqual(self.rid('rambam:מלכים:11'), 'chitas:rambam/Kings_and_Wars/11')
        self.assertEqual(self.rid('rambam:יסוה"ת:1:1'), 'chitas:rambam/Foundations_of_the_Torah/1#1')
        self.assertEqual(self.rid('rambam:יסוה״ת:1:1'), 'chitas:rambam/Foundations_of_the_Torah/1#1')
        self.assertEqual(self.rid('rambam:דיעות:3'), 'chitas:rambam/Human_Dispositions/3')
        self.assertEqual(self.rid('rambam:תפלה:1:1'), 'chitas:rambam/Prayer_and_the_Priestly_Blessing/1#1')
        self.assertEqual(self.rid('rambam:גזלה ואבדה:1:1'), self.rid('rambam:גזילה ואבידה:1:1'))
        self.assertEqual(self.rid('rambam:קידוה"ח:1:1'), 'chitas:rambam/Sanctification_of_the_New_Month/1#1')
        self.assertEqual(self.rid('rambam:תשובה להרמב"ם:7:5'), 'chitas:rambam/Repentance/7#5')
        self.assertEqual(self.rid('rambam:מעשר שני ונטע רבעי:1:1'),
                         "chitas:rambam/Second_Tithes_and_Fourth_Year_s_Fruit/1#1")
        self.assertIsNone(self.C.resolve('rambam:תשובה:3:15'))
        self.assertIsNone(self.C.resolve('rambam:תשובה:11'))

    def test_rambam_non_mishneh_torah_names_stay_unresolved(self):
        for key in ('rambam:ת"ת לאדמוה"ז:1:1', 'rambam:ת"ת לאדה"ז:1', 'rambam:נדה לרמב"ן:1:1', 'rambam:נדה:1:1',
                    'rambam:גיטין:1:1', 'rambam:יוהכ"פ:1:1', 'rambam:גירושיו:1:1', 'rambam:מ"ע:1'):
            self.assertIsNone(self.C.resolve(key), key)

    def test_alias_table_is_unambiguous(self):
        from canon_targets import RAMBAM_ALIASES, rambam_norm
        self.assertEqual(self.C.collisions, {})
        self.assertTrue(set(RAMBAM_ALIASES) <= set(self.C.ix['rambam']))
        self.assertEqual(rambam_norm('הל\' תפילה'), rambam_norm('תפלה'))

    def test_other_types_not_in_canon(self):
        for key in ('midrash:Kohelet Rabbah:1:4', 'midrash:Yalkut Shimoni on Torah:41:2', 'sa-admur:Orach Chaim:1:1',
                    'zohar:1:15a', '', None, 5, 'tanakh'):
            self.assertIsNone(self.C.resolve(key), key)

    def test_phase2_midrash_tosefta_halacha(self):
        self.assertEqual(self.rid('midrash:Bereshit Rabbah:1:4'), 'canon:bereshit-rabbah/1#4')
        self.assertEqual(self.rid('midrash:Shemot Rabbah:12:3'), 'canon:shemot-rabbah/12#3')
        self.assertEqual(self.rid('midrash:Vayikra Rabbah:13:3'), 'canon:vayikra-rabbah/13#3')
        self.assertEqual(self.rid('midrash:Devarim Rabbah:7:8'), 'canon:devarim-rabbah/7#8')
        self.assertEqual(self.rid('midrash:Shir HaShirim Rabbah:1:4'), 'canon:shir-hashirim-rabbah/1/4')
        self.assertEqual(self.rid('midrash:Shir HaShirim Rabbah:1'), 'canon:shir-hashirim-rabbah/1/1')
        self.assertEqual(self.rid('midrash:Eichah Rabbah:1:51'), 'canon:eichah-rabbah/1#51')
        self.assertEqual(self.rid('midrash:Eikhah Rabbah:1:33'), 'canon:eichah-rabbah/1#33')
        self.assertEqual(self.rid('midrash:Ruth Rabbah:2:3'), 'canon:ruth-rabbah/2#3')
        self.assertEqual(self.rid('midrash:Esther Rabbah:6:2'), 'canon:esther-rabbah/6#2')
        self.assertEqual(self.rid('midrash:Tanchuma:נשא:16'), 'canon:midrash-tanchuma/Nasso/16')
        self.assertEqual(self.rid('midrash:Tanchuma:בחוקותי:3'), 'canon:midrash-tanchuma/Bechukotai/3')
        self.assertEqual(self.rid('midrash:Midrash Tanchuma, Beshalach:20:2'), 'canon:midrash-tanchuma/Beshalach/20#2')
        self.assertEqual(self.rid('midrash:Pirkei DeRabbi Eliezer:3'), 'canon:pirkei-derabbi-eliezer/3')
        self.assertEqual(self.rid('midrash:Midrash Tehillim:1:9'), 'canon:midrash-tehillim/1#9')
        self.assertEqual(self.rid('midrash:Midrash Aggadah, Genesis:3:12'), 'canon:midrash-aggadah/Genesis/3/12')
        self.assertEqual(self.rid('midrash:Midrash Tannaim on Deuteronomy:16:19'), 'canon:midrash-tannaim/16/19')
        self.assertEqual(self.rid('midrash:Otzar Midrashim, Sefer HaBahir ("The Book of Brightness"):5'),
                         'canon:otzar-midrashim/Sefer HaBahir ("The Book of Brightness")#5')
        self.assertEqual(self.rid('tosefta:Sotah:4'), 'canon:tosefta-sotah/4')
        self.assertEqual(self.rid('tosefta:Berakhot:1:1'), 'canon:tosefta-berakhot/1#1')
        self.assertEqual(self.rid("tosefta:Ta'anit:1:1"), 'canon:tosefta-taanit/1#1')
        self.assertEqual(self.rid('tosefta:Oktzin:1:4'), 'canon:tosefta-oktzin/1#4')
        self.assertEqual(self.rid('sa:Orach Chaim:1:1'), 'canon:sa-orach-chaim/1#1')
        self.assertEqual(self.rid('sa:Yoreh Deah:169'), 'canon:sa-yoreh-deah/168')
        self.assertEqual(self.rid('sa:Choshen Mishpat:25:2'), 'canon:sa-choshen-mishpat/25#2')
        self.assertEqual(self.rid('sa:Even HaEzer:2:7'), 'canon:sa-even-haezer/2#7')

    def test_phase2_empty_sections_oob_and_ambiguous_stay_unresolved(self):
        # Empty Wikisource chapters/slots, out-of-bounds chapters/seifim, contextual Tanchuma, combined siman seif
        for key in (
            'midrash:Bamidbar Rabbah:13:2',      # empty Wikisource slot inside chapter 13
            'midrash:Bereshit Rabbah:62',        # chapter 62 empty on Wikisource
            'midrash:Devarim Rabbah:13:6',       # Devarim Rabbah has only 11 chapters
            'midrash:Esther Rabbah:9',           # chapter 9 empty on Wikisource
            'midrash:Shir HaShirim Rabbah:1:65', # Sefaria 2-level continuous para, not ch:verse
            'midrash:Tanchuma:פרשתנו:5',         # contextual parsha
            'midrash:Tanchuma:שם:3',             # contextual
            'midrash:Tanchuma:באבער יתרו:9',     # Tanchuma Buber edition
            'sa:Orach Chaim:156:3',              # Mechaber siman 156 has only 1 seif
            'sa:Yoreh Deah:1:100',               # misparsed ס"ק
            'sa:Yoreh Deah:169:2',               # combined 168-169 alias applies only without seif
            'sa:Even HaEzer:263',                # out of bounds
            'tosefta:Negaim:99:1',
        ):
            self.assertIsNone(self.C.resolve(key), key)
        # Row-level edition/ambiguity guards
        self.assertFalse(self.C.row_eligible('midrash:Tanchuma:יתרו:9', 'regex', 'תנחומא (באבער) יתרו ט', ''))
        self.assertTrue(self.C.row_eligible('midrash:Tanchuma:יתרו:9', 'regex', 'תנחומא יתרו ט', ''))
        self.assertFalse(self.C.row_eligible('midrash:Tanna DeVei Eliyahu:19', 'regex', 'תנא דבי אליהו זוטא פי"ט', ''))
        self.assertFalse(self.C.row_eligible('midrash:Tanna DeVei Eliyahu:19', 'regex', 'תדב"א פי"ט', ''))
        self.assertTrue(self.C.row_eligible('midrash:Tanna DeVei Eliyahu:19', 'regex', 'תנא דבי אליהו רבה פי"ט', ''))
        self.assertTrue(self.C.row_eligible('midrash:Tanna DeVei Eliyahu:27', 'regex', 'תדב"א פכ"ז', ''))
        self.assertFalse(self.C.row_eligible('midrash:Shir HaShirim Rabbah:5:2', 'sefaria', 'שיר השירים רבה ה׳:ב׳', 'Shir_HaShirim_Rabbah.5.2'))
        self.assertTrue(self.C.row_eligible('midrash:Shir HaShirim Rabbah:2:8', 'sefaria', 'שיר השירים רבה ב׳:ח׳:ב׳', 'Shir_HaShirim_Rabbah.2.8.2'))

    def test_no_external_urls(self):
        from canon_targets import canon_href
        src = Path(HERE, 'canon_targets.py').read_text(encoding='utf-8').lower()
        self.assertNotIn('sefaria.org', src)
        self.assertNotIn('http', src)
        for key in ('tanakh:Genesis:1:1', 'shas:Yoma:76a', 'mishna:Avot:5:1', 'yerushalmi:Peah:1:1', 'rambam:תשובה:3:4'):
            hit = self.C.resolve(key)
            self.assertTrue(hit.id.startswith('chitas:'), key)
            self.assertNotIn('//', hit.id)
        canon = json.loads(Path(APP, 'data', 'data-sources.json').read_text(encoding='utf-8'))['canon']
        self.assertTrue(canon['base'].startswith('https://dudidd-wq.github.io/'))
        self.assertEqual(canon_href('chitas:nach/I Samuel/2#3', canon['base'], canon['route']),
                         'https://dudidd-wq.github.io/chitas-reader/#/lib/nach/I%20Samuel/2')
        self.assertEqual(canon_href('chitas:rambam/Kings_and_Wars/11#4', canon['base'], canon['route']),
                         'https://dudidd-wq.github.io/chitas-reader/#/lib/rambam/Kings_and_Wars/11')
        self.assertIsNone(canon_href('https://www.sefaria.org/Genesis.1.1', canon['base']))
        self.assertIsNone(canon_href('chitas:../x', canon['base']))
        self.assertEqual(canon_href('canon:bereshit-rabbah/1#4', canon['base']), '#/canon/bereshit-rabbah/1?seg=4')
        self.assertEqual(canon_href('canon:midrash-tanchuma/Ki Tisa/12', canon['base']), '#/canon/midrash-tanchuma/Ki%20Tisa/12')
        self.assertIsNone(canon_href('canon:../x/1', canon['base']))
        self.assertIsNone(canon_href('canon:bereshit-rabbah/1#0', canon['base']))

    def test_apply_canon_on_packed_rows(self):
        import targeted_refresh as TR
        ok, can, amb = STATUS.index('ok'), STATUS.index('canonical'), STATUS.index('ambiguous')
        row = lambda key, st, ts=None, tn=0, tu=-1, lbl='x', m=3, sef='': [1, -1, '', '', 0, 0, 0, key, 2, m, st, ts, tn, tu, lbl, sef]
        rows = {'s': [('c000', row('tanakh:Genesis:1:1', can)), ('c000', row('tanakh:Genesis:1:40', can)),
                      ('c000', row('rambam:תשובה:3:4', amb)), ('c000', row('rambam:ת"ת לאדה"ז:1', can)),
                      ('c000', row('shas:Yoma:76a', ok, 'tanya', 3401310012, 5)),
                      ('c000', row('midrash:Tanchuma:נשא:16', can, lbl='תנחומא נשא טז')),
                      ('c000', row('midrash:Tanchuma:נשא:16', can, lbl='תנחומא (באבער) נשא טז')),
                      ('c000', row('midrash:Bamidbar Rabbah:13:2', can)),
                      ('c000', row('sa:Orach Chaim:1:1', can)),
                      ('c001', row('midrash:Kohelet Rabbah:1:4', can))],
                'u': [('c000', row('zohar:1:15a', can))]}
        changed, by_type, prev = TR.apply_canon(rows)
        self.assertEqual(changed, {'s'})
        self.assertEqual(dict(by_type), {'tanakh': 1, 'rambam': 1, 'midrash': 1, 'halacha': 1})
        self.assertEqual(dict(prev), {'canonical': 3, 'ambiguous': 1})
        st = [r[10] for _, r in rows['s']]
        self.assertEqual(st, [ok, can, ok, can, ok, ok, can, can, ok, can])
        self.assertEqual(rows['s'][4][1][11:14], ['tanya', 3401310012, 5], 'reader node rows are untouched')
        self.assertEqual(TR.apply_canon(rows)[0], set(), 'idempotent')
        c, _ = TR.summarize(rows['s'])
        self.assertEqual((c['refs'], c['to_canon'], c['to_node'], c['resolved'], c['st_ok']), (10, 4, 1, 5, 5))
        SL = {'s': 0, 'tanya': 1}
        obj = TR.chunk_obj('s', 'c000', [r for ch, r in rows['s'] if ch == 'c000'], SL)
        self.assertEqual(obj['canon'], ['chitas:torah/Genesis/1#1', '', 'chitas:rambam/Repentance/3#4', '',
                                        'chitas:bavli/Yoma/76a', 'canon:midrash-tanchuma/Nasso/16', '',
                                        'canon:sa-orach-chaim/1#1'])
        self.assertEqual(len(obj['canon']), len(obj['keys']))
        self.assertEqual(obj['rows'][4][11], 1)
        self.assertNotIn('canon', TR.chunk_obj('s', 'c001', [rows['s'][9][1]], SL), 'no canon list without targets')
        self.assertNotIn('http', json.dumps(obj))

    def test_targets_delegates(self):
        self.assertEqual(Targets.canon_target(Targets.__new__(Targets), 'shas:Yoma:76a').path, 'bavli/Yoma/76a')

    def test_yerushalmi_page_index_builder(self):
        from build_canon_index import yer_pages
        refs = ['Jerusalem Talmud X 1:1:1-9', 'Jerusalem Talmud X 1:1:9-3:2', 'Jerusalem Talmud X 1:3:2-2:2:4',
                'Jerusalem Talmud X 2:2:4-9']
        with TemporaryDirectory() as tmp:
            os.makedirs(os.path.join(tmp, 'gemara', 'yer', 'X'))
            for i, ref in enumerate(refs, 1):
                Path(tmp, 'gemara', 'yer', 'X', f'{i}.json').write_text(json.dumps({'ref': ref}), encoding='utf-8')
            got = yer_pages(tmp, 'X', len(refs), set())
        # 1:2 is inside page 2; chapter 2 halacha 1 is certain (page 3 ends in 2:2); 1:4+ is unknown
        self.assertEqual(got, {'1:1': 1, '1:2': 2, '1:3': 2, '2:1': 3, '2:2': 3})

    def test_dry_run_stats_on_a_small_layer(self):
        import canon_stats
        cols = ['src_nid', 'src_unit', 'note_id', 'note_label', 'start', 'end', 'type', 'key', 'conf', 'method',
                'status', 't_slug', 't_nid', 't_unit', 'label', 'sefaria']
        types = ['tanakh', 'shas', 'yerushalmi', 'mishna', 'tosefta', 'midrash', 'zohar', 'kabbalah', 'rambam', 'halacha']
        keys = ['tanakh:Genesis:1:1', 'tanakh:Genesis:1:40', 'shas:Yoma:76a', 'rambam:תשובה:3:4', 'rambam:ת"ת לאדה"ז:1',
                'midrash:Tanchuma:נשא:16', 'yerushalmi:Shekalim:6a']
        row = lambda t, k: [1, -1, '', '', 0, 0, types.index(t), k, 2, 3, 1, -1, 0, -1, 'x', '']
        rows = [row('tanakh', 0), row('tanakh', 0), row('tanakh', 1), row('shas', 2), row('rambam', 3), row('rambam', 4),
                row('midrash', 5), row('yerushalmi', 6)]
        with TemporaryDirectory() as tmp:
            os.makedirs(os.path.join(tmp, 'data', 'refs', 's'))
            idx = {'cols': cols, 'types': types, 'statuses': list(STATUS), 'src_slugs': ['s'], 'chunks': {'s': ['c000']}}
            Path(tmp, 'data', 'refs', 'index.js').write_text(f'window.__D("refs/index",{json.dumps(idx)});\n', encoding='utf-8')
            chunk = {'cols': cols, 'keys': keys, 'rows': rows}
            Path(tmp, 'data', 'refs', 's', 'c000.js').write_text(f'window.__D("x",{json.dumps(chunk)});\n', encoding='utf-8')
            rep = canon_stats.run(tmp, self.C)
        self.assertEqual(rep['phase1_totals'], {'refs': 7, 'internal_before': 0, 'internal_after': 4, 'internal_after_pct': 57.14})
        self.assertEqual(rep['by_type']['tanakh']['unresolved_reasons'], {'locus_not_in_chitas': 1})
        self.assertEqual(rep['by_type']['rambam']['unresolved_reasons'], {'unknown_title': 1})
        self.assertEqual(rep['by_type']['yerushalmi']['unresolved_reasons'], {'daf_amud_other_edition': 1})
        self.assertEqual(rep['phase2_inventory']['midrash'], [['Tanchuma', 1]])
        self.assertEqual(rep['phase1_unknown_titles']['rambam'], [['ת"ת לאדה"ז', 1]])


class Round4TargetsTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.targets = Targets()

    def check_target(self, key, slug, nid, toc_title, label=None):
        self.assertEqual(self.targets.resolve_key(key, label), (slug, nid))
        self.assertEqual(next(row[1] for row in toc(slug) if row[0] == nid), toc_title)

    def test_tanya_kuntres_acharon_incipits_and_folios(self):
        self.check_target('tanya:155,1', 'tanya', 3401310119, 'ד', 'תניא) ד"ה להבין מ"ש בפע"ח (קנה, א)')
        self.check_target('tanya:157,2', 'tanya', 3401310119, 'ד', 'תניא')
        self.check_target('tanya:6', 'tanya', 3401310094, 'פרק יא', 'תניא אגה"ק סי"א')
        self.assertIsNone(self.targets.resolve_key('tanya:150,1', 'תניא'))
        self.assertIsNone(self.targets.resolve_key('tanya:159,2', 'תניא'))

    def test_tanya_bare_siman_is_not_iggeret_hakodesh(self):
        # "ספר תניא סי' טז" in Shulchan Aruch HaRav notes is Sefer HaTanya (Rabbati), a halachic work.
        self.assertIsNone(self.targets.resolve_key('tanya:צו', 'תניא סי\' ט"ז, ובב"י ד"ה מצוה, שהוא במכילתא פ\' בא'))
        self.assertIsNone(self.targets.resolve_key('tanya:צו', 'תניא ס"ט'))

    def test_dh_reordered_year_from_label_only(self):
        self.check_target('dh:וזאת התרומה עת ר', 'maamarei-rashab', 9100270022, 'וזאת התרומה כו׳',
                          'ד"ה וזאת התרומה עת"ר')
        self.assertIsNone(self.targets.resolve_key('dh:וזאת התרומה עת ר'))

    def test_dated_maamar_incipits(self):
        self.assertEqual(self.targets.resolve_key('dh:זה היום:5744'), ('torat-menachem-5742-5752', 9200101049))
        self.assertEqual(self.targets.resolve_key('dh:זה היום:5741'), ('maamarim-melukatim', 1500360006))

    def test_or_hatorah_festival_page_ranges(self):
        self.check_target('oht:שבועות:p85', 'or-hatorah', 1800430214, 'פה')
        self.check_target('oht:דרושים לר"ה:p1382', 'or-hatorah-hb', 8316620201, 'עמ׳ 201')
        self.check_target('oht:חנוכה:920,2:p2', 'or-hatorah-hb', 8316480178, 'עמ׳ 178', 'אוה"ת חנוכה תתקכ ,סע"ב')
        for key in ('oht:שבועות:p300', 'oht:דרושים לר"ה:p1700', 'oht:חנוכה:920,2:p2'):
            self.assertIsNone(self.targets.resolve_key(key), key)

    def test_kabbalah_named_sections_need_label_context(self):
        self.check_target('shaar_hakavanot:דרוש א', 'shaar-hakavanot', 9515271026, 'פרק א', 'שער הכוונות ענין קבלת')
        self.assertIsNone(self.targets.resolve_key('shaar_hakavanot:דרוש א', 'שער הכוונות'))
        self.check_target('shelah:תושב"כ פ\' תבוא', 'shenei-luchot-haberit', 9513019162, 'פסקה א')
        self.assertIsNone(self.targets.resolve_key('shelah:תושב"כ פ\' תבוא', 'של"ה פרשתנו'))
        self.assertEqual(self.targets.resolve_key('shaar_maamarei_rashbi:יתרו'),
                         ('shaar-maamarei-rashbi', 9517010216))

    def test_rashab_and_ls_printed_pages(self):
        self.assertEqual(self.targets.resolve_key('shm:5666::p61'), ('maamarei-rashab', 9100251069))
        self.check_target('ls:4:עקב:p1051', 'likkutei-sichot', 1300041053, 'עמ׳ 53')

    def test_devarim_rabbah_reassigned_only_with_bamidbar_text(self):
        import targeted_refresh as TR
        ok, can = STATUS.index('ok'), STATUS.index('canonical')
        body = 'ראה במדב"ר פי"ח, כא. וגם דב"ר פי"ח, כא. ובמדב"ר פי"ג, ו. וראה במדב"ר פי"ט, ג.'
        def row(nid, needle, key, st=can):
            i = body.index(needle)
            return [nid, -1, '', '', i, i + len(needle), TYPES_MIDRASH, key, 3, METHODS.index('regex'), st,
                    None, 0, -1, needle, '']
        TYPES_MIDRASH = TR.TYPES.index('midrash')
        with TemporaryDirectory() as app:
            d = Path(app, 'data', 'text', 'src')
            d.mkdir(parents=True)
            d.joinpath('c000.js').write_text(
                'window.__D("text/src/c000",' + json.dumps({'p': [[7, body]]}, ensure_ascii=False) + ');\n',
                encoding='utf-8')
            rows = {'src': [
                ('c000', row(7, 'דב"ר פי"ח, כא', 'midrash:Devarim Rabbah:18:21')),      # within במדב"ר
                ('c000', row(7, 'דב"ר פי"ח, כא. ו', 'midrash:Devarim Rabbah:18:21')),   # placeholder, fixed below
                ('c000', row(7, 'דב"ר פי"ג, ו', 'midrash:Devarim Rabbah:13:6')),         # BR 13:6 empty on Wikisource
                ('c000', row(7, 'דב"ר פי"ט, ג', 'midrash:Devarim Rabbah:19:3', ok)),    # already resolved
            ]}
            plain = rows['src'][1][1]
            i = body.index('וגם דב"ר') + 4
            plain[4], plain[5], plain[14] = i, i + len('דב"ר פי"ח, כא'), 'דב"ר פי"ח, כא'
            changed, stats = TR.fix_devarim_rabbah(app, rows)
        first, bare, empty, done = (r for _, r in rows['src'])
        self.assertEqual(changed, {'src'})
        self.assertEqual(stats['reassigned'], 1)
        self.assertEqual((first[7], first[10], first[14]), ('midrash:Bamidbar Rabbah:18:21', ok, 'במדב"ר פי"ח, כא'))
        self.assertEqual(body[first[4]:first[5]], 'במדב"ר פי"ח, כא')
        self.assertEqual((bare[7], bare[10]), ('midrash:Devarim Rabbah:18:21', can), 'plain דב"ר is not reassigned')
        self.assertEqual((empty[7], empty[10]), ('midrash:Devarim Rabbah:13:6', can), 'empty target stays unresolved')
        self.assertEqual(done[7], 'midrash:Devarim Rabbah:19:3', 'resolved rows are never touched')


class Wave3PicksTest(unittest.TestCase):
    def test_ai_picks_only_fill_unresolved_rows(self):
        from targeted_refresh import apply_ai_picks
        from apply_wave3 import resolve_pick

        def row(status, key, t_slug=None, t_nid=0):
            return [10, -1, '', '', 5, 9, 12, key, 1, METHODS.index('dh'), STATUS.index(status),
                    t_slug, t_nid, -1, 'label', '']
        rows = {'s': [('c000', row('ambiguous', 'dh:a')), ('c000', row('ok', 'tanakh:x')),
                      ('c000', row('ok', 'dh:b', 'other', 7))]}
        pick = lambda key: dict(slug='s', src=10, seg='', start=5, end=9, key=key, t_slug='t', t_nid=42, conf=3)
        changed, counts = apply_ai_picks(rows, [pick('dh:a'), pick('tanakh:x'), pick('dh:b'), pick('dh:zz')])
        self.assertEqual(changed, {'s'})
        self.assertEqual((counts['applied'], counts['skipped_resolved'], counts['skipped_conflict'], counts['not_found']),
                         (1, 2, 0, 1))
        first, canon, reader = (r for _, r in rows['s'])
        self.assertEqual(first[8:13], [3, METHODS.index('ai'), STATUS.index('ok'), 't', 42])
        self.assertEqual(canon[10:13], [STATUS.index('ok'), None, 0])
        self.assertEqual(reader[11:13], ['other', 7])
        cands = {'n5': {}, 'n7': {}}
        self.assertEqual([resolve_pick(p, cands) for p in ('n7', 1, '0', 'n9', 2, None, True)],
                         ['n7', 'n7', 'n5', None, None, None, None])


if __name__ == '__main__':
    unittest.main()

