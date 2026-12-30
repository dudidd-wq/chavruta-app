"""Deterministic parsers for classical / Chabad citations (regex + abbreviation expansion).
All offsets are into the normalized plain text (kabbalah.norm: ״→" ׳→' and collapsed whitespace)."""
import re

_QUOTES = str.maketrans({'״':'"', '׳':"'", '“':'"', '”':'"', '‘':"'", '’':"'", '־':'-'})

def normalize_quotes(text):
    return text.translate(_QUOTES)

_GEM = {**{c: v for c, v in zip("אבגדהוזחטיכלמנסעפצקרשת",
        [1,2,3,4,5,6,7,8,9,10,20,30,40,50,60,70,80,90,100,200,300,400])}, "ך":20,"ם":40,"ן":50,"ף":80,"ץ":90}
def gem(s):
    s = re.sub(r"[\"'׳״]", "", s or "")
    if not s or any(c not in _GEM for c in s): return None
    return sum(_GEM[c] for c in s)
def valid_heb(tok):
    """standard descending Hebrew numeral: ת* then one hundreds, one tens, one units (טו/טז allowed)."""
    t=re.sub(r"[\"'׳״]","",tok or "")
    if t in ("טו","טז"): return True
    t=t.replace("טו","").replace("טז","") if t.endswith(("טו","טז")) else t
    cls=[]
    for ch in t:
        v=_GEM.get(ch)
        if v is None: return False
        cls.append(3 if v>=100 else (2 if v>=10 else 1))
    body=[c for c,ch in zip(cls,t) if not (ch=='ת')]
    if any(a<=b for a,b in zip(body,body[1:])): return False
    tav=[i for i,ch in enumerate(t) if ch=='ת']
    if tav and tav!=list(range(len(tav))): return False
    return True
def num(tok):
    tok=(tok or '').strip()
    if tok.isdigit(): return int(tok)
    if not valid_heb(tok): return None
    return gem(tok)
L = r"(?<![א-ת\"'])"            # left boundary
R = r"(?![א-ת])"                 # right boundary
N = r"(?:[א-ת]{1,3}\"[א-ת]|[א-ת]{1,4}'?|\d{1,4})"   # hebrew numeral token or digits
PFX = r"(?:[ובלכמשה]{1,2})?"     # attached prefixes (ו, ב, וב, ...)

# ---------------- Tanakh ----------------
TANAKH = [  # (canonical, chapters, regex)
 ("Genesis",50,r"בראשית|בראש'"),("Exodus",40,r"שמות"),("Leviticus",27,r"ויקרא"),("Numbers",36,r"במדבר|במד'"),("Deuteronomy",34,r"דברים"),
 ("Joshua",24,r"יהושע"),("Judges",21,r"שופטים"),("I Samuel",31,r"שמואל[ -]א'?|ש\"א|שמו\"א"),("II Samuel",24,r"שמואל[ -]ב'?|ש\"ב|שמו\"ב"),
 ("I Kings",22,r"מלכים[ -]א'?|מל\"א"),("II Kings",25,r"מלכים[ -]ב'?|מל\"ב"),
 ("Isaiah",66,r"ישעיהו|ישעיה|ישעי'"),("Jeremiah",52,r"ירמיהו|ירמיה|ירמי'"),("Ezekiel",48,r"יחזקאל|יחזק'"),("Hosea",14,r"הושע"),("Joel",4,r"יואל"),
 ("Amos",9,r"עמוס"),("Obadiah",1,r"עובדיה"),("Jonah",4,r"יונה"),("Micah",7,r"מיכה"),("Nahum",3,r"נחום"),("Habakkuk",3,r"חבקוק"),
 ("Zephaniah",3,r"צפניה"),("Haggai",2,r"חגי"),("Zechariah",14,r"זכריה"),("Malachi",3,r"מלאכי"),
 ("Psalms",150,r"תהלים|תהילים|תהל'"),("Proverbs",31,r"משלי"),("Job",42,r"איוב"),("Song of Songs",8,r"שיר השירים|שה\"ש"),("Ruth",4,r"רות"),
 ("Lamentations",5,r"איכה"),("Ecclesiastes",12,r"קהלת"),("Esther",10,r"אסתר"),("Daniel",12,r"דניאל"),("Ezra",10,r"עזרא"),("Nehemiah",13,r"נחמיה"),
 ("I Chronicles",29,r"דברי הימים[ -]א'?|דה\"א|דהי\"א"),("II Chronicles",36,r"דברי הימים[ -]ב'?|דה\"ב|דהי\"ב"),
]
TANAKH_HE = {"Genesis":"בראשית","Exodus":"שמות","Leviticus":"ויקרא","Numbers":"במדבר","Deuteronomy":"דברים"}
_TAN_RX = re.compile(L + PFX + "(?P<b>" + "|".join(f"(?P<t{i}>{rx})" for i,(_,_,rx) in enumerate(TANAKH)) + r")\s+(?:פרק\s+)?(?P<c>" + N + r")\s*(?:[,:]\s*|\s+(?:פסוק\s+)?)(?P<v>" + N + r")" + R)
# books/commentaries that, right before a Tanakh-looking match, mean it is NOT a verse ref (parsha + daf of a Chassidus book, midrash etc.)
_BLOCK_BEFORE = re.compile(r"(?:לקו\"ת|תו\"א|אוה\"ת|תו\"ח|תורה אור|לקוטי תורה|ליקוטי תורה|אור התורה|תורת חיים|זהר|זוהר|זח\"[אבג]|תקו\"ז|מדרש|תנחומא|ילקוט|יל\"ש|רבה|מכילתא|ספרי|שמו\"ר|ב\"ר|ויק\"ר|במ\"ר|דב\"ר|פסיקתא|סה\"מ|מאמרי|סידור|שער|ע\"ח|פע\"ח|של\"ה|פרשת|פ'|ספר)\s*(?:\(?[א-ת\"' ]{0,6})?$")
_COMM = re.compile(r"(?:פרש\"י|רש\"י|רמב\"ן|ראב\"ע|ספורנו|אוה\"ח|אור החיים|רד\"ק|מצו\"ד|מלבי\"ם|תרגום|ת\"א|ת\"י|בעל הטורים|אבן עזרא|רלב\"ג|מפרשים)\s*(?:עה\"פ|על הפסוק|ל?ריש)?\s*$")

