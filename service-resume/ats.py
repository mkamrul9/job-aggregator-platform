"""Checks how well hiring software (an ATS) can read a resume, and how it matches a job.

There is no official ATS score: each product works differently and most do not score at all. The
score here is a transparent sum of the checks returned with it.
"""
import re

from skill_matcher import find_skills

MAX_TEXT = 100_000

EMAIL = re.compile(r"[\w.+%-]+@[\w-]+(?:\.[\w-]+)+")
PHONE = re.compile(r"(?<![\w/])\+?\d[\d\s().-]{7,17}\d(?!\w)")
LINK = re.compile(r"(?:https?://|www\.)[^\s|,;)]+|\b(?:linkedin\.com/in|github\.com)/[\w./-]+", re.I)
_MONTH = r"(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?"
_DATE = rf"(?:{_MONTH}\s*'?\d{{2,4}}|\d{{1,2}}[/.]\d{{4}}|(?:19|20)\d{{2}})"
DATE_RANGE = re.compile(rf"({_DATE})\s*(?:-|–|—|to|until)\s*({_DATE}|present|current|now|ongoing)", re.I)
BULLET = re.compile(r"^\s*(?:[•●▪■◦‣⁃∙·*\uf0b7]|[-–—]\s)\s*")

SECTION_NAMES = {
    "summary": ["summary", "professional summary", "career summary", "profile", "professional profile", "about", "about me",
                "objective", "career objective"],
    "experience": ["experience", "work experience", "professional experience", "employment", "employment history",
                   "work history", "career history", "relevant experience", "internships", "internship experience"],
    "projects": ["projects", "personal projects", "academic projects", "key projects", "selected projects"],
    "education": ["education", "academic background", "academic qualification", "academic qualifications",
                  "education and training", "qualifications"],
    "skills": ["skills", "technical skills", "key skills", "core skills", "core competencies", "competencies", "technologies",
               "skills and tools", "professional skills", "areas of expertise", "expertise"],
    "certifications": ["certifications", "certificates", "licenses and certifications", "courses", "training", "trainings"],
    "languages": ["languages", "language proficiency", "language skills"],
    "other": ["awards", "honors", "honors and awards", "achievements", "publications", "volunteering", "volunteer experience",
              "references", "interests", "hobbies", "extracurricular activities", "activities"],
}
_SECTION_BY_NAME = {name: key for key, names in SECTION_NAMES.items() for name in names}

ACTION_VERBS = set(
    "achieved administered advised analysed analyzed architected assisted audited automated boosted built coached collaborated "
    "completed conducted configured consolidated coordinated created cut debugged decreased defined delivered deployed designed "
    "developed directed documented drove earned eliminated enabled engineered enhanced ensured established evaluated executed "
    "expanded facilitated fixed founded generated grew guided handled headed hired identified implemented improved increased "
    "initiated installed instructed integrated introduced investigated launched led lowered maintained managed mentored migrated "
    "modernised modernized monitored negotiated operated optimised optimized orchestrated organised organized overhauled oversaw "
    "owned performed piloted planned prepared presented processed produced programmed prototyped provided published raised "
    "recruited redesigned reduced refactored replaced researched resolved restructured saved scaled secured served shipped "
    "simplified sold solved spearheaded standardised standardized streamlined strengthened supervised supported taught tested "
    "tracked trained transformed translated tuned upgraded won wrote".split()
)

STOP_WORDS = set(
    "about above across after also although among another around because been before being below between both came cannot could "
    "does doing done down each either else ever every from further have having here into itself just less like made make many "
    "might more most much must need never next none only other others ours over same several shall should since some such than "
    "that their them then there these they this those through together under until upon very want well were what when where "
    "whether which while will with within without would your yours able across ability role team teams work working works job "
    "jobs company companies candidate candidates experience experienced years year strong including include includes plus "
    "required requirements requirement responsibilities responsibility preferred skills skill knowledge understanding excellent "
    "good great best help helping join looking opportunity opportunities environment across using used benefits salary equal "
    "employer employment apply application applicants position business people build building support ensure provide related "
    "based high level new day days time full part own part-time full-time please offer offers world global value values culture "
    "status race religion gender disability sexual orientation national origin veteran office remote hybrid location".split()
)


