"""Phase 1 internal resolution of canonical keys (Tanakh, Bavli, Yerushalmi, Mishnah, Rambam).

A canonical key of the refs layer (tanakh:Psalms:119:92, shas:Yoma:76a, mishna:Avot:5:1,
yerushalmi:Berakhot:1:5, rambam:תשובה:3:4) resolves to an internal target in the Chavruta ecosystem:
a chitas-reader library chapter. Resolution is deterministic and exact: it succeeds only when the
book / tractate / hilchot is known and the chapter, verse, amud, mishnah or halacha exists in
vendor/chitas_canon_index.json (built from chitas-reader by build_canon_index.py). Nothing is guessed
and no external URL is ever produced.

Target id:  chitas:<library path>[#<locus>]
  chitas:torah/Genesis/1#1            chitas:nach/I Samuel/2#3       chitas:tehillim/119#92
  chitas:bavli/Yoma/76a               chitas:mishnah/Avot/5#1
  chitas:yerushalmi/Berakhot/9#1:5    (page that holds chapter 1 halacha 5)
  chitas:rambam/Repentance/3#4
The library path is the chitas-reader route #/lib/<path>; data/data-sources.json ("canon") holds the base.
"""
import json
import os
import re
from collections import namedtuple
from urllib.parse import quote

HERE = os.path.dirname(os.path.abspath(__file__))
INDEX = os.path.join(HERE, 'vendor', 'chitas_canon_index.json')
PHASE2_INDEX = os.path.join(HERE, 'vendor', 'chavruta_canon_index.json')
PREFIX = 'chitas:'
PHASE2_PREFIX = 'canon:'
PHASE1_TYPES = ('tanakh', 'shas', 'yerushalmi', 'mishna', 'rambam')
PHASE2_TYPES = ('midrash', 'tosefta', 'halacha')

CanonTarget = namedtuple('CanonTarget', 'id path locus work')

# Mishnah tractate spellings that differ from the chitas index.
MISHNAH_ALIASES = {"Ta'anit": 'Taanit', 'Pirkei Avot': 'Avot'}

# Tosefta tractate spelling variants in the refs layer.
TOSEFTA_ALIASES = {"Ta'anit": 'Taanit', 'Oktsin': 'Oktzin'}

# Standard unambiguous Hebrew parsha spellings for midrash:Tanchuma:<parsha>:<siman> beyond he_parts.
# Contextual tokens (פרשתנו, שם, כאן) and Tanchuma Buber (באבער/בובער) are deliberately absent.
TANCHUMA_HE_ALIASES = {
    'בחוקותי': 'Bechukotai', 'בחקותי': 'Bechukotai', 'בחקתי': 'Bechukotai',
    'חוקת': 'Chukat', 'פינחס': 'Pinchas', 'קורח': 'Korach',
    'בהעלתך': "Beha'alotcha", 'בהעלותך': "Beha'alotcha",
    'תשא': 'Ki Tisa', 'תצא': 'Ki Teitzei',
    'תבוא': 'Ki Tavo', 'תבא': 'Ki Tavo', 'כי תבא': 'Ki Tavo',
    'לך': 'Lech Lecha', 'אחרי': 'Achrei Mot',
    'ברכה': "V'Zot HaBerachah", 'זאת הברכה': "V'Zot HaBerachah",
    'ניצבים': 'Nitzavim', 'חיי שרה': 'Chayei Sara', 'חיי': 'Chayei Sara',
    'וישלח': 'Vayishlach', 'ויצא': 'Vayetzei', 'תולדות': 'Toldot',
    'שלח לך': "Sh'lach", 'נוח': 'Noach', 'נח': 'Noach',
    'שמיני': 'Shmini', 'מיקץ': 'Miketz',
}