# ---------------- Shas ----------------
SHAS = [("Berakhot",64,r"ברכות"),("Shabbat",157,r"שבת"),("Eruvin",105,r"עירובין|ערובין"),("Pesachim",121,r"פסחים"),("Shekalim",22,r"שקלים"),
 ("Yoma",88,r"יומא"),("Sukkah",56,r"סוכה"),("Beitzah",40,r"ביצה"),("Rosh Hashanah",35,r"ר\"ה|ראש השנה"),("Taanit",31,r"תענית"),("Megillah",32,r"מגילה"),
 ("Moed Katan",29,r"מו\"ק|מועד קטן"),("Chagigah",27,r"חגיגה"),("Yevamot",122,r"יבמות"),("Ketubot",112,r"כתובות"),("Nedarim",91,r"נדרים"),("Nazir",66,r"נזיר"),
 ("Sotah",49,r"סוטה"),("Gittin",90,r"גיטין"),("Kiddushin",82,r"קידושין|קדושין"),("Bava Kamma",119,r"ב\"ק|בבא קמא"),("Bava Metzia",119,r"ב\"מ|בבא מציעא"),
 ("Bava Batra",176,r"ב\"ב|בבא בתרא"),("Sanhedrin",113,r"סנהדרין|סנה'"),("Makkot",24,r"מכות"),("Shevuot",49,r"שבועות"),("Avodah Zarah",76,r"ע\"ז|עבודה זרה"),
 ("Horayot",14,r"הוריות"),("Zevachim",120,r"זבחים"),("Menachot",110,r"מנחות"),("Chullin",142,r"חולין"),("Bekhorot",61,r"בכורות"),("Arakhin",34,r"ערכין"),
 ("Temurah",34,r"תמורה"),("Keritot",28,r"כריתות|כרתות"),("Meilah",22,r"מעילה"),("Tamid",33,r"תמיד"),("Niddah",73,r"נדה")]
MISHNA_ONLY = [("Avot",6,r"אבות"),("Peah",8,r"פאה"),("Demai",7,r"דמאי"),("Kilayim",9,r"כלאים"),("Sheviit",10,r"שביעית"),("Terumot",11,r"תרומות"),
 ("Maasrot",5,r"מעשרות"),("Maaser Sheni",5,r"מעשר שני"),("Challah",4,r"חלה"),("Orlah",3,r"ערלה"),("Bikkurim",4,r"ביכורים|בכורים"),("Eduyot",8,r"עדיות"),
 ("Middot",5,r"מדות|מידות"),("Kinnim",3,r"קנים"),("Kelim",30,r"כלים"),("Oholot",18,r"אהלות|אהלים"),("Negaim",14,r"נגעים"),("Parah",12,r"פרה"),
 ("Tahorot",10,r"טהרות"),("Mikvaot",10,r"מקואות"),("Makhshirin",6,r"מכשירין"),("Zavim",5,r"זבים"),("Tevul Yom",4,r"טבול יום"),("Yadayim",4,r"ידים"),("Oktzin",3,r"עוקצין|עוקצים")]