def _heading(line: str) -> str | None:
    cleaned = re.sub(r"[^a-z& ]", " ", line.lower()).replace("&", "and")
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    return _SECTION_BY_NAME.get(cleaned) if len(line.strip()) <= 45 else None


def split_sections(text: str) -> tuple[list[str], dict[str, list[str]]]:
    """Returns the lines before the first heading, then the lines under each recognised heading."""
    head: list[str] = []
    sections: dict[str, list[str]] = {}
    current = head
    for raw in text.splitlines():
        line = raw.strip()
        if not line:
            continue
        key = _heading(line)
        inline = re.match(r"^([A-Za-z &]{4,40}):\s*(\S.*)$", line)
        if key:
            current = sections.setdefault(key, [])
        elif inline and _heading(inline.group(1)) in ("skills", "languages", "summary"):
            current = sections.setdefault(_heading(inline.group(1)), [])
            current.append(inline.group(2))
        else:
            current.append(line)
    return head, sections


def find_contact(text: str) -> dict:
    email = EMAIL.search(text)
    phone = None
    for m in PHONE.finditer(text):
        digits = re.sub(r"\D", "", m.group())
        if 9 <= len(digits) <= 15 and not DATE_RANGE.search(m.group()) and not re.fullmatch(r"(?:19|20)\d{6,}", digits):
            phone = m.group().strip()
            break
    links = list(dict.fromkeys(l.rstrip(".") for l in LINK.findall(text)))
    return {"email": email.group() if email else None, "phone": phone, "links": links[:6]}


def job_keywords(description: str, title: str = "") -> dict[str, int]:
    """Keywords of a job with their weight: 2 when in the title or repeated, otherwise 1."""
    text = f"{title}\n{description}"[:MAX_TEXT]
    lowered = text.lower()
    in_title = set(find_skills(title))
    weights = {s: 2 if s in in_title or lowered.count(s.lower()) > 1 else 1 for s in find_skills(text)}
    if len(weights) < 5:
        # Few known skills in this field: add words the listing itself keeps repeating
        counts: dict[str, int] = {}
        for w in re.findall(r"[a-z][a-z-]{3,}", lowered):
            if w not in STOP_WORDS:
                counts[w] = counts.get(w, 0) + 1
        known = " ".join(weights).lower()
        for w, n in sorted(counts.items(), key=lambda x: (-x[1], x[0])):
            if n < 3 or len(weights) >= 12:
                break
            if w not in known:
                weights[w] = 1
    return weights


def _mentions(text_lower: str, skills: set[str], keyword: str) -> bool:
    return keyword in skills or re.search(rf"(?<!\w){re.escape(keyword.lower())}(?!\w)", text_lower) is not None


