import io

import pytest
from docx import Document
from fastapi.testclient import TestClient

import main
from documents import read_docx, read_pdf
from skill_matcher import find_skills

client = TestClient(main.app)

RESUME = {
    "name": "Nadia Rahman",
    "headline": "Senior Backend Engineer",
    "email": "nadia@example.com",
    "phone": "+880 1712-345678",
    "location": "Dhaka, Bangladesh",
    "links": ["linkedin.com/in/nadia-rahman", "https://github.com/nadia"],
    "summary": "Backend engineer with 8 years of experience designing reliable payment systems.",
    "experience": [
        {"title": "Senior Backend Engineer", "company": "Acme Pay", "location": "Dhaka", "start": "Jan 2021", "end": "Present",
         "bullets": ["Led a team of 5 engineers building payment APIs in Python and Go",
                     "Reduced checkout latency by 40% through efficient query design and Redis caching",
                     "Designed event pipelines on Kafka handling 2 million messages a day"]},
        {"title": "Software Engineer", "company": "Beta Ltd", "start": "Mar 2017", "end": "Dec 2020",
         "bullets": ["Built Django services used by 300 merchants", "Automated releases with Docker and CI/CD"]},
    ],
    "projects": [{"name": "Open Ledger", "link": "https://github.com/nadia/ledger", "bullets": ["Created an accounting library"]}],
    "education": [{"degree": "BSc in Computer Science", "school": "University of Dhaka", "start": "2013", "end": "2017"}],
    "skills": ["Python", "Go", "PostgreSQL", "Kafka", "Redis", "Docker", "Django"],
    "languages": ["Bengali", "English"],
}
JOB = """We need a Backend Engineer with Python, Go and PostgreSQL. You will run Kubernetes on AWS.
Python is our main language and Kubernetes runs everything. Terraform is a plus."""


def render(fmt, **changes):
    return client.post(f"/render/{fmt}", json={**RESUME, **changes})


def analyze(content=None, name="cv.pdf", **data):
    files = {"file": (name, io.BytesIO(content))} if content else None
    return client.post("/ats/analyze", files=files, data=data)


@pytest.mark.parametrize("fmt", ["pdf", "docx"])
def test_made_resume_reads_back_completely(fmt):
    res = render(fmt)
    assert res.status_code == 200, res.text
    assert f'filename="Nadia_Rahman_Resume.{fmt}"' in res.headers["content-disposition"]
    text = " ".join((read_pdf if fmt == "pdf" else read_docx)(res.content)["text"].split())
    for expected in ["Nadia Rahman", "nadia@example.com", "+880 1712-345678", "Jan 2021 - Present", "efficient query design",
                     "University of Dhaka", "Python, Go, PostgreSQL", "Open Ledger"]:
        assert expected in text, expected

    report = analyze(res.content, f"cv.{fmt}").json()
    assert report["score"] >= 80, report["checks"]
    assert report["found"]["email"] == "nadia@example.com"
    assert set(report["found"]["sections"]) >= {"summary", "experience", "projects", "education", "skills"}
    draft = report["draft"]
    assert (draft["name"], draft["headline"]) == ("Nadia Rahman", "Senior Backend Engineer")
    assert [(e["title"], e["start"], e["end"], len(e["bullets"])) for e in draft["experience"]] == [
        ("Senior Backend Engineer", "Jan 2021", "Present", 3), ("Software Engineer", "Mar 2017", "Dec 2020", 2)]
    assert draft["experience"][0]["company"].startswith("Acme Pay")
    assert draft["education"][0]["degree"] == "BSc in Computer Science"
    assert client.post(f"/render/{fmt}", json=draft).status_code == 200


def test_job_keywords():
    report = analyze(render("pdf").content, job_description=JOB, job_title="Backend Engineer").json()
    kw = report["keywords"]
    assert {"Python", "Go", "PostgreSQL"} <= set(kw["matched"])
    assert kw["missing"][0] == "Kubernetes"  # repeated in the job, so listed first
    assert {"AWS", "Terraform"} <= set(kw["missing"])
    assert 0 < kw["match_rate"] < 100


def test_job_outside_tech_uses_repeated_words():
    job = "Nurse for our dialysis ward. Dialysis patients need care. Ward rounds and dialysis machines. Ward nurse with ward records."
    kw = analyze(resume_text="Registered nurse. Five years on a dialysis unit caring for patients.", job_description=job).json()["keywords"]
    assert "dialysis" in kw["matched"] and "ward" in kw["missing"]


def test_weak_resume_scores_low_and_explains_why():
    report = analyze(resume_text="I am a hard worker looking for any job. I like computers and people.").json()
    assert report["score"] < 35
    failed = [c for c in report["checks"] if c["status"] != "pass"]
    assert {"contact", "sections", "bullets", "length"} <= {c["id"] for c in failed}
    assert all(c["fix"] for c in failed)


def test_bengali_and_unsupported_characters():
    res = render("pdf", name="নাদিয়া রহমান", summary="ঢাকায় আট বছরের অভিজ্ঞতা।")
    assert res.status_code == 200, res.text
    assert "Senior Backend Engineer" in read_pdf(res.content)["text"]
    assert 'filename="Resume.pdf"' in res.headers["content-disposition"]
    res = render("pdf", summary="日本語")
    assert res.status_code == 422 and "UNSUPPORTED_CHARACTERS" in res.json()["detail"]
    assert "日本語" in read_docx(render("docx", summary="日本語").content)["text"]


def test_long_resume_and_control_characters():
    jobs = [{**RESUME["experience"][0], "title": f"Role {i}", "bullets": ["Built\x0b things " * 20] * 8} for i in range(12)]
    for fmt in ("pdf", "docx"):
        res = render(fmt, experience=jobs)
        assert res.status_code == 200
        text = (read_pdf if fmt == "pdf" else read_docx)(res.content)["text"]
        assert all(f"Role {i}" in text for i in range(12))


def test_input_limits():
    assert render("pdf", name=" ").status_code == 422
    assert render("pdf", summary="x" * 3000).status_code == 422
    assert client.post("/render/exe", json=RESUME).status_code == 422
    assert analyze().status_code == 400
    assert analyze(b"\x89PNG....", "photo.png").status_code == 415
    assert analyze(b"PK\x03\x04broken", "cv.docx").status_code == 422
    assert analyze(b"%PDF" + b"0" * (10 * 1024 * 1024 + 1)).status_code == 413


def test_word_document_with_tables_is_flagged():
    doc = Document()
    for _ in range(3):
        doc.add_table(1, 2).cell(0, 0).text = "Python developer"
    buffer = io.BytesIO()
    doc.save(buffer)
    report = analyze(buffer.getvalue(), "cv.docx").json()
    assert next(c for c in report["checks"] if c["id"] == "readable")["status"] == "warn"
    assert "Python" in report["found"]["skills"]


def test_refuses_quickly_when_busy(monkeypatch):
    import threading
    monkeypatch.setattr(main, "_slots", threading.BoundedSemaphore(1))
    main._slots.acquire()
    res = render("pdf")
    assert res.status_code == 503 and res.headers["retry-after"] == "3"


def test_skill_vocabulary_edge_cases():
    assert find_skills("Skills: Go, C++, Node.js, React/TypeScript, k8s") == ["C++", "Go", "Kubernetes", "Node.js", "React", "TypeScript"]
    assert find_skills("I excel at go to market and swift replies") == []
    assert "Microsoft Excel" in find_skills("Advanced Excel")