AMUD = r"(?:ע\"(?P<a1>[אב])|,\s*(?P<a2>[אב])|\s+(?P<a3>[אב])(?=[\s.;,)\]]|$)|\s*(?P<a4>[.:])(?=[\s)\]]|$))"
_SHAS_RX = re.compile(L + PFX + "(?P<m>" + "|".join(f"(?P<s{i}>{rx})" for i,(_,_,rx) in enumerate(SHAS)) + r")\s+(?:דף\s+)?(?P<d>" + N + r")" + r"\s*" + AMUD)
_MISH_ALL = SHAS + MISHNA_ONLY
_MISH_RX = re.compile(L + r"(?P<pre>(?:משנה|מתני'|במשנה|ובמשנה|ירושלמי|ירוש'|בירושלמי|ובירושלמי|תוספתא|בתוספתא|תוס')\s+)?" + PFX + "(?P<m>" + "|".join(f"(?P<s{i}>{rx})" for i,(_,_,rx) in enumerate(_MISH_ALL)) + r")\s+(?P<rs>[רס])?פ\"?(?P<p>" + N + r")" + R + r"(?:\s*,?\s*(?P<k>[מה])\"(?P<h>[א-ת]{1,2})" + R + r")?")
_YER_BEFORE = re.compile(r"(?:ירושלמי|ירוש'|ירו')\s*$")

# ---------------- Midrash ----------------
MIDRASH = [("Bereshit Rabbah",r"ב\"ר|בר\"ר|בראשית רבה|בראשית רבא"),("Shemot Rabbah",r"שמו\"ר|שמות רבה"),("Vayikra Rabbah",r"ויק\"ר|ויקרא רבה"),
 ("Bamidbar Rabbah",r"במ\"ר|במדב\"ר|במדבר רבה"),("Devarim Rabbah",r"דב\"ר|דברים רבה"),("Shir HaShirim Rabbah",r"שהש\"ר|שה\"ש רבה|שיר השירים רבה"),
 ("Eichah Rabbah",r"איכ\"ר|איכה רבה|איכה רבתי|אי\"ר"),("Kohelet Rabbah",r"קה\"ר|קהלת רבה"),("Ruth Rabbah",r"רו\"ר|רות רבה"),("Esther Rabbah",r"אסת\"ר|אסתר רבה"),
 ("Pirkei DeRabbi Eliezer",r"פדר\"א|פרקי דר\"א|פרקי דרבי אליעזר"),("Tanna DeVei Eliyahu",r"תדב\"א|תנא דבי אליהו")]
_MID_RX = re.compile(L + r"(?!(?:במ|במד)(?:דב\"ר|דבר\s+רבה))" + PFX + "(?P<m>" + "|".join(f"(?P<s{i}>{rx})" for i,(_,rx) in enumerate(MIDRASH)) + r")\s+(?:\(?[א-ת ]{0,12}\)?\s+)??(?:(?P<rs>[רס])?פ\"?|פרשה\s+|פרק\s+)(?P<p>" + N + r")" + R + r"(?:\s*,?\s*(?:ס\"|סי'\s*|סימן\s+|אות\s+)?(?P<s>" + N + r")" + R + r")?")
_TANCH_RX = re.compile(L + PFX + r"(?P<m>תנחומא|תנחומא \(באבער\)|תנחומא \(ורשא\))\s+(?P<par>[א-ת]{2,8}(?: [א-ת]{2,5})?)\s+(?:סי'\s*|ס\"|סימן\s+)?(?P<s>" + N + r")" + R)

