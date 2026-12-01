# שכבת ההפניות (מראי מקומות, הערות וציונים והפניות בגוף הטקסט): סכמת נתונים

נבנה ב־1.12.2026 בכלים דטרמיניסטיים (ביטויים רגולריים, הרחבת ראשי תיבות ומפות תוכן), ואחר כך הושלם באותו יום בשכבת AI: בחירות high/med בלבד מ־Claude Sonnet (T-19) ומאצוות OpenAI Batch (P3), בלי לדרוס פענוח דטרמיניסטי קיים.
השכבה מכסה את כל 103 הקורפוסים שב־`data/text`. היא משמשת בסיס לפאנל "מקורות וקשרים" (משימה מקבילה). הנתונים לא משנים את הממשק: אף קובץ JS או CSS של האתר לא נגע.

## הקבצים

| קובץ | מה יש בו |
|---|---|
| `data/refs/index.js` | `window.__D("refs/index", …)` עם הקורפוסים, טבלאות הקודים (`types`, `methods`, `statuses`), שמות העמודות, רשימת החלקים לכל קורפוס, מספר הרסיסים של ההפניות החוזרות והסיכומים. |
| `data/refs/<slug>/<chunk>.js` | הפניות **קדימה** מכל פסקה בקורפוס `<slug>`, באותה חלוקה כמו `data/text/<slug>/<chunk>.js`. הקורא טוען רק את החלק שמוצג. |
| `data/refs-in/NN.js` | הפניות **חוזרות** ("מפנים לכאן"), מחולקות ל־64 רסיסים לפי `crc32(utf8(key)) % 64`. |
| `data/references.summary.json` | כיסוי לפי קורפוס ולפי סוג יעד, ואחוזי פענוח. |
| `tools/refs/*.py` | הבונה: `nodemap.py` ואחריו `extract.py`, ואז `build_refs.py`. השלמת AI: `merge_ai_refs.py`. הסבר מלא בסוף המסמך. |

## שורה ב־`refs/<slug>/<chunk>`

`cols` = `src_nid, src_unit, note_id, note_label, start, end, type, key, conf, method, status, t_slug, t_nid, t_unit, label, sefaria`

- `src_nid`: מזהה הפסקה בקורא (`#/read/<slug>/<src_nid>`).
- `src_unit`: יחידת עץ (אינדקס גלובלי ב־`tree.js`/`tree-u*.js`, כמו ב־`tree-year-sources.json`). הערך הוא ‎-1 כשאין יחידה.
- `note_id`, `note_label`: מזהה ההערה ותוויתה, כפי שהם ב־`p[2]` של הטקסט. אם `note_id` ריק, ההפניה נמצאת **בגוף** הטקסט, בתוך סוגריים (רגילים, הפוכים ב־OCR, או מרובעים). הפניות לזוהר ולספרי קבלה עם מיקום נאספות מכל מקום בגוף, גם בלי סוגריים.
  - `#<i>` הוא בלוק הערות בלי מזהה (למשל "מקורות ומראה מקומות"). אז `note_label` הוא מספר ההערה "N)" שלפני הציון.
