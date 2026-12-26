"""Renders a resume as a single-column PDF or Word file that hiring software can read."""
import io
import os
import re
import tempfile
from functools import lru_cache
from pathlib import Path
from typing import Annotated

from docx import Document
from docx.shared import Mm, Pt, RGBColor
from docx.enum.text import WD_TAB_ALIGNMENT
from fpdf import FPDF
from fontTools import subset
from fontTools.ttLib import TTFont
from pydantic import BaseModel, BeforeValidator, ConfigDict, Field

FONT_DIR = Path(os.getenv("RESUME_FONT_DIR", "/usr/share/fonts/seekers"))
_CONTROL = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f\ufffe\uffff\ud800-\udfff]")


def _clean(value):
    if value is None:
        return ""
    return re.sub(r"[ \t]+", " ", _CONTROL.sub("", value)).strip() if isinstance(value, str) else value


def Text(limit: int):
    return Annotated[str, BeforeValidator(_clean), Field(default="", max_length=limit)]


class Section(BaseModel):
    model_config = ConfigDict(extra="ignore")


class Experience(Section):
    title: Text(150)
    company: Text(150)
    location: Text(100)
    start: Text(30)
    end: Text(30)
    bullets: list[Text(600)] = Field(default=[], max_length=20)


class Education(Section):
    degree: Text(150)
    school: Text(150)
    location: Text(100)
    start: Text(30)
    end: Text(30)
    details: Text(500)


class Project(Section):
    name: Text(150)
    link: Text(300)
    bullets: list[Text(600)] = Field(default=[], max_length=12)


class Resume(Section):
    name: Annotated[str, BeforeValidator(_clean), Field(min_length=1, max_length=100)]
    headline: Text(150)
    email: Text(200)
    phone: Text(50)
    location: Text(150)
    links: list[Text(300)] = Field(default=[], max_length=8)
    summary: Text(2000)
    experience: list[Experience] = Field(default=[], max_length=20)
    projects: list[Project] = Field(default=[], max_length=15)
    education: list[Education] = Field(default=[], max_length=10)
    skills: list[Text(80)] = Field(default=[], max_length=100)
    certifications: list[Text(200)] = Field(default=[], max_length=25)
    languages: list[Text(80)] = Field(default=[], max_length=20)


class UnsupportedCharacters(Exception):
    def __init__(self, characters: str):
        super().__init__(characters)
        self.characters = characters


def layout(r: Resume) -> list[tuple]:
    """The document as (kind, text, right-aligned text), so both formats stay identical."""
    out: list[tuple] = [("name", r.name, "")]
    if r.headline:
        out.append(("headline", r.headline, ""))
    contact = [v for v in (r.email, r.phone, r.location, *r.links) if v]
    if contact:
        out.append(("contact", " | ".join(contact), ""))
    dates = lambda x: " - ".join(v for v in (x.start, x.end) if v)
    join = lambda *v: ", ".join(x for x in v if x)
    bullets = lambda items: [("bullet", b, "") for b in items if b]

    def section(title: str, rows: list[tuple]):
        if rows:
            out.extend([("section", title, ""), *rows])

    section("Summary", [("text", p, "") for p in r.summary.split("\n") if p.strip()])
    section("Experience", [row for e in r.experience if e.title or e.company or any(e.bullets) for row in (
        ("entry", e.title or e.company, dates(e)),
        *([("sub", join(e.company if e.title else "", e.location), "")] if (e.title and e.company) or e.location else []),
        *bullets(e.bullets))])
    section("Projects", [row for p in r.projects if p.name or any(p.bullets) for row in (
        ("entry", p.name or "Project", ""), *([("sub", p.link, "")] if p.link else []), *bullets(p.bullets))])
    section("Education", [row for e in r.education if e.degree or e.school for row in (
        ("entry", e.degree or e.school, dates(e)),
        *([("sub", join(e.school if e.degree else "", e.location), "")] if (e.degree and e.school) or e.location else []),
        *([("text", e.details, "")] if e.details else []))])
    section("Skills", [("text", ", ".join(s for s in r.skills if s), "")] if any(r.skills) else [])
    section("Certifications", bullets(r.certifications))
    section("Languages", [("text", ", ".join(l for l in r.languages if l), "")] if any(r.languages) else [])
    return out


@lru_cache
def _supported() -> frozenset[int]:
    points: set[int] = set()
    for name in ("NotoSans-Regular.ttf", "NotoSansBengali-Regular.ttf"):
        with TTFont(FONT_DIR / name, lazy=True) as font:
            points |= set(font.getBestCmap())
    return frozenset(points)


# English, western European and punctuation characters: enough for most resumes
_COMMON = frozenset([*range(0x20, 0x7F), *range(0xA0, 0x180), *range(0x2010, 0x2027), 0x2030, 0x2039, 0x203A, 0x20AC, 0x2122])


@lru_cache
def _small_fonts() -> Path:
    """Noto Sans cut down to the common characters. The PDF library reads the whole font for every
    document, which took most of the time with the full fonts."""
    folder = Path(tempfile.mkdtemp(prefix="resume-fonts-"))
    for name in ("NotoSans-Regular.ttf", "NotoSans-Bold.ttf"):
        with TTFont(FONT_DIR / name) as font:
            options = subset.Options(hinting=False, layout_features=[], notdef_outline=True, drop_tables=["GSUB", "GPOS", "GDEF"])
            cutter = subset.Subsetter(options)
            cutter.populate(unicodes=_COMMON)
            cutter.subset(font)
            font.save(folder / name)
    return folder