def analyze(document: dict, job_description: str = "", job_title: str = "") -> dict:
    text = document["text"][:MAX_TEXT]
    lowered = text.lower()
    lines = [l.strip() for l in text.splitlines() if l.strip()]
    words = len(re.findall(r"\w[\w'+#.-]*", text))
    head, sections = split_sections(text)
    contact = find_contact(text)
    skills = find_skills(text)
    checks: list[dict] = []

    def check(id_: str, label: str, earned: float, maximum: int, message: str, fix: str | None = None):
        ratio = earned / maximum
        status = "pass" if ratio >= 0.85 else "warn" if ratio >= 0.4 else "fail"
        checks.append({"id": id_, "label": label, "status": status, "points": round(earned, 1), "max_points": maximum,
                       "message": message, "fix": None if status == "pass" else fix})

    # Can the file be read as intended?
    odd = sum(1 for c in text if c == "\ufffd" or "\ue000" <= c <= "\uf8ff" and c != "\uf0b7")
    tables, boxes = document.get("tables", 0), document.get("text_boxes", 0)
    if odd > len(text) * 0.01:
        check("readable", "File can be read", 3, 10, "Some characters come out as unreadable symbols.",
              "Use a standard font and export the file again. Our resume maker produces a clean file.")
    elif boxes or tables > 1:
        check("readable", "File can be read", 6, 10, "The layout uses text boxes or tables, which some systems read out of order.",
              "Use a single column of ordinary text.")
    else:
        check("readable", "File can be read", 10, 10, "The text can be selected and read by software.")

    missing = [n for n, v in (("an email address", contact["email"]), ("a phone number", contact["phone"]),
                              ("a link such as LinkedIn or a portfolio", contact["links"])) if not v]
    earned = (5 if contact["email"] else 0) + (3 if contact["phone"] else 0) + (2 if contact["links"] else 0)
    check("contact", "Contact details", earned, 10,
          "Email, phone and link found." if not missing else f"Could not find {', '.join(missing)}.",
          f"Add {' and '.join(missing)} at the top, in the page body and not in a header or footer.")

    needed = {"experience": 8, "education": 5, "skills": 5, "summary": 2}
    has = {k: bool(sections.get(k)) for k in needed}
    earned = sum(p for k, p in needed.items() if has[k])
    if not has["experience"] and sections.get("projects"):
        earned += 6  # students and career changers
    absent = [k for k in needed if not has[k] and not (k == "experience" and sections.get("projects"))]
    check("sections", "Standard sections", earned, 20,
          "Experience, education and skills are clearly labelled." if not absent
          else f"No section titled {', '.join(k.title() for k in absent)} was recognised.",
          f"Add {'headings' if len(absent) > 1 else 'a heading'} with standard names: {', '.join(k.title() for k in absent)}."
          if absent else None)

    bullets = [BULLET.sub("", l) for l in lines if BULLET.match(l)]
    statements = bullets or [l for l in sections.get("experience", []) + sections.get("projects", []) if len(l.split()) >= 5]
    first_words = [re.sub(r"\W", "", s.split()[0]).lower() for s in statements if s.split()]
    verbs = sum(w in ACTION_VERBS for w in first_words)
    verb_share = verbs / len(first_words) if first_words else 0
    earned = min(4, len(bullets)) + min(6, verb_share * 10)
    check("bullets", "Clear bullet points", earned, 10,
          f"{len(bullets)} bullet points, {verbs} of them starting with an action verb." if bullets
          else "No bullet points found.",
          "Describe each job in 3 to 6 bullet points that begin with a verb such as Built, Led or Reduced.")

    with_numbers = sum(bool(re.search(r"\d", DATE_RANGE.sub("", s))) for s in statements)
    target = max(2, round(len(statements) * 0.3))
    check("results", "Measurable results", min(10, 10 * with_numbers / target), 10,
          f"{with_numbers} statement{'s' if with_numbers != 1 else ''} include a number.",
          "Add numbers where you honestly can: team size, users, money, time saved, percentages.")

    pages = document.get("total_pages")
    if words < 150:
        check("length", "Length", 2, 10, f"Only {words} words, which is very short.", "Describe your work, projects and skills in more detail.")
    elif words < 300:
        check("length", "Length", 6, 10, f"{words} words, a little short.", "Aim for 300 to 900 words.")
    elif words > 1300 or (pages or 0) > 3:
        check("length", "Length", 5, 10, f"{words} words{f' on {pages} pages' if pages else ''}, which is long.",
              "Cut older or less relevant detail. One or two pages suit most jobs.")
    else:
        check("length", "Length", 10, 10, f"{words} words{f' on {pages} page' + ('s' if pages != 1 else '') if pages else ''}.")

    ranges = len(DATE_RANGE.findall(text))
    check("dates", "Dates", 5 if ranges else 0, 5,
          f"{ranges} date range{'s' if ranges != 1 else ''} recognised." if ranges else "No date ranges recognised.",
          "Give each job and degree a range such as Jan 2023 - Present.")

    keywords = None
    if job_description.strip():
        weights = job_keywords(job_description, job_title)
        resume_skills = set(skills)
        matched = [k for k in weights if _mentions(lowered, resume_skills, k)]
        absent_kw = [k for k in weights if k not in matched]
        total = sum(weights.values())
        rate = sum(weights[k] for k in matched) / total if total else None
        order = lambda ks: sorted(ks, key=lambda k: (-weights[k], k.lower()))
        keywords = {"matched": order(matched), "missing": order(absent_kw),
                    "match_rate": round(rate * 100) if rate is not None else None}
        if rate is not None:
            check("keywords", "Match with this job", min(40, 50 * rate), 40,
                  f"Your resume mentions {len(matched)} of {len(weights)} keywords from the job.",
                  "Add the missing keywords you genuinely have, using the job's own wording. Leave out the ones you do not.")

    score = round(100 * sum(c["points"] for c in checks) / sum(c["max_points"] for c in checks))
    return {
        "score": score,
        "checks": checks,
        "keywords": keywords,
        "found": {**contact, "skills": skills, "sections": [k for k in SECTION_NAMES if sections.get(k) and k != "other"],
                  "word_count": words, "page_count": pages},
        "draft": to_draft(head, sections, contact, skills),
    }