# ---------------- Rambam / Shulchan Aruch ----------------
HILCHOT_ALIAS = {'יסוה"ת':'יסודי התורה','יסודי התורה':'יסודי התורה','ת"ת':'תלמוד תורה','ע"ז':'עבודה זרה','ק"ש':'קריאת שמע','תפלה':'תפלה','תפילה':'תפלה',
 'ביהב"ח':'בית הבחירה','בית הבחירה':'בית הבחירה','תשובה':'תשובה','דעות':'דעות','מלכים':'מלכים','שבת':'שבת','ברכות':'ברכות','תפילין':'תפילין','מזוזה':'מזוזה',
 'ציצית':'ציצית','חמץ ומצה':'חמץ ומצה','חו"מ':'חמץ ומצה','שופר':'שופר וסוכה ולולב','לולב':'שופר וסוכה ולולב','מגילה':'מגילה וחנוכה','חנוכה':'מגילה וחנוכה',
 'תמידין':'תמידין ומוספין','כלי המקדש':'כלי המקדש','מעה"ק':'מעשה הקרבנות','מעשה הקרבנות':'מעשה הקרבנות','ממרים':'ממרים','סנהדרין':'סנהדרין','גירושין':'גירושין',
 'אישות':'אישות','איסו"ב':'איסורי ביאה','איסורי ביאה':'איסורי ביאה','מאכ"א':'מאכלות אסורות','מאכלות אסורות':'מאכלות אסורות','שחיטה':'שחיטה','שבועות':'שבועות',
 'נדרים':'נדרים','נזירות':'נזירות','ערכין':'ערכין וחרמין','כלאים':'כלאים','מתנו"ע':'מתנות עניים','מתנות עניים':'מתנות עניים','תרומות':'תרומות','שמיטה':'שמיטה ויובל',
 'ביכורים':'ביכורים','מעשר':'מעשר','מע"ש':'מעשר שני','פרה אדומה':'פרה אדומה','טומאת מת':'טומאת מת','מקואות':'מקואות','נזקי ממון':'נזקי ממון','גניבה':'גניבה',
 'גזילה ואבידה':'גזילה ואבידה','רוצח':'רוצח ושמירת נפש','מכירה':'מכירה','זכיה ומתנה':'זכיה ומתנה','שכנים':'שכנים','שלוחין':'שלוחין ושותפין','עבדים':'עבדים',
 'שכירות':'שכירות','שאלה':'שאלה ופקדון','מלוה':'מלוה ולוה','טוען':'טוען ונטען','נחלות':'נחלות','עדות':'עדות','אבל':'אבל','שבתון':'שביתת עשור','עשור':'שביתת עשור',
 'יו"ט':'שביתת יום טוב','שביתת יו"ט':'שביתת יום טוב','קידוש החודש':'קידוש החודש','קדה"ח':'קידוש החודש','תעניות':'תעניות','עירובין':'עירובין','מילה':'מילה',
 'ספר תורה':'תפילין ומזוזה וספר תורה','ס"ת':'תפילין ומזוזה וספר תורה','בית הבחירה':'בית הבחירה','כלי המקדש':'כלי המקדש','ביאת המקדש':'ביאת מקדש','מעילה':'מעילה',
 'פסוה"מ':'פסולי המוקדשין','קרבן פסח':'קרבן פסח','חגיגה':'חגיגה','בכורות':'בכורות','שגגות':'שגגות','מחוסרי כפרה':'מחוסרי כפרה','תמורה':'תמורה','נ"ע':'נשיאת כפיים',
 'נשיאת כפים':'נשיאת כפיים','דעות':'דעות'}
_HIL_RX = re.compile(L + r"(?P<rmb>(?:רמב\"ם|הרמב\"ם|ברמב\"ם|וברמב\"ם|ורמב\"ם|רמב\"ם\s+ריש|רמב\"ם\s+סוף)\s+)?(?P<hl>[ובל]?הל'|[ובל]?הלכות)\s+(?P<name>[א-ת\"' ]{2,24}?)\s+(?P<adm>(?:לאדה\"ז|לאדמו\"ר הזקן|לרבנו הזקן|לרבינו הזקן|אדה\"ז|בשו\"ע אדה\"ז)\s+)?(?:\(?\s*)?(?P<rs>[רס])?פ\"?(?P<p>" + N + r")" + R + r"(?:\s*,?\s*(?P<rs2>[רס])?ה\"?(?P<h>" + N + r")" + R + r")?")
SA_PART = {'או"ח':'Orach Chaim','אורח חיים':'Orach Chaim','יו"ד':'Yoreh Deah','יורה דעה':'Yoreh Deah','אה"ע':'Even HaEzer','אבן העזר':'Even HaEzer','חו"מ':'Choshen Mishpat','חושן משפט':'Choshen Mishpat'}
_SA_RX = re.compile(L + r"(?P<w>(?:[ובל]?(?:טושו\"ע|שו\"ע|שולחן ערוך|שלחן ערוך|טור)\s+)(?P<adm>(?:אדה\"ז|אדמו\"ר הזקן|רבנו הזקן|רבינו הזקן|הרב|רבינו|אדה\"ז)\s+)?)?(?P<part>או\"ח|יו\"ד|אה\"ע|חו\"מ|אורח חיים|יורה דעה|אבן העזר|חושן משפט)\s+(?:\(?\s*)?(?:ר?ס?סי'|סימן|סי\"|ר?סס\"|סס\")\s*(?P<si>" + N + r")" + R + r"(?:\s*,?\s*(?:ס\"|סעי'|סעיף)\s*(?P<se>" + N + r")" + R + r")?")