# Rambam: hilchot names as they appear in rambam:<name> keys -> chitas-reader rambam/index.json name.
# Every chitas Hebrew title (without "הלכות") is added automatically; the list below holds the short
# forms, abbreviations and spelling variants seen in the corpus. Names that are NOT Mishneh Torah
# (ת"ת לאדה"ז = Shulchan Aruch HaRav, נדה לרמב"ן, ...) are deliberately absent, as are ambiguous
# single words (נדה, גיטין, יוהכ"פ, ברכת הנהנין).
RAMBAM_ALIASES = {
    'Foundations of the Torah': ['יסודי התורה', 'יסוה"ת', 'יסודה"ת', 'יסוה"ת'],
    'Human Dispositions': ['דעות', 'דיעות'],
    'Torah Study': ['תלמוד תורה', 'ת"ת'],
    'Foreign Worship and Customs of the Nations': ['עבודה זרה', 'ע"ז', 'עכו"ם', 'עבודת כוכבים', 'ע"ז וחקותיהם',
                                                   'עבודת כוכבים וחוקותיהם'],
    'Repentance': ['תשובה'],
    'Reading the Shema': ['קריאת שמע', 'ק"ש'],
    'Prayer and the Priestly Blessing': ['תפלה', 'תפילה', 'נשיאת כפים', 'נשיאות כפים', 'נ"כ', 'תפלה ונשיאת כפים',
                                         'תפילה וברכת כהנים', 'ברכת כהנים'],
    'Tefillin, Mezuzah and the Torah Scroll': ['תפילין', 'תפלין', 'מזוזה', 'ספר תורה', 'ס"ת', 'תפילין ומזוזה וספר תורה'],
    'Fringes': ['ציצית'],
    'Blessings': ['ברכות'],
    'Circumcision': ['מילה'],
    'Sabbath': ['שבת'],
    'Eruvin': ['עירובין', 'ערובין'],
    'Rest on the Tenth of Tishrei': ['שביתת עשור', 'שביתת העשור'],
    'Rest on a Holiday': ['שביתת יום טוב', 'יום טוב', 'יו"ט', 'שביתת יו"ט'],
    'Leavened and Unleavened Bread': ['חמץ ומצה', 'חו"מ', 'חומ"צ', 'מצה'],
    'Shofar, Sukkah and Lulav': ['שופר וסוכה ולולב', 'שופר סוכה ולולב', 'שופר סוכה לולב', 'שופר', 'סוכה', 'לולב'],
    'Sheqel Dues': ['שקלים'],
    'Sanctification of the New Month': ['קידוש החודש', 'קידוש החדש', 'קדוש החודש', 'קדוש החדש', 'קידוה"ח', 'קדוה"ח'],
    'Fasts': ['תעניות', 'תענית'],
    'Scroll of Esther and Hanukkah': ['מגילה וחנוכה', 'מגלה וחנוכה', 'מגילה', 'מגלה', 'חנוכה'],
    'Marriage': ['אישות'],
    'Divorce': ['גירושין', 'גרושין'],
    'Levirate Marriage and Release': ['יבום', 'יבום וחליצה'],
    'Virgin Maiden': ['נערה בתולה'],
    'Woman Suspected of Infidelity': ['סוטה'],
    'Forbidden Intercourse': ['איסורי ביאה', 'אסורי ביאה', 'אסו"ב', 'איסו"ב', 'איס"ב', 'אס"ב'],
    'Forbidden Foods': ['מאכלות אסורות', 'מאכא"ס', 'מא"ס', 'מאכ"ס'],
    'Ritual Slaughter': ['שחיטה'],
    'Oaths': ['שבועות'],
    'Vows': ['נדרים'],
    'Nazariteship': ['נזירות'],
    'Appraisals and Devoted Property': ['ערכין וחרמין', 'ערכים וחרמין', 'ערכין וחרמים'],
    'Diverse Species': ['כלאים'],
    'Gifts to the Poor': ['מתנות עניים', 'מתנות ענים', 'מת"ע', 'מתנ"ע'],
    'Heave Offerings': ['תרומות', 'תרומה'],
    'Tithes': ['מעשר', 'מעשרות'],
    'Second Tithes and Fourth Year\'s Fruit': ['מעשר שני', 'מעשר שני ונטע רבעי', 'מע"ש', 'מע"ש ונטע רבעי'],
    'First Fruits and other Gifts to Priests Outside the Sanctuary': ['ביכורים', 'בכורים', 'ביכורים עם שאר מת"כ'],
    'Sabbatical Year and the Jubilee': ['שמיטה ויובל', 'שמטה ויובל', 'שמיטין ויובלות'],
    'The Chosen Temple': ['בית הבחירה', 'ביהב"ח', 'בהב"ח'],
    'Vessels of the Sanctuary and Those who Serve Therein': ['כלי המקדש', 'כלי המקדש והעובדים בו', 'כלה"מ', 'כלהמ"ק', 'כהמ"ק'],
    'Admission into the Sanctuary': ['ביאת מקדש', 'ביאת המקדש'],
    'Things Forbidden on the Altar': ['איסורי מזבח', 'איסורי המזבח', 'אסורי מזבח', 'איסו"מ', 'איס"מ'],
    'Sacrificial Procedure': ['מעשה הקרבנות', 'מעשה"ק'],
    'Daily Offerings and Additional Offerings': ['תמידין ומוספין', 'תמידים ומוספין', 'תמידין ומוספים', 'תמידין'],
    'Sacrifices Rendered Unfit': ['פסולי המוקדשין', 'פסולי המוקדשים', 'פסוהמ"ק'],
    'Service on the Day of Atonement': ['עבודת יום הכפורים', 'עבודת יום הכיפורים', 'עבודת יוהכ"פ', 'עבודת יוה"כ'],
    'Trespass': ['מעילה'],
    'Paschal Offering': ['קרבן פסח', 'ק"פ'],
    'Festival Offering': ['חגיגה'],
    'Firstlings': ['בכורות'],
    'Offerings for Unintentional Transgressions': ['שגגות'],
    'Offerings for Those with Incomplete Atonement': ['מחוסרי כפרה'],
    'Substitution': ['תמורה'],
    'Defilement by a Corpse': ['טומאת מת', 'טו"מ'],
    'Red Heifer': ['פרה אדומה', 'פרה'],
    'Defilement by Leprosy': ['טומאת צרעת', 'טו"צ'],
    'Those Who Defile Bed or Seat': ['מטמאי משכב ומושב', 'מטמאי משכב'],
    'Other Sources of Defilement': ['שאר אבות הטומאות', 'אבות הטומאות', 'אבות הטומאה', 'אבה"ט'],
    'Defilement of Foods': ['טומאת אוכלין', 'טומאת אוכלים'],
    'Vessels': ['כלים'],
    'Immersion Pools': ['מקואות', 'מקוואות'],
    'Damages to Property': ['נזקי ממון'],
    'Theft': ['גניבה', 'גנבה'],
    'Robbery and Lost Property': ['גזילה ואבידה', 'גזלה ואבדה', 'גזילה ואבדה', 'גזלה ואבידה', 'גזילה', 'גזלה'],
    'One Who Injures a Person or Property': ['חובל ומזיק', 'חובל'],
    'Murderer and the Preservation of Life': ['רוצח ושמירת נפש', 'רוצח ושמירת הנפש', 'רוצח', "רוצח כו'"],
    'Sales': ['מכירה'],
    'Ownerless Property and Gifts': ['זכייה ומתנה', 'זכיה ומתנה', "זכי' ומתנה", 'זכיה'],
    'Neighbors': ['שכנים'],
    'Agents and Partners': ['שלוחין ושותפין'],
    'Slaves': ['עבדים'],
    'Hiring': ['שכירות'],
    'Borrowing and Deposit': ['שאלה ופקדון', 'שאלה ופיקדון'],
    'Creditor and Debtor': ['מלוה ולוה', 'מלווה ולווה'],
    'Plaintiff and Defendant': ['טוען ונטען'],
    'Inheritances': ['נחלות'],
    'The Sanhedrin and the Penalties within their Jurisdiction': ['סנהדרין', "סנה'"],
    'Testimony': ['עדות'],
    'Rebels': ['ממרים'],
    'Mourning': ['אבל', 'אבילות', 'אבלות'],
    'Kings and Wars': ['מלכים', 'מלכים ומלחמות', 'מלכים ומלחמותיהם'],
}