def render_pdf(r: Resume) -> bytes:
    rows = layout(r)
    text = "".join(t + right for _, t, right in rows)
    unknown = sorted({c for c in text if ord(c) not in _supported() and c not in "\n\u200c\u200d"})
    if unknown:
        raise UnsupportedCharacters("".join(unknown[:10]))

    pdf = FPDF(format="A4")
    pdf.set_margins(18, 16, 18)
    pdf.set_auto_page_break(True, 16)
    latin = _small_fonts() if all(ord(c) in _COMMON or c == "\n" for c in text + "•") else FONT_DIR
    pdf.add_font("Noto", "", latin / "NotoSans-Regular.ttf")
    pdf.add_font("Noto", "B", latin / "NotoSans-Bold.ttf")
    if latin == FONT_DIR:
        pdf.add_font("Bengali", "", FONT_DIR / "NotoSansBengali-Regular.ttf")
        pdf.add_font("Bengali", "B", FONT_DIR / "NotoSansBengali-Bold.ttf")
        pdf.set_fallback_fonts(["Bengali"], exact_match=True)
    # Bengali needs shaping to join letters. Latin text stays unshaped so it copies out exactly.
    if any("\u0980" <= c <= "\u09ff" for c in text):
        pdf.set_text_shaping(True, features={"liga": False, "clig": False, "dlig": False})
    pdf.set_title(f"{r.name} - Resume")
    pdf.set_author(r.name)
    pdf.add_page()

    def write(value: str, size: float, style: str = "", height: float = 5, color: int = 25):
        pdf.set_font("Noto", style, size)
        pdf.set_text_color(color)
        pdf.multi_cell(0, height, value, align="L", new_x="LMARGIN", new_y="NEXT")

    for kind, value, right in rows:
        if kind == "name":
            write(value, 20, "B", 9)
        elif kind == "headline":
            write(value, 12, "", 6, 60)
        elif kind == "contact":
            write(value, 9.5, "", 5, 60)
        elif kind == "section":
            if pdf.will_page_break(22):  # never leave a heading alone at the foot of a page
                pdf.add_page()
            pdf.ln(3.5)
            write(value, 12, "B", 6)
            pdf.set_draw_color(150)
            pdf.line(pdf.l_margin, pdf.get_y(), pdf.w - pdf.r_margin, pdf.get_y())
            pdf.ln(1.5)
        elif kind == "entry":
            if pdf.will_page_break(14):
                pdf.add_page()
            pdf.set_font("Noto", "", 9.5)
            width = pdf.get_string_width(right) + 3 if right else 0
            top = pdf.get_y()
            pdf.set_font("Noto", "B", 10.5)
            pdf.set_text_color(25)
            pdf.multi_cell(pdf.epw - width, 5.3, value, align="L", new_x="LMARGIN", new_y="NEXT")
            bottom, page = pdf.get_y(), pdf.page
            if right:
                pdf.set_xy(pdf.w - pdf.r_margin - width, top)
                pdf.set_font("Noto", "", 9.5)
                pdf.set_text_color(60)
                pdf.cell(width, 5.3, right, align="R")
                pdf.page = page
                pdf.set_xy(pdf.l_margin, bottom)
        elif kind == "sub":
            write(value, 10, "", 5, 60)
        elif kind == "bullet":
            pdf.set_font("Noto", "", 10)
            pdf.set_text_color(25)
            if pdf.will_page_break(5):
                pdf.add_page()
            pdf.cell(5, 5, "•")
            pdf.multi_cell(pdf.epw - 5, 5, value, align="L", new_x="LMARGIN", new_y="NEXT")
        else:
            write(value, 10)
        if kind in ("bullet", "sub", "text"):
            pdf.ln(0.5)
    return bytes(pdf.output())


def render_docx(r: Resume) -> bytes:
    doc = Document()
    page = doc.sections[0]
    page.page_width, page.page_height = Mm(210), Mm(297)
    page.left_margin = page.right_margin = Mm(18)
    page.top_margin = page.bottom_margin = Mm(16)
    body = doc.styles["Normal"]
    body.font.name, body.font.size = "Calibri", Pt(10.5)
    body.paragraph_format.space_after = Pt(2)
    for level, size in ((1, 12.5), (2, 11)):
        style = doc.styles[f"Heading {level}"]
        style.font.name, style.font.size, style.font.bold = "Calibri", Pt(size), True
        style.font.color.rgb = RGBColor(25, 25, 25)
        style.element.rPr.rFonts.attrib.clear()
        style.element.rPr.rFonts.set("{http://schemas.openxmlformats.org/wordprocessingml/2006/main}ascii", "Calibri")
        style.element.rPr.rFonts.set("{http://schemas.openxmlformats.org/wordprocessingml/2006/main}hAnsi", "Calibri")
        style.paragraph_format.space_before = Pt(10 if level == 1 else 5)
        style.paragraph_format.space_after = Pt(2 if level == 1 else 0)
    doc.core_properties.title = f"{r.name} - Resume"
    doc.core_properties.author = r.name

    for kind, value, right in layout(r):
        if kind == "name":
            run = doc.add_paragraph().add_run(value)
            run.bold, run.font.size = True, Pt(20)
        elif kind == "headline":
            doc.add_paragraph().add_run(value).font.size = Pt(12)
        elif kind == "section":
            doc.add_heading(value, 1)
        elif kind == "entry":
            p = doc.add_heading(value, 2)
            if right:
                p.paragraph_format.tab_stops.add_tab_stop(Mm(174), WD_TAB_ALIGNMENT.RIGHT)
                run = p.add_run(f"\t{right}")
                run.bold, run.font.size = False, Pt(10)
        elif kind == "bullet":
            doc.add_paragraph(value, style="List Bullet")
        else:
            doc.add_paragraph(value)
    out = io.BytesIO()
    doc.save(out)
    return out.getvalue()
