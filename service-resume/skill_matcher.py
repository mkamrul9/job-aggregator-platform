"""Skill recognition using the vocabulary shared with the job collector (contracts/skills.json)."""
import json
import re
from pathlib import Path

import spacy
from spacy.matcher import PhraseMatcher

VOCABULARY = json.loads((Path(__file__).parent / "skills.json").read_text(encoding="utf-8"))
SKILLS = sorted([*VOCABULARY["skills"], *VOCABULARY["contextual"]])

# Only the tokenizer is needed to match phrases, so no statistical model is loaded
nlp = spacy.blank("en")
nlp.max_length = 2_000_000

_by_lower: dict[str, str] = {}
for _name, _aliases in VOCABULARY["skills"].items():
    for _phrase in (_name, *_aliases):
        _by_lower[_phrase.lower()] = _name
for _alias, _name in VOCABULARY["contextual_aliases"].items():
    _by_lower[_alias.lower()] = _name
_exact: dict[str, str] = VOCABULARY["case_sensitive"]

_matcher = PhraseMatcher(nlp.vocab, attr="LOWER")
_matcher.add("SKILL", [nlp.make_doc(p) for p in _by_lower])
_exact_matcher = PhraseMatcher(nlp.vocab, attr="ORTH")
_exact_matcher.add("SKILL", [nlp.make_doc(p) for p in _exact])

# "Go", "R" and "C" are ordinary words or initials unless they sit in a list of skills
_contextual = re.compile(
    r"(?:[,/(|•:]\s*(?:and\s+|or\s+)?|\b(?:in|with|using|like|include|includes|including)\s+)"
    r"(Go|R|C)(?=\s*[,/)|.;]|\s+(?:and|or)\b|\s*$)",
    re.MULTILINE,
)
_go_first = re.compile(r"\bGo\s*[,/|]\s*(?:Python|Java|Rust|TypeScript|Docker|React|C\+\+|Node|Postgres|FastAPI)")


def find_skills(text: str) -> list[str]:
    if not text:
        return []
    doc = nlp.make_doc(text[: nlp.max_length])
    found = {_by_lower[doc[s:e].text.lower()] for _, s, e in _matcher(doc) if doc[s:e].text.lower() in _by_lower}
    found |= {_exact[doc[s:e].text] for _, s, e in _exact_matcher(doc)}
    found |= set(_contextual.findall(text))
    if _go_first.search(text):
        found.add("Go")
    return sorted(found)