def _entries(lines: list[str]) -> list[dict]:
    """Groups lines into jobs or degrees: a line with a date range belongs to a new entry's title."""
    entries: list[dict] = []
    pending: list[str] = []
    for line in lines:
        dates = DATE_RANGE.search(line)
        if BULLET.match(line):
            if not entries or pending:
                entries.append({"heading": pending, "start": "", "end": "", "bullets": []})
                pending = []
            entries[-1]["bullets"].append(BULLET.sub("", line))
        elif dates:
            rest = re.sub(r"\(\s*\)", "", DATE_RANGE.sub("", line)).strip(" |,-–—•\t")
            entries.append({"heading": [*pending[-2:], *([rest] if rest else [])], "start": dates.group(1),
                            "end": dates.group(2), "bullets": []})
            pending = []
        elif entries and entries[-1]["bullets"] and (line[0].islower() or len(entries[-1]["bullets"][-1]) > 80 and not pending):
            entries[-1]["bullets"][-1] += f" {line}"  # wrapped bullet
        elif entries and not entries[-1]["bullets"] and len(entries[-1]["heading"]) < 2 and len(line) < 90:
            entries[-1]["heading"].append(line)
        elif entries and not entries[-1]["bullets"]:
            entries[-1]["bullets"].append(line)
        else:
            pending.append(line)
    if pending and not entries:
        entries.append({"heading": pending[:2], "start": "", "end": "", "bullets": pending[2:]})
    return entries[:15]


def _two(heading: list[str]) -> tuple[str, str]:
    parts = [p.strip() for h in heading for p in re.split(r"\s+[|•–—]\s+|\s+at\s+|\t+", h) if p.strip()]
    if len(parts) == 1 and ", " in parts[0]:
        parts = parts[0].split(", ", 1)
    return (parts[0] if parts else "")[:150], ", ".join(parts[1:])[:150]


def to_draft(head: list[str], sections: dict[str, list[str]], contact: dict, skills: list[str]) -> dict:
    """A starting point for the resume maker. The candidate reviews and corrects it."""
    def is_contact(line: str) -> bool:
        return bool(EMAIL.search(line) or PHONE.search(line) or LINK.search(line))

    plain = [l for l in head if not is_contact(l)]
    name = plain[0] if plain and len(plain[0]) <= 60 and not re.search(r"\d", plain[0]) else ""
    headline = plain[1] if name and len(plain) > 1 and len(plain[1]) <= 90 else ""
    summary = " ".join(sections.get("summary") or [l for l in plain[2:] if len(l) > 60])
    experience, education = [], []
    for e in _entries(sections.get("experience", [])):
        title, company = _two(e["heading"])
        experience.append({"title": title, "company": company, "start": e["start"], "end": e["end"],
                           "bullets": [b[:400] for b in e["bullets"][:12]]})
    for e in _entries(sections.get("education", [])):
        degree, school = _two(e["heading"])
        education.append({"degree": degree, "school": school, "start": e["start"], "end": e["end"],
                          "details": " ".join(e["bullets"])[:300]})
    split_list = lambda ls: [i for l in ls for i in (x.strip(" .") for x in re.split(r"[,;|•]", BULLET.sub("", l))) if i][:20]
    projects = [{"name": _two(e["heading"])[0], "link": "", "bullets": [b[:400] for b in e["bullets"][:8]]}
                for e in _entries(sections.get("projects", []))]
    return {
        "name": name[:100], "headline": headline[:120], "email": contact["email"] or "", "phone": contact["phone"] or "",
        "location": "", "links": contact["links"][:5], "summary": summary[:1200], "experience": experience,
        "projects": projects, "education": education, "skills": skills[:60],
        "certifications": [BULLET.sub("", l)[:150] for l in sections.get("certifications", [])][:15],
        "languages": [l[:60] for l in split_list(sections.get("languages", []))],
    }