# Trailing words that only point inside the text (start / end / "there" / "of the Rambam").
_RAMBAM_TAIL = re.compile(r'(?:\s+(?:שם|סוף|ריש|כאן|שלו|להרמב"ם|לרמב"ם|הרמב"ם))+$')
_FINALS = str.maketrans('ךםןףץ', 'כמנפצ')


def _quotes(s):
    return re.sub(r"''|[״”“„]", '"', re.sub(r'[׳’‘`]', "'", s))


def rambam_norm(name):
    """Spelling-insensitive form of a hilchot name: quotes unified, "הלכות"/"הל'" and pointer words dropped,
    final letters folded, matres lectionis (ו, י) removed, spaces removed. Abbreviation marks are kept."""
    s = _quotes(str(name)).strip()
    s = re.sub(r'^(?:הלכות|הלכה|הל\')\s+', '', s)
    s = _RAMBAM_TAIL.sub('', s)
    s = s.translate(_FINALS)
    return re.sub(r'[\sוי]', '', s)


def _letters_only(s):
    return re.sub(r'[^א-ת]', '', s)


class CanonTargets:
    """Exact key -> internal canonical target (Phase 1 chitas-reader, Phase 2 chavruta-canon)."""

    def __init__(self, index=None, phase2_index=None):
        if index is None:
            with open(INDEX, encoding='utf-8') as f:
                index = json.load(f)
        self.ix = index
        self.rambam_by_norm = {}
        collisions = {}
        for name, m in index['rambam'].items():
            if m.get('depth') != 2:
                continue
            forms = [re.sub(r'^הלכות\s+', '', m['he'])] + RAMBAM_ALIASES.get(name, [])
            for form in forms:
                n = rambam_norm(form)
                if not n:
                    continue
                prev = self.rambam_by_norm.setdefault(n, name)
                if prev != name:
                    collisions[n] = (prev, name)
        for n in collisions:   # an alias shared by two hilchot resolves to neither
            self.rambam_by_norm.pop(n, None)
        self.collisions = collisions
        unknown = set(RAMBAM_ALIASES) - set(index['rambam'])
        if unknown:
            raise ValueError(f'RAMBAM_ALIASES names not in the chitas index: {sorted(unknown)}')
        if phase2_index is None and os.path.exists(PHASE2_INDEX):
            with open(PHASE2_INDEX, encoding='utf-8') as f:
                phase2_index = json.load(f)
        self.p2 = phase2_index or {'works': {}}
        self.p2_works = self.p2.get('works') or {}
        self.p2_by_key = {}
        for slug, w in self.p2_works.items():
            kind = w['kind']
            self.p2_by_key[(kind, w['refs_title'])] = (slug, '')
            for al, pfx in (w.get('aliases') or {}).items():
                self.p2_by_key[(kind, al)] = (slug, pfx)
        tanch = self.p2_works.get('midrash-tanchuma') or {}
        self.tanchuma_he = {he: en for en, he in (tanch.get('he_parts') or {}).items()}
        self.tanchuma_he.update(TANCHUMA_HE_ALIASES)

    # ---------- public ----------
    def resolve(self, key):
        """Canonical key -> CanonTarget, or None when the work is unknown or the exact locus does not exist."""
        if not isinstance(key, str) or ':' not in key:
            return None
        kind, *parts = key.split(':')
        if len(parts) < 2 or any(not p for p in parts):
            return None
        fn = {'tanakh': self.tanakh, 'shas': self.bavli, 'mishna': self.mishnah,
              'yerushalmi': self.yerushalmi, 'rambam': self.rambam}.get(kind)
        if fn:
            return fn(parts[0], parts[1:])
        p2 = {'midrash': self.midrash, 'tosefta': self.tosefta, 'sa': self.shulchan_aruch}.get(kind)
        return p2(parts[0], parts[1:]) if p2 else None

    @staticmethod
    def row_eligible(key, method='', label='', sefaria=''):
        """Row-level edition/numbering guard for Phase 2 keys whose key string alone can span editions."""
        if not isinstance(key, str):
            return False
        lbl = str(label or '')
        if key.startswith('midrash:Tanchuma:') and ('באבער' in lbl or 'בובער' in lbl or 'בובר' in lbl or 'הקדום' in lbl):
            return False   # Tanchuma Buber / HaKadum has different siman numbering from Warsaw/Torat Emet
        if key.startswith('midrash:Tanna DeVei Eliyahu:'):
            if 'זוטא' in lbl:
                return False
            parts = key.split(':')
            ch = int(parts[2]) if len(parts) > 2 and parts[2].isdigit() else 0
            if not ('רבה' in lbl or 'רבא' in lbl or ch > 25):
                return False   # unqualified key mixes Rabbah and Zuta (1..25)
        if key.startswith('midrash:Shir HaShirim Rabbah:') and method == 'sefaria':
            # 2-level refs in Shir HaShirim Rabbah use continuous paragraph numbering, not ch:verse
            if sefaria and re.fullmatch(r'Shir_HaShirim_Rabbah\.\d+\.\d+', str(sefaria)):
                return False
        return True

    def rambam_name(self, name):
        """Hebrew hilchot name from a key -> chitas name, or None."""
        return self.rambam_by_norm.get(rambam_norm(name))

    # ---------- per work ----------
    @staticmethod
    def _ints(parts, most, least=1):
        if not least <= len(parts) <= most or not all(re.fullmatch(r'[1-9]\d{0,3}', p) for p in parts):
            return None
        return [int(p) for p in parts]

    @staticmethod
    def _target(path, locus, work, prefix=PREFIX):
        return CanonTarget(prefix + path + (f'#{locus}' if locus else ''), path, locus or '', work)

    @staticmethod
    def _seg_exists(entry, seg):
        """Verify 1-based segment exists and is nonempty in a Phase 2 section entry [chunk, spec]."""
        spec = entry[1]
        if isinstance(spec, int):
            return 1 <= seg <= spec
        n, empties = spec
        return 1 <= seg <= n and seg not in empties

    def _p2_target(self, slug, sec, seg, work):
        w = self.p2_works.get(slug)
        if not w or sec not in w['sections']:
            return None
        if seg is not None and not self._seg_exists(w['sections'][sec], seg):
            return None
        return self._target(f'{slug}/{sec}', str(seg) if seg is not None else '', work, prefix=PHASE2_PREFIX)

    def shulchan_aruch(self, part, rest):
        ref = self.p2_by_key.get(('halacha', f'sa:{part}'))
        nums = self._ints(rest, 2)
        if not ref or not nums:
            return None
        slug, _ = ref
        w = self.p2_works[slug]
        sec = str(nums[0])
        if sec not in w['sections'] and len(nums) == 1:
            sec = (w.get('section_aliases') or {}).get(sec, '')
        return self._p2_target(slug, sec, nums[1] if len(nums) == 2 else None, 'halacha')

    def tosefta(self, tractate, rest):
        tractate = TOSEFTA_ALIASES.get(tractate, tractate)
        ref = self.p2_by_key.get(('tosefta', tractate))
        nums = self._ints(rest, 2)
        if not ref or not nums:
            return None
        return self._p2_target(ref[0], str(nums[0]), nums[1] if len(nums) == 2 else None, 'tosefta')

    def midrash(self, name, rest):
        if name == 'Tanchuma':
            if len(rest) != 2:
                return None
            par = rest[0].strip()
            if 'באבער' in par or 'בובער' in par or 'בובר' in par or 'הקדום' in par:
                return None
            par = re.sub(r"^(?:פרשת|פ')\s+", '', par)
            par = re.sub(r"\s+(?:אות|סימן|סוף|ריש)$", '', par)
            en = self.tanchuma_he.get(par)
            nums = self._ints([rest[1]], 1)
            if not en or not nums:
                return None
            return self._p2_target('midrash-tanchuma', f'{en}/{nums[0]}', None, 'midrash')
        ref = self.p2_by_key.get(('midrash', name))
        if not ref:
            return None
        slug, pfx = ref
        if slug == 'shir-hashirim-rabbah':
            nums = self._ints(rest, 3)
            if not nums:
                return None
            if len(nums) == 1:
                return self._p2_target(slug, f'{nums[0]}/1', None, 'midrash')
            return self._p2_target(slug, f'{nums[0]}/{nums[1]}', nums[2] if len(nums) == 3 else None, 'midrash')
        if slug == 'midrash-tanchuma' and pfx:
            nums = self._ints(rest, 2)
            if not nums:
                return None
            return self._p2_target(slug, f'{pfx}/{nums[0]}', nums[1] if len(nums) == 2 else None, 'midrash')
        if slug == 'midrash-aggadah' and pfx:
            nums = self._ints(rest, 3, least=2)
            if not nums:
                return None
            return self._p2_target(slug, f'{pfx}/{nums[0]}/{nums[1]}', nums[2] if len(nums) == 3 else None, 'midrash')
        if slug == 'midrash-tannaim':
            nums = self._ints(rest, 3, least=2)
            if not nums:
                return None
            return self._p2_target(slug, f'{nums[0]}/{nums[1]}', nums[2] if len(nums) == 3 else None, 'midrash')
        if slug == 'otzar-midrashim' and pfx:
            nums = self._ints(rest, 1)
            if not nums:
                return None
            return self._p2_target(slug, pfx, nums[0], 'midrash')
        nums = self._ints(rest, 2)
        if not nums:
            return None
        return self._p2_target(slug, str(nums[0]), nums[1] if len(nums) == 2 else None, 'midrash')

    def tanakh(self, book, rest):
        b = self.ix['tanakh'].get(book)
        nums = self._ints(rest, 2)
        if not b or not nums:
            return None
        c, v = nums[0], (nums[1] if len(nums) == 2 else None)
        if c > len(b['v']) or (v is not None and v > b['v'][c - 1]):
            return None
        path = f'tehillim/{c}' if b['fam'] == 'tehillim' else f"{b['fam']}/{book}/{c}"
        return self._target(path, str(v) if v else '', 'tanakh')

    def bavli(self, tractate, rest):
        t = self.ix['bavli'].get(tractate)
        if not t or len(rest) != 1 or rest[0] not in t['a']:
            return None
        return self._target(f'bavli/{tractate}/{rest[0]}', '', 'shas')

    def mishnah(self, tractate, rest):
        tractate = MISHNAH_ALIASES.get(tractate, tractate)
        t = self.ix['mishnah'].get(tractate)
        nums = self._ints(rest, 2)
        if not t or not nums:
            return None
        c, m = nums[0], (nums[1] if len(nums) == 2 else None)
        if c > len(t['ch']) or not t['ch'][c - 1] or (m is not None and m > t['ch'][c - 1]):
            return None
        return self._target(f'mishnah/{tractate}/{c}', str(m) if m else '', 'mishna')

    def yerushalmi(self, tractate, rest):
        t = self.ix['yerushalmi'].get(tractate)
        nums = self._ints(rest, 2)   # chapter[:halacha]; daf/amud keys (5a) are another edition's pagination
        if not t or not nums:
            return None
        c, h = nums[0], (nums[1] if len(nums) == 2 else 1)
        page = t['h'].get(f'{c}:{h}')
        if not page:
            return None
        return self._target(f'yerushalmi/{tractate}/{page}', f'{c}:{h}' if len(nums) == 2 else str(c), 'yerushalmi')

    def rambam(self, name, rest):
        en = self.rambam_name(name)
        nums = self._ints(rest, 2)
        if not en or not nums:
            return None
        m = self.ix['rambam'][en]
        p, h = nums[0], (nums[1] if len(nums) == 2 else None)
        if p > len(m['ch']) or (h is not None and h > m['ch'][p - 1]):
            return None
        return self._target(f"rambam/{m['slug']}/{p}", str(h) if h else '', 'rambam')