# ---------------- Igrot ----------------
REBBE_TOK = [
    ("adhaz", r"אדה\"ז|הזקן|רבי?נו הזקן"),
    ("mitteler", r"אדהאמ\"צ|האמצעי|אדה\"א"),
    ("tzemach-tzedek", r"ה?צ\"צ|ה?צמח צדק"),
    ("maharash", r"מ(?:ו?ה)ר\"ש"),
    ("rashab", r"מ(?:ו?הו?)רש\"ב|ה?רש\"ב"),
    ("rayatz", r"מ(?:ו?הו?)ריי\"צ|ה?ריי\"צ|(?:מו\"ח|חמי)\s+(?:כ\"ק\s+)?אדמו\"ר"),
    ("rebbe", r"של הרבי|מליובאוויטש שליט\"א|שליט\"א"),
    ("same-collection", r"שבספר זה|שבכרך זה"),
    ("?", r"נ\"ע|זצ\"ל|זי\"ע|מליובאוויטש|שלו"),
]
_REB_RX = "|".join(f"(?P<r{i}>{rx})" for i,(_,rx) in enumerate(REBBE_TOK))
_PART = r'ח(?:"[א-ת]|[א-ת]"[א-ת])'
VOL = r'(?P<vol>' + _PART + r'|(?:כרך|חלק)\s+' + N + r')' + R
_LOC_SPACE = r"\s*[,:–—-]?\s*"
_NUMBER_END = r"(?![א-ת0-9\"'])"
_PAGE_NUM = r"(?:[א-ט]'\s*[א-ת]{1,4}\"?[א-ת]?|" + N + r")"
PAGE = r"(?:עמוד|עמ['\"]|עמ(?=\s)|[סר]\"ע|[סר]ע['\"]|ע['\"]|ע(?=\s))\s*(?P<pg>" + _PAGE_NUM + r")" + _NUMBER_END
_IGR_RX = re.compile(
    L + PFX + r'(?P<b>אג"ק|איגרות[ -]קו?דש|אגרות[ -]קו?דש|אגה"ק)' + R +
    r'(?P<reb>\s*\(?\s*(?:של\s+)?(?:כ"ק\s+)?(?:אדמו"ר\s+)?(?:\(\s*)?'
    r'(?:' + _REB_RX + r'|אדמו"ר|כ"ק\s+אדמו"ר)' + R +
    r'\s*\)?(?:\s+(?:נ"ע|זצ"ל|זי"ע|שליט"א))?\s*\)?)?' + _LOC_SPACE +
    r'(?:\(?\s*' + VOL + r'\s*\)?)?' + _LOC_SPACE +
    r'(?:(?:' + PAGE + r')|(?:אי?גרת|אי?גרות|אגר\')\s+(?P<lt>(?:[א-ת]{1,2}\'\s*)?' + N + r')' + _NUMBER_END + r')'
)

# ---------------- year + page books (Sefer HaSichos / Sefer HaMaamarim) and Torat Menachem ----------------
YEAR_TOKEN = r"(?<![א-ת])(?:ה')?[א-ת]{1,3}\"[א-ת](?![א-ת])"
YEAR = r'(?P<y>(?!ח"[א-ת](?![א-ת]))' + YEAR_TOKEN + r")"
_SERIES = (r"קונטרסים|מלוקטים?|באתי לגני|\(?תורת שלום\)?|"
           r"בראשית|שמות|ויקרא|במדבר|דברים|פסח|שבועות|ימי הספירה|י\"ב-י\"ג תמוז|אב-אלול|ד' פרשיות")
_YP_RX = re.compile(
    L + PFX + r'(?P<b>סה"ש|ספר השיחות|סה"מ|ספר המאמרים|סהמ"ש)' + R + _LOC_SPACE +
    r'(?:(?P<extra>' + _SERIES + r')' + R + r'\s*)?' +
    r'(?:' + YEAR + r'\s*)?(?:\(?' + VOL + r'\)?\s*)?' + _LOC_SPACE + PAGE
)
_TM_RX = re.compile(
    L + PFX + r'(?P<b>תו"מ|תורת מנחם)' + R + _LOC_SPACE +
    r'(?:התוו?עדויות' + _LOC_SPACE + r')?(?:' + YEAR + r'\s*)?(?:\(?' + VOL + r'\)?)?' + _LOC_SPACE + PAGE
)

# ---------------- ד"ה ----------------
_DH_RX = re.compile(r"(?<![א-ת])(?:[ובל]?ד\"ה|[ובל]?בד\"ה|[ובל]?לד\"ה|[ובל]?המאמר ד\"ה|[ובל]?מאמר ד\"ה|[ובל]?בהמאמר ד\"ה|[ובל]?בהמשך ד\"ה)\s+(?P<dh>[^,.;:()\[\]—–\-]{3,60}?)(?=\s*(?:[,.;:()\[\]—–]|\s-\s|$|\s+(?:ה')?(?:ת[א-ת]{0,2}\"[א-ת]|תש\"[א-ת]|ש\"ת|עת\"ר|עטר\"ת)(?![א-ת])|\s+(?:בסה\"מ|סה\"מ|באוה\"ת|אוה\"ת|בתו\"א|תו\"א|בלקו\"ת|לקו\"ת|בתו\"ח|תו\"ח|במאמרי|מאמרי|ע'|עמ'|שם|ואילך|ובכ\"מ)(?![א-ת])))(?:\s*,?\s*(?P<y>(?:ה')?(?:ת[א-ת]{0,2}\"[א-ת]|תש\"[א-ת]|ש\"ת|עת\"ר|עטר\"ת))(?![א-ת]))?")
_DH_COMM = re.compile(r"(?:רש\"י|פרש\"י|תוס'|תוספות|תוד\"ה|רשב\"ם|ר\"ן|מהרש\"א|ריטב\"א|רמב\"ן|רשב\"א|ר\"ח|בפרש\"י|ובפרש\"י|מפרשים|פי'|תוי\"ט|ברטנורא|רע\"ב|מג\"א|ט\"ז|פרי מגדים|ש\"ך)[^()]{0,25}$")

