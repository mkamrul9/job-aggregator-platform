"""Reads the text of uploaded resumes (PDF, Word, plain text) within strict limits."""
import io
import zipfile

from docx import Document
from docx.oxml.ns import qn
from pypdf import PdfReader

MAX_FILE_BYTES = 10 * 1024 * 1024
MAX_UNZIPPED_BYTES = 50 * 1024 * 1024


class DocumentError(Exception):
    def __init__(self, code: str, message: str, **details):
        super().__init__(message)
        self.code = code
        self.message = message
        self.details = details


def read_pdf(data: bytes, max_pages: int = 50) -> dict:
    if not data.startswith(b"%PDF"):
        raise DocumentError("INVALID_PDF_SIGNATURE", "Document does not start with valid %PDF header.")
    if len(data) > MAX_FILE_BYTES:
        raise DocumentError("FILE_TOO_LARGE", "File size exceeds the 10MB limit.")
    try:
        reader = PdfReader(io.BytesIO(data))
        if reader.is_encrypted:
            raise DocumentError("ENCRYPTED_PDF", "Document is password protected or encrypted.")
        total = len(reader.pages)
        pages = []
        for page in reader.pages[:max_pages]:
            try:
                pages.append((page.extract_text() or "").strip())
            except Exception:
                continue
    except DocumentError:
        raise
    except Exception as e:
        raise DocumentError("MALFORMED_PDF", f"Malformed PDF structure: {e}") from e

    counts = {"total_pages": total, "pages_processed": min(total, max_pages)}
    text = "\n".join(p for p in pages if p)
    if not text:
        if total > max_pages:
            raise DocumentError(
                "PAGE_LIMIT_EXCEEDED",
                f"Document has {total} pages exceeding supported {max_pages}-page ceiling, "
                f"with no selectable text found in the first {max_pages} pages.",
                **counts,
            )
        raise DocumentError(
            "SCANNED_PDF_NO_TEXT",
            "No selectable text layer found. This looks like a scan or a picture, which hiring software "
            "cannot read either. Export your resume as a PDF from the program it was written in.",
            **counts,
        )
    return {"text": text, "kind": "pdf", **counts}


def read_docx(data: bytes) -> dict:
    try:
        with zipfile.ZipFile(io.BytesIO(data)) as z:
            if sum(i.file_size for i in z.infolist()) > MAX_UNZIPPED_BYTES:
                raise DocumentError("FILE_TOO_LARGE", "The Word document is too large when unpacked.")
        doc = Document(io.BytesIO(data))
    except DocumentError:
        raise
    except Exception as e:
        raise DocumentError("MALFORMED_DOCX", "This file could not be opened as a Word document.") from e

    lines = []
    for p in doc.element.body.iter(qn("w:p")):  # includes paragraphs inside tables
        line = "".join(
            (n.text or "") if n.tag == qn("w:t") else "\n" if n.tag == qn("w:br") else "\t"
            for n in p.iter(qn("w:t"), qn("w:br"), qn("w:tab"))
        ).strip()
        if not line:
            continue
        is_bullet = p.find(f".//{qn('w:numPr')}") is not None or "List" in str(
            (p.find(f".//{qn('w:pStyle')}").get(qn("w:val")) if p.find(f".//{qn('w:pStyle')}") is not None else "")
        )
        lines.append(f"• {line}" if is_bullet else line)
    text = "\n".join(lines)
    if not text:
        raise DocumentError("NO_TEXT", "The Word document contains no text.")
    text_boxes = sum(1 for _ in doc.element.body.iter(qn("w:txbxContent")))
    return {"text": text, "kind": "docx", "total_pages": None, "tables": len(doc.tables), "text_boxes": text_boxes}


def read_document(data: bytes, filename: str = "") -> dict:
    if len(data) > MAX_FILE_BYTES:
        raise DocumentError("FILE_TOO_LARGE", "File size exceeds the 10MB limit.")
    if data.startswith(b"%PDF"):
        return read_pdf(data)
    if data.startswith(b"PK\x03\x04"):
        return read_docx(data)
    if filename.lower().endswith(".txt"):
        text = data.decode("utf-8", errors="replace").strip()
        if text:
            return {"text": text, "kind": "txt", "total_pages": None}
    raise DocumentError("UNSUPPORTED_FILE", "Upload a PDF, a Word document (.docx) or a text file (.txt).")