- `start`, `end`: טווח הציון בטקסט הרגיל המנורמל של ההערה או של גוף הפסקה. הנרמול מסיר תגיות HTML ואת תוכן `<sup>`, מסיר ניקוד, ממיר ״ ל־" ו־׳ ל־', ומכווץ רווחים לרווח אחד. הפונקציה היא `strip()` ב־`tools/refs/extract.py`.
- `label`: לשון הציון עצמו, עד 60 תווים, למשל `זח"ג רפח, ב`. זו לא העתקה של טקסט המקור.
- `sefaria`: נתיב ספריא באנגלית (למשל `Mishneh_Torah,_Repentance.3.4`), או מחרוזת ריקה. נוסף מ-P3 לרמב״ם ולשו״ע/שו״ע הרב. כתובת מלאה: `https://www.sefaria.org/<sefaria>`.
  - פאנל המקורות (PR #288) בונה קישורי ספריא מ-`key` בלבד, ב-`canonicalUrl`. לכן מפתחות `sa:Orach Chaim:…` / `sa:Yoreh Deah:…` כבר נפתחים בספריא (בפורמט `Shulchan_Arukh,_Orach_Chayim.…?lang=he`). מפתחות `rambam:` ו-`sa-admur:` עדיין בלי קישור בפאנל, עד עדכון UI קטן שיקרא את עמודת `sefaria` (בלי לשנות את מבנה הנתונים).
- `type`: אינדקס ל־`types`. הערכים: `tanakh, shas, yerushalmi, mishna, tosefta, midrash, zohar, kabbalah, rambam, halacha, tanya, chassidus, maamar, igrot, sichot, other`.
- `key`: אינדקס ל־`keys` של אותו חלק. זה **היעד הקנוני** (פירוט בטבלה הבאה).
- `conf`: רמת הביטחון.
  - 3: גבוה. קישור טיפוגרפי שכבר מאומת (`ft-cite`), או ציון מלא ומפורש.
  - 2: בינוני. פענוח בכללים בגוף הטקסט, או כשהשם חסר והוסק מההקשר.
  - 1: נמוך. עמום, חסר מיקום, או ד"ה בלי שנה.
- `method`: הדרך שבה ההפניה נמצאה.
  - `link`: עוגן `ft-cite` קיים.
  - `chassidus`: הפותר של הפיילוט (לקו"ש, תו"א, לקו"ת, תו"ח, אוה"ת, תניא).
  - `kabbalah`: `chavruta.kabbalah.find_refs`.
  - `regex`: ציונים קלאסיים, אגרות, סה"ש, סה"מ ותו"מ.
  - `dh`: מאמר לפי ד"ה.
  - `ai`: פענוח high/med של מודל (T-19 Claude או P3 הקשרי). בחירות low לא מוזגו ונשארו עמומות.
- `status`: מצב הפענוח.
  - `ok`: נפתר ליחידת עץ, לפסקה בקורא, או לשניהם.
  - `canonical`: יעד קנוני תקין שאין לו טקסט באתר (תנ"ך, ש"ס, רמב"ם וכו').
  - `ambiguous`: כמה מועמדים.
  - `volume_only`: ידוע רק הכרך.
  - `missing`: הציון פוענח, אבל העמוד או הדף לא נמצאו במפות.
  - `unresolved`: לא פוענח.
- `t_slug`, `t_nid`: היעד בקורא. `t_slug` הוא אינדקס ל־`slugs` ב־`refs/index`, ו־`t_nid` הוא `#/read/<slug>/<nid>`. כשאין יעד, הערכים הם ‎-1 ו־0.
- `t_unit`: יחידת העץ של היעד, או ‎-1.

### מפתחות קנוניים

| סוג | צורה | דוגמה |
|---|---|---|
| תנ״ך | `tanakh:<Book>:<ch>:<v>` (שמות ספרים כמו בספריא) | `tanakh:Psalms:119:92` |
| בבלי | `shas:<Masechet>:<daf><a/b>` | `shas:Shabbat:21b` |
| ירושלמי | `yerushalmi:<Masechet>:<perek>[:<halacha>]` או לפי דף | `yerushalmi:Berakhot:1:1` |
| משנה | `mishna:<Masechet>:<perek>[:<mishna>]` | `mishna:Avot:5:1` |
| מדרש | `midrash:<Name>:<parsha>[:<siman>]`, תנחומא לפי פרשה וסימן | `midrash:Bereshit Rabbah:12:15` |
| זוהר וקבלה | המזהים של `kabbalah.js`/`kab-citers`: `zohar:<vol>:<daf><a/b>`, `tz:<daf>`, `ec:<shaar>:<perek>`, `pardes:<shaar>:<perek>`, `pec:…`, `shelah:…` | `zohar:3:288b` |
| רמב״ם | `rambam:<הלכות>:<perek>[:<halacha>]` | `rambam:תשובה:3:4` |
| שו״ע / שו״ע הרב | `sa:<part>:<siman>[:<seif>]`, `sa-admur:<part or הלכות>:…` | `sa-admur:Orach Chaim:242:2` |
| חסידות לפי מקום | `node:<slug>:<nid>` כשנפתר, אחרת `to:/lt:/tc:/oht:/ls:/tanya:` עם פרשה, דף או עמוד | `node:likkutei-torah:4001381309` |
| מאמר לפי ד״ה | `dh:<ד"ה מנורמל>[:<שנה>]` (שנה עברית מספרית, למשל 5711) | `dh:באתי לגני:5711` |
| אגרות | `igrot:<rebbe>:<vol>:p<page>` או `…:letter<n>`. ערכי rebbe: `adhaz, mitteler, tzemach-tzedek, maharash, rashab, rayatz, rebbe`, ו־`?` כשלא ידוע | `igrot:rayatz:2:p532` |
| שיחות ומאמרים לפי שנה ועמוד | `sh:<year>:<vol>:p<page>` (סה״ש), `shm:<year>:<vol>:p<page>` (סה״מ), `tm:<year>:<vol>:p<page>` (תו״מ) | `shm:5659::p6` |

## הפניות חוזרות (`refs-in`)

`byKey[k]` היא רשימה של `[src_slug_idx, src_nid, src_unit, note_id, conf, type]`.

המפתח `k` הוא היעד הספציפי ביותר:
- `u:<tree unit>`
- `n:<slug>:<nid>`
- `k:<canonical key>`

כשיש גם יחידת עץ וגם פסקה בקורא, ההפניה נרשמת תחת שני המפתחות. ככה פסקה ב"תורה אור" מקבלת רשימת "מפנים לכאן" גם כשאין לה יחידת עץ משלה.

כדי למצוא רסיס: `NN = crc32(utf8(k)) % 64` (zlib.crc32).

## מגבלות ידועות

- תנ״ך, ש״ס, מדרש, רמב״ם ושו״ע: אין להם יחידות בעץ, ולכן הם נשארים `canonical`. אפשר לקשר אותם לספריא לפי המפתח.
- פסקאות הזוהר ממופות לפי מבנה ה־Daf של ספריא. בעמוד שחסר שם, הקישור מצביע על העמוד הממופה הקודם, כמו ב־`kabbalah.py`.
- ד״ה בלי שנה הוא לרוב עמום (`ambiguous`). כאן נכנסת מחלוקת ה־AI על השאריות, שעדיין לא הורצה.
- טקסטי OCR מכילים שיבושים, וחלק מהציונים שבגוף הטקסט שבורים. לכן הביטחון בגוף מוגבל ל־2 או פחות.
- `self` (הפניה מפסקה לעצמה) לא נכללת.

## בנייה מחדש (בקופסה)

```
python3 tools/refs/nodemap.py        # tree.pkl/nodemap.pkl מתוך data/tree*.js ו-data/text/*/toc.js
W=5 python3 tools/refs/extract.py    # out/<slug>.pkl לכל קורפוס (כ-7 דקות, 5 תהליכים)
python3 tools/refs/build_refs.py <app-root>
```

תלויות:
- `chavruta.kabbalah` ממאגר chavruta.
- הפותר של פיילוט ההפניות (`tools/refs/vendor/resolve_v2.py`, `run_pilots.py`) עם מטמון המפות שלו.

הנתיבים בכלים מכוונים לקופסה (`/workspace/...`).