def _which(m, prefix, n):
    for i in range(n):
        if m.group(f"{prefix}{i}"): return i
    return None
def volume_value(token):
    if not token:
        return None
    if " " in token:
        return num(token.split()[-1])
    return num(token[1:] if not token.startswith('ח"') else token[2:])

def number_with_thousands(token):
    token = normalize_quotes(token or "").strip()
    match = re.fullmatch(r"([א-ט])'\s*(.+)", token)
    if match:
        remainder = num(match[2])
        return gem(match[1]) * 1000 + remainder if remainder else None
    return num(token)

def letter_value(token):
    """Parse continuous letter numbers with one- or two-letter thousands."""
    token = normalize_quotes(token or "")
    match = re.fullmatch(r"([א-ת]{1,2})'\s*(.+)", token)
    if match:
        thousands = num(match[1])
        remainder = num(match[2])
        return thousands * 1000 + remainder if thousands and remainder else None
    return number_with_thousands(token)


_IGROT_HEADER = re.compile(
    r"""אגרות-?קודש(?:\)[א-ת'"]+\()?|אדמו"רמוהר(?:יי"צ|ש"ב)נ"ע"""
)


def igrot_headers(text):
    """Find printed page numbers beside running heads in the OCR editions.

    The first line is the letter number. OCR may split a header over
    several lines and put the page on either side of it.
    """
    lines = [''.join(line.split()) for line in normalize_quotes(text).splitlines() if line.strip()]
    for i, line in enumerate(lines[1:], 1):
        if not re.fullmatch('[א-ת]{2,4}', line) or not (page := num(line)):
            continue
        if any(_IGROT_HEADER.fullmatch(''.join(window))
               for size in (1, 2, 3)
               for window in (lines[max(1, i-size):i], lines[i+1:i+1+size])):
            yield i, page


def year_value(tok):
    if not tok: return None
    t=normalize_quotes(tok)
    if t.startswith("ה'"): t=t[2:]
    # Customarily reordered years: 5670 = עת"ר, 5679 = עטר"ת.
    if t == 'עת"ר': return 5670
    if t == 'עטר"ת': return 5679
    v=gem(t)
    if v is None: return None
    return 5000+v if 500<=v<=800 else None