_CANON2_SLUG = re.compile(r'^[a-z0-9][a-z0-9-]*$')
_CANON2_SEG = re.compile(r'^[1-9]\d{0,3}$')
_CANON2_PART = re.compile(r"""^[A-Za-z0-9 '",;&()_-]+$""")


def canon_href(target_id, base, route='#/lib/{path}'):
    """Internal canonical id -> address in the Chavruta ecosystem.
    - chitas:<path>[#locus] -> chitas-reader library address (base from data-sources.json "canon").
    - canon:<slug>/<section>[#<seg>] -> in-app canonical reader hash (#/canon/<slug>/<section>[?seg=<seg>]).
    """
    if not isinstance(target_id, str):
        return None
    if target_id.startswith(PREFIX):
        path = target_id[len(PREFIX):].split('#', 1)[0]
        if not re.fullmatch(r"[a-z]+(?:/[A-Za-z0-9_' ,]+){1,2}", path):   # rambam slugs use '_'
            return None
        return base + route.replace('{path}', quote(path, safe="/,'"))
    if target_id.startswith(PHASE2_PREFIX):
        raw = target_id[len(PHASE2_PREFIX):]
        path, _, locus = raw.partition('#')
        if locus and not _CANON2_SEG.fullmatch(locus):
            return None
        parts = path.split('/')
        if not (2 <= len(parts) <= 5) or not _CANON2_SLUG.fullmatch(parts[0]):
            return None
        sec_parts = parts[1:]
        if any(not p or '..' in p or "''" in p or not _CANON2_PART.fullmatch(p) for p in sec_parts):
            return None
        enc = '/'.join(quote(p, safe='') for p in sec_parts)
        return f'#/canon/{parts[0]}/{enc}' + (f'?seg={locus}' if locus else '')
    return None
