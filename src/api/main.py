"""FastAPI service backing the medical tender web UI."""

import json
import shutil
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Literal, Optional

from fastapi import BackgroundTasks, FastAPI, HTTPException, UploadFile, File
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, ValidationError

from src.extraction.extractor import ExtractionError, extract_tender
from src.extraction.schemas import TenderExtraction


ROOT = Path(__file__).resolve().parents[2]

UPLOAD_DIR = ROOT / "data" / "uploads"

RESULT_DIR = ROOT / "data" / "extractions"

SAMPLE_PATH = ROOT / "tests" / "validated_output.json"


app = FastAPI(
    title="Medical Tender AI",
    description=(
        "Extract technical requirements from medical tender documents."
    ),
    version="0.1.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ============================================================
# Job models
# ============================================================


JobStatus = Literal["pending", "running", "succeeded", "failed"]


class Job(BaseModel):

    id: str

    filename: str

    status: JobStatus = "pending"

    created_at: str

    finished_at: Optional[str] = None

    error: Optional[str] = None

    result: Optional[TenderExtraction] = None


class JobSummary(BaseModel):
    """A job without its (large) extraction payload."""

    id: str

    filename: str

    status: JobStatus

    created_at: str

    finished_at: Optional[str] = None

    error: Optional[str] = None

    product_count: int = 0

    requirement_count: int = 0


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _job_path(job_id: str) -> Path:
    return RESULT_DIR / f"{job_id}.json"


def _save_job(job: Job) -> None:
    RESULT_DIR.mkdir(parents=True, exist_ok=True)
    _job_path(job.id).write_text(
        job.model_dump_json(indent=2), encoding="utf-8"
    )


def _load_job(job_id: str) -> Job:
    path = _job_path(job_id)

    if not path.exists():
        raise HTTPException(status_code=404, detail="Extraction not found")

    return Job.model_validate_json(path.read_text(encoding="utf-8"))


def _summarize(job: Job) -> JobSummary:
    products = job.result.products if job.result else []

    return JobSummary(
        **job.model_dump(exclude={"result"}),
        product_count=len(products),
        requirement_count=sum(
            len(product.technical_requirements) for product in products
        ),
    )


# ============================================================
# Extraction worker
# ============================================================


def _run_extraction(job_id: str, pdf_path: Path) -> None:

    job = _load_job(job_id)
    job.status = "running"
    _save_job(job)

    try:
        extraction, _raw = extract_tender(str(pdf_path))

    except (ExtractionError, ValidationError) as error:
        job.status = "failed"
        job.error = str(error)

    except Exception as error:  # noqa: BLE001 - surface any upstream failure
        job.status = "failed"
        job.error = f"{type(error).__name__}: {error}"

    else:
        job.status = "succeeded"
        job.result = extraction

    job.finished_at = _now()
    _save_job(job)


# ============================================================
# Routes
# ============================================================


@app.get("/api/health")
def health() -> dict:
    """Report whether live extraction is configured."""

    import os

    from dotenv import load_dotenv

    load_dotenv()

    return {
        "status": "ok",
        "gemini_configured": bool(os.getenv("GEMINI_API_KEY")),
        "sample_available": SAMPLE_PATH.exists(),
    }


@app.post("/api/extractions", response_model=JobSummary, status_code=202)
async def create_extraction(
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
) -> JobSummary:
    """Accept a tender PDF and start extraction in the background."""

    if not (file.filename or "").lower().endswith(".pdf"):
        raise HTTPException(
            status_code=400, detail="Only PDF tenders are supported"
        )

    job_id = uuid.uuid4().hex[:12]

    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

    pdf_path = UPLOAD_DIR / f"{job_id}.pdf"

    with pdf_path.open("wb") as target:
        shutil.copyfileobj(file.file, target)

    job = Job(id=job_id, filename=file.filename, created_at=_now())
    _save_job(job)

    background_tasks.add_task(_run_extraction, job_id, pdf_path)

    return _summarize(job)


@app.get("/api/extractions", response_model=list[JobSummary])
def list_extractions() -> list[JobSummary]:
    """List past extractions, newest first."""

    RESULT_DIR.mkdir(parents=True, exist_ok=True)

    jobs = []

    for path in RESULT_DIR.glob("*.json"):
        try:
            jobs.append(
                _summarize(
                    Job.model_validate_json(path.read_text(encoding="utf-8"))
                )
            )
        except ValidationError:
            continue

    return sorted(jobs, key=lambda job: job.created_at, reverse=True)


@app.get("/api/extractions/sample", response_model=Job)
def sample_extraction() -> Job:
    """Return a stored extraction, so the UI is demoable without an API key."""

    if not SAMPLE_PATH.exists():
        raise HTTPException(status_code=404, detail="No sample available")

    extraction = TenderExtraction.model_validate(
        json.loads(SAMPLE_PATH.read_text(encoding="utf-8"))
    )

    return Job(
        id="sample",
        filename="tender.pdf (sample)",
        status="succeeded",
        created_at=_now(),
        finished_at=_now(),
        result=extraction,
    )


@app.get("/api/extractions/{job_id}", response_model=Job)
def get_extraction(job_id: str) -> Job:
    """Return one extraction, including its full result when finished."""

    return _load_job(job_id)