def parse_classical(t, src_rebbe=None, *, src_slug=None):
    """Return list of dicts: type,key,start,end,conf,extra."""
    t = normalize_quotes(t)
    out=[]
    # Tanakh
    for m in _TAN_RX.finditer(t):
        i=_which(m,"t",len(TANAKH)); book,maxc,_=TANAKH[i]
        c=num(m.group("c")); v=num(m.group("v"))
        if not c or not v or c>maxc or v>176: continue
        if m.group("v").startswith("ע") and re.match(r"\s*[\d\"'א-ת]", t[m.end():m.end()+2] or "") : continue
        if m.group("c").startswith('ח"') : continue
        before=t[max(0,m.start()-30):m.start()]
        if _BLOCK_BEFORE.search(before): continue
        conf=2 if len(m.group("b"))<=4 and '"' in m.group("b") else 3
        comm=_COMM.search(before)
        out.append(dict(type="tanakh",key=f"tanakh:{book}:{c}:{v}",start=m.start("b"),end=m.end(),conf=conf,
                        extra=({"comm":comm.group(0).strip()} if comm else None)))
    # Shas (Bavli / Yerushalmi daf)
    for m in _SHAS_RX.finditer(t):
        i=_which(m,"s",len(SHAS)); mas,maxd,_=SHAS[i]
        d=num(m.group("d"))
        if not d or d<2 or d>maxd: continue
        a=m.group("a1") or m.group("a2") or m.group("a3") or {".":"א",":":"ב"}.get(m.group("a4") or "")
        if not a: continue
        before=t[max(0,m.start()-30):m.start()]
        if _BLOCK_BEFORE.search(before): continue
        yer=bool(_YER_BEFORE.search(before))
        amud="a" if a=="א" else "b"
        conf=3 if m.group("a1") or m.group("a2") else 2
        if m.group("m") in ('ר"ה','ב"ב','ב"מ','ב"ק','ע"ז','מו"ק') and conf<3: conf=2
        out.append(dict(type="yerushalmi" if yer else "shas",key=f"{'yerushalmi' if yer else 'shas'}:{mas}:{d}{amud}",start=m.start("m"),end=m.end(),conf=conf))
    # Mishna / Yerushalmi perek-halacha
    for m in _MISH_RX.finditer(t):
        i=_which(m,"s",len(_MISH_ALL)); mas,maxp,_=_MISH_ALL[i]
        p=num(m.group("p"))
        if not p or p>maxp: continue
        pre=(m.group("pre") or "").strip()
        before=t[max(0,m.start()-25):m.start()]
        if re.search(r"(?:הל'|הלכות|רמב\"ם)\s*$", before): continue
        k=m.group("k"); h=num(m.group("h")) if m.group("h") else None
        if "ירוש" in pre or _YER_BEFORE.search(before):
            typ="yerushalmi"; key=f"yerushalmi:{mas}:{p}" + (f":{h}" if h else "")
        elif "תוספתא" in pre:
            typ="tosefta"; key=f"tosefta:{mas}:{p}" + (f":{h}" if h else "")
        elif k=="מ" or pre.startswith("מ") or "מתני" in pre or (mas=="Avot"):
            typ="mishna"; mm = h if k=="מ" else (1 if m.group("rs")=="ר" else None)
            key=f"mishna:{mas}:{p}" + (f":{mm}" if mm else "")
        elif k=="ה":
            continue   # MAS פ"X ה"Y without ירושלמי: tosefta/yerushalmi/rambam? too ambiguous
        else:
            continue
        if _BLOCK_BEFORE.search(before): continue
        out.append(dict(type=typ,key=key,start=m.start("m") if not pre else m.start(),end=m.end(),conf=3 if (k or pre) else 2))
    # Midrash
    for m in _MID_RX.finditer(t):
        i=_which(m,"s",len(MIDRASH)); name=MIDRASH[i][0]
        p=num(m.group("p")); s=num(m.group("s")) if m.group("s") else None
        if not p or p>200: continue
        out.append(dict(type="midrash",key=f"midrash:{name}:{p}"+(f":{s}" if s else ""),start=m.start("m"),end=m.end(),conf=3 if s else 2))
    for m in _TANCH_RX.finditer(t):
        s=num(m.group("s"))
        if not s or s>60: continue
        out.append(dict(type="midrash",key=f"midrash:Tanchuma:{m.group('par')}:{s}",start=m.start("m"),end=m.end(),conf=2))
    # Rambam / Shulchan Aruch HaRav by hilchot
    for m in _HIL_RX.finditer(t):
        name=m.group("name").strip()
        name=re.sub(r"^(?:ה|ו)?(?=הלכות)","",name)
        p=num(m.group("p")); h=num(m.group("h")) if m.group("h") else None
        if not p or p>40: continue
        after=t[m.end():m.end()+20]
        canon=HILCHOT_ALIAS.get(name,name)
        adm=m.group("adm") or re.match(r"\s*(?:לאדה\"ז|לאדמו\"ר הזקן|לרבנו הזקן|לרבינו הזקן)",after)
        if adm or re.search(r"(?:שו\"ע|אדה\"ז)\s*$",t[max(0,m.start()-15):m.start()]):
            out.append(dict(type="halacha",key=f"sa-admur:{canon}:{p}"+(f":{h}" if h else ""),start=m.start(),end=m.end(),conf=2))
            continue
        if not h and not m.group("rmb"): continue
        out.append(dict(type="rambam",key=f"rambam:{canon}:{p}"+(f":{h}" if h else ""),start=m.start(),end=m.end(),conf=3 if m.group("rmb") else 2))
    for m in _SA_RX.finditer(t):
        si=num(m.group("si")); se=num(m.group("se")) if m.group("se") else None
        if not si or si>700: continue
        part=SA_PART[m.group("part")]
        w=m.group("w") or ""
        adm = m.group("adm") or re.search(r"אדה\"ז|אדמו\"ר הזקן|רבינו הזקן|רבנו הזקן",t[max(0,m.start()-20):m.start()])
        if not w and not re.search(r"(?:שו\"ע|טושו\"ע|טור|שולחן ערוך)[^.;]{0,25}$",t[max(0,m.start()-40):m.start()]):
            conf=1
        else: conf=3
        out.append(dict(type="halacha",key=f"{'sa-admur' if adm else 'sa'}:{part}:{si}"+(f":{se}" if se else ""),start=m.start(),end=m.end(),conf=conf))
    # Igrot
    for m in _IGR_RX.finditer(t):
        if m.group("b")=='אגה"ק': continue   # Tanya Iggeret HaKodesh: handled by the Chassidus resolver
        ri=_which(m,"r",len(REBBE_TOK)); reb=REBBE_TOK[ri][0] if ri is not None else None
        vol=volume_value(m.group("vol")); pg=number_with_thousands(m.group("pg")); lt=m.group("lt")
        conf=3
        if reb == "same-collection":
            reb = {
                "igrot-rebbe": "rebbe", "igrot-rayatz": "rayatz", "igrot-rashab": "rashab",
                "igrot-admur-hazaken": "adhaz", "igrot-admur-haemtzai": "mitteler",
                "igrot-tzemach-tzedek": "tzemach-tzedek", "igrot-maharash": "maharash",
            }.get(src_slug)
        if reb is None:
            reb="?"; conf=2
        if pg is None and not lt: continue
        if lt:
            ltv=letter_value(lt)
            if not ltv:
                if pg is None: continue
                lt=None
        if lt:
            key=f"igrot:{reb}:{vol or ''}:letter{ltv}"
        if not lt:
            key=f"igrot:{reb}:{vol or ''}:p{pg}"
        out.append(dict(type="igrot",key=key,start=m.start("b"),end=m.end(),conf=conf if vol or lt else 1,
                        extra={"rebbe":reb,"vol":vol,"page":pg,"letter":lt}))
    # Sefer HaSichos / Sefer HaMaamarim by year+page
    for m in _YP_RX.finditer(t):
        y=year_value(m.group("y")) if m.group("y") else None
        pg=number_with_thousands(m.group("pg")); vol=volume_value(m.group("vol"))
        kind="sichot" if m.group("b") in ('סה"ש','ספר השיחות') else "maamar"
        extra=(m.group("extra") or "").strip("()")
        if not y and not extra: continue
        if not pg: continue
        key=f"{'sh' if kind=='sichot' else 'shm'}:{extra or ''}{':' if extra else ''}{y or ''}:{vol or ''}:p{pg}"
        out.append(dict(type=kind,key=key,start=m.start("b"),end=m.end(),conf=3 if y else 2,extra={"year":y,"vol":vol,"page":pg,"series":extra or None}))
    for m in _TM_RX.finditer(t):
        y=year_value(m.group("y")) if m.group("y") else None
        vol=volume_value(m.group("vol")); pg=number_with_thousands(m.group("pg"))
        if not pg or not (vol or y): continue
        key=f"tm:{y or ''}:{vol or ''}:p{pg}"
        out.append(dict(type="sichot",key=key,start=m.start("b"),end=m.end(),conf=3,extra={"year":y,"vol":vol,"page":pg}))
    return out

def norm_dh(s):
    s=re.sub(r"[\u0591-\u05c7]","",s or "")
    s=s.replace("״",'"').replace("׳","'")
    s=re.sub(r"\b(?:וגו'|גו'|כו'|וכו')","",s)
    s=re.sub(r"הוי'|הוי\"ה|הויה|ה'|ה׳|י\"י|ידו\"ד|אלקים|אלהים|אלקי'|אלקיך|אלקיכם","ה",s)
    s=re.sub(r"[^א-ת ]"," ",s)
    s=re.sub(r"\s+"," ",s).strip()
    return s

_DH_LEAD = re.compile(
    r'^(?:(?:\d+|[א-ת]{1,4})\)\s*|'
    r'(?:בס"ד|ב"ה|ד"ה|מאמר(?: ד"ה)?|ר"ד)\s*[.,:]?\s+|'
    r'ד\s+ה\s+)'
)
_DH_EVENT = re.compile(r'\s+(?:ד?ש"פ|דש פ|מוצאי שבת|ליל שבת|ליל יום)\s')
_DH_SPELLING = {
    "ענין": "עניין", "חלוק": "חילוק", "ואתחנו": "ואתחנן",
}

def dh_words(text):
    text = normalize_quotes(text or "").strip()
    text = re.sub(r"[\u0591-\u05c7]", "", text)
    previous = None
    while text != previous:
        previous = text
        text = _DH_LEAD.sub("", text)
    text = _DH_EVENT.split(text, maxsplit=1)[0]
    text = re.split(r"\s+[–—-]\s+", text, maxsplit=1)[0]
    # Keep the normalized split-word spelling of existing dh keys so they
    # use the same index as citations parsed from raw Hebrew typography.
    return tuple(_DH_SPELLING.get(word, word) for word in norm_dh(text).split())

def parse_dh(t):
    t = normalize_quotes(t)
    out=[]
    for m in _DH_RX.finditer(t):
        before=t[max(0,m.start()-40):m.start()]
        if _DH_COMM.search(before): continue
        dh=re.split(r'\s+ו?ד"ה\s+',m.group("dh").strip())[0]
        nd=norm_dh(dh)
        w=nd.split()
        stop={'בענין','שבו','שם','ואילך','ובכ','ע','עמ','ובהערות','בהערה','וראה','ראה','ועוד','וש','שנדפס','שנאמר','שבסה','בסה','בתו','באוה','בלקו'}
        for i,x in enumerate(w):
            if i>=2 and x in stop: w=w[:i]; break
        w=w[:6]; nd=' '.join(w)
        if len(w)<2: continue
        y=year_value(m.group("y")) if m.group("y") else None
        out.append(dict(type="maamar",key=f"dh:{nd}"+(f":{y}" if y else ""),start=m.start(),end=m.end(),conf=1,extra={"dh":nd,"year":y}))
    return out
