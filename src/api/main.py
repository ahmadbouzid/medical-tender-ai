"""FastAPI service backing the medical tender web UI."""

import json
import shutil
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Literal, Optional

from fastapi import BackgroundTasks, FastAPI, HTTPException, UploadFile, File
from fastapi.responses import FileResponse
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, ValidationError

from src.database.catalog import load_catalog
from src.database.db import DB_PATH, connect
from src.database.owner_specs import OwnerAttribute, save_owner_attribute
from src.extraction.corrections import (
    CorrectedRequirement,
    ItemCorrection,
    ItemView,
    TenderCorrections,
    apply_correction,
    as_correction,
    as_product,
    effective_extraction,
    effective_item,
    is_added,
    item_count,
    item_view,
)
from src.extraction.extractor import ExtractionError, extract_tender
from src.extraction.schemas import TechnicalRequirement, TenderExtraction
from src.matching.decision import DecisionReport, OwnerDecision, Verdict, build_decision
from src.matching.engine import (
    MatchingReport,
    ProductSummary,
    Status,
    match_tender,
    similar_product_of_other_type,
)


ROOT = Path(__file__).resolve().parents[2]

UPLOAD_DIR = ROOT / "data" / "uploads"

RESULT_DIR = ROOT / "data" / "extractions"

SAMPLE_PATH = ROOT / "tests" / "validated_output.json"

SAMPLE_PDF_PATH = ROOT / "data" / "raw" / "tender.pdf"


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

    # Item index -> product key chosen by the owner, or None for "no product".
    match_overrides: dict[int, Optional[str]] = {}

    # Item index -> product key the owner confirmed as the right match.
    match_confirmations: dict[int, str] = {}

    # The owner's verdict override and note for the decision report.
    decision: OwnerDecision = OwnerDecision()

    # The owner's corrections to the extraction; result stays as Gemini made it.
    corrections: TenderCorrections = TenderCorrections()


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
        raise HTTPException(status_code=404, detail="This tender was not found")

    return Job.model_validate_json(path.read_text(encoding="utf-8"))


def _summarize(job: Job) -> JobSummary:
    products = job.result.products if job.result else []

    return JobSummary(
        **job.model_dump(exclude={"result", "match_overrides", "match_confirmations", "decision", "corrections"}),
        product_count=len(products),
        requirement_count=sum(
            len(product.technical_requirements) for product in products
        ),
    )


# ============================================================
# Extraction worker
# ============================================================


def catalog_types(catalog) -> dict[str, list[str]]:
    """Product type -> catalog designations, used as examples for the model."""

    types: dict[str, list[str]] = {}
    for product in catalog:
        types.setdefault(product.product_type, []).append(product.designation)
    return types


def _run_extraction(job_id: str, pdf_path: Path) -> None:

    job = _load_job(job_id)
    job.status = "running"
    _save_job(job)

    try:
        catalog = _catalog() if DB_PATH.exists() else []

        extraction, _raw = extract_tender(
            str(pdf_path),
            known_parameters=sorted(
                {attribute.name for product in catalog for attribute in product.attributes}
            ),
            product_types=catalog_types(catalog),
        )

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
            status_code=400, detail="Please upload the tender as a PDF file"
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
        raise HTTPException(status_code=404, detail="The example tender is not available")

    extraction = TenderExtraction.model_validate(
        json.loads(SAMPLE_PATH.read_text(encoding="utf-8"))
    )

    return Job(
        id="sample",
        filename="Example tender",
        status="succeeded",
        created_at=_now(),
        finished_at=_now(),
        result=extraction,
    )


@app.get("/api/extractions/{job_id}", response_model=Job)
def get_extraction(job_id: str) -> Job:
    """Return one extraction, including its full result when finished."""

    return _load_job(job_id)


# ============================================================
# Product catalog and matching
# ============================================================


class MatchOverride(BaseModel):

    product_key: Optional[str] = None


def _catalog():
    if not DB_PATH.exists():
        raise HTTPException(
            status_code=503,
            detail=(
                "Your product catalog is not set up yet. "
                "Ask whoever installed the app to load it."
            ),
        )

    connection = connect()
    try:
        return load_catalog(connection)
    finally:
        connection.close()


def _finished_job(job_id: str) -> Job:
    job = sample_extraction() if job_id == "sample" else _load_job(job_id)

    if job.status != "succeeded" or job.result is None:
        raise HTTPException(status_code=409, detail="This tender is still being read")

    return job


def _matching(job: Job, catalog=None) -> MatchingReport:
    return match_tender(
        effective_extraction(job.result, job.corrections),
        catalog if catalog is not None else _catalog(),
        job.match_overrides,
        job.match_confirmations,
        job.corrections.excluded,
    )


def _editable_job(job_id: str, item_index: int) -> Job:
    if job_id == "sample":
        raise HTTPException(status_code=400, detail="The example tender can't be changed")

    job = _finished_job(job_id)

    if not 0 <= item_index < item_count(job.result, job.corrections):
        raise HTTPException(status_code=404, detail="Tender item not found")

    return job


@app.get("/api/products", response_model=list[ProductSummary])
def list_products() -> list[ProductSummary]:
    """Catalog products, for choosing a match by hand."""

    return [
        ProductSummary(**product.model_dump(include=set(ProductSummary.model_fields)))
        for product in _catalog()
    ]


@app.get("/api/extractions/{job_id}/matching", response_model=MatchingReport)
def get_matching(job_id: str) -> MatchingReport:
    """Match every tender item against the catalog with the fixed rules."""

    return _matching(_finished_job(job_id))


@app.put("/api/extractions/{job_id}/matching/{item_index}", response_model=MatchingReport)
def set_match(job_id: str, item_index: int, choice: MatchOverride) -> MatchingReport:
    """Record the owner's product choice (or 'no product') for one item."""

    job = _editable_job(job_id, item_index)

    if choice.product_key is not None and choice.product_key not in {
        product.key for product in _catalog()
    }:
        raise HTTPException(status_code=404, detail="Product not found")

    job.match_overrides[item_index] = choice.product_key
    job.match_confirmations.pop(item_index, None)
    _save_job(job)

    return _matching(job)


@app.delete("/api/extractions/{job_id}/matching/{item_index}", response_model=MatchingReport)
def reset_match(job_id: str, item_index: int) -> MatchingReport:
    """Go back to the automatic match for one item."""

    job = _editable_job(job_id, item_index)
    job.match_overrides.pop(item_index, None)
    job.match_confirmations.pop(item_index, None)
    _save_job(job)

    return _matching(job)


@app.put(
    "/api/extractions/{job_id}/matching/{item_index}/confirmation",
    response_model=MatchingReport,
)
def confirm_match(job_id: str, item_index: int) -> MatchingReport:
    """The owner confirms a 'To verify' item: the product is right for it."""

    job = _editable_job(job_id, item_index)
    item = next((item for item in _matching(job).items if item.index == item_index), None)

    if item is None or item.product is None or item.status != "to_verify":
        raise HTTPException(
            status_code=409,
            detail="Only items marked 'To verify' with a matched product can be confirmed",
        )

    job.match_confirmations[item_index] = item.product.key
    _save_job(job)

    return _matching(job)


@app.delete(
    "/api/extractions/{job_id}/matching/{item_index}/confirmation",
    response_model=MatchingReport,
)
def unconfirm_match(job_id: str, item_index: int) -> MatchingReport:

    job = _editable_job(job_id, item_index)
    job.match_confirmations.pop(item_index, None)
    _save_job(job)

    return _matching(job)


class ProductSpecification(BaseModel):
    """A value the owner confirms for one of their products."""

    name: str

    value: Optional[bool | float | str] = None

    min: Optional[float] = None

    max: Optional[float] = None

    unit: Optional[str] = None


@app.post("/api/products/{product_key}/specifications", response_model=OwnerAttribute)
def save_product_specification(
    product_key: str, specification: ProductSpecification
) -> OwnerAttribute:
    """Save a specification to the product for this and future tenders."""

    _catalog()

    try:
        attribute = OwnerAttribute(
            product=product_key,
            **specification.model_dump(),
            source="owner",
        )
    except ValidationError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error

    connection = connect()
    try:
        return save_owner_attribute(connection, attribute)
    except KeyError:
        raise HTTPException(status_code=404, detail="Product not found")
    finally:
        connection.close()


# ============================================================
# Decision-support report
# ============================================================


class DecisionInput(BaseModel):

    # None keeps the verdict decided by the rules.
    verdict: Optional[Verdict] = None

    note: str = ""


@app.get("/api/extractions/{job_id}/report", response_model=DecisionReport)
def get_report(job_id: str) -> DecisionReport:
    """Recommend whether to bid, with fixed rules on the current matching."""

    job = _finished_job(job_id)
    return build_decision(_matching(job), job.decision)


@app.put("/api/extractions/{job_id}/report/decision", response_model=DecisionReport)
def save_decision(job_id: str, decision: DecisionInput) -> DecisionReport:
    """Save the owner's verdict override (or none) and note."""

    if job_id == "sample":
        raise HTTPException(status_code=400, detail="The example tender can't be changed")

    job = _finished_job(job_id)
    rule_verdict = build_decision(_matching(job)).rule_verdict

    # Choosing the rules' own verdict is not an override.
    verdict = decision.verdict if decision.verdict != rule_verdict else None

    try:
        job.decision = OwnerDecision(
            verdict=verdict,
            rule_verdict_at_override=rule_verdict if verdict else None,
            note=decision.note.strip(),
            updated_at=_now(),
        )
    except ValidationError as error:
        raise HTTPException(status_code=422, detail="The note is too long (2000 characters max)") from error

    _save_job(job)

    return build_decision(_matching(job), job.decision)


# ============================================================
# Requirements editor
# ============================================================


class RequirementInput(BaseModel):
    """A requirement as the owner edits it; the operator follows from the type."""

    original_index: Optional[int] = None

    parameter: str

    requirement_type: Literal[
        "numeric_minimum", "numeric_maximum", "numeric_exact",
        "numeric_range", "boolean", "categorical",
    ]

    value: Optional[bool | float | str] = None

    min_value: Optional[float] = None

    max_value: Optional[float] = None

    unit: Optional[str] = None

    original_requirement: Optional[str] = None


class ItemInput(BaseModel):

    product_name: str

    product_type: Optional[str] = None

    quantity: Optional[int] = None

    requirements: list[RequirementInput] = []


class FlagInput(BaseModel):

    value: bool


class EditorItem(ItemView):

    match_status: Optional[Status] = None

    matched_product: Optional[str] = None

    # Named like one of your products, but typed differently.
    type_hint: Optional[str] = None

    in_catalog: bool = False


class EditorSummary(BaseModel):

    total: int

    reviewed: int

    in_catalog: int

    in_catalog_reviewed: int

    edited: int

    added: int

    excluded: int

    requirement_changes: int


class EditorState(BaseModel):

    items: list[EditorItem]

    summary: EditorSummary

    product_types: list[str]

    parameters: list[str]

    pdf_available: bool

    editable: bool


OPERATORS = {"numeric_minimum": ">=", "numeric_maximum": "<=", "numeric_exact": "="}


def _blank_to_none(text: Optional[str]) -> Optional[str]:
    return text.strip() if text and text.strip() else None


def _to_correction(data: ItemInput) -> ItemCorrection:
    name = data.product_name.strip()
    if not name:
        raise HTTPException(status_code=422, detail="The item needs a name")
    if data.quantity is not None and data.quantity < 0:
        raise HTTPException(status_code=422, detail="The quantity cannot be negative")

    indexes = [r.original_index for r in data.requirements if r.original_index is not None]
    if len(indexes) != len(set(indexes)):
        raise HTTPException(status_code=422, detail="A requirement appears twice")

    requirements = []
    for position, entry in enumerate(data.requirements, start=1):
        parameter = "_".join(entry.parameter.strip().lower().split())
        if not parameter:
            raise HTTPException(status_code=422, detail=f"Requirement {position} needs a name")

        value = entry.value
        if isinstance(value, str):
            value = value.strip()
            if entry.requirement_type == "categorical" and not value:
                raise HTTPException(
                    status_code=422, detail=f"Requirement {position} ({parameter}) needs a value"
                )

        try:
            requirement = TechnicalRequirement(
                parameter=parameter,
                requirement_type=entry.requirement_type,
                operator=OPERATORS.get(entry.requirement_type),
                value=value,
                min_value=entry.min_value,
                max_value=entry.max_value,
                unit=None if entry.requirement_type == "boolean" else _blank_to_none(entry.unit),
                original_requirement=_blank_to_none(entry.original_requirement),
            )
        except ValidationError as error:
            reason = error.errors()[0]["msg"].removeprefix("Value error, ")
            raise HTTPException(
                status_code=422, detail=f"Requirement {position} ({parameter}): {reason}"
            ) from error

        requirements.append(
            CorrectedRequirement(original_index=entry.original_index, requirement=requirement)
        )

    return ItemCorrection(
        product_name=name,
        product_type=_blank_to_none(data.product_type),
        quantity=data.quantity,
        requirements=requirements,
    )


def _editor_state(job: Job) -> EditorState:
    catalog = _catalog()
    matches = {item.index: item for item in _matching(job, catalog).items}
    corrections = job.corrections

    items = []
    for index in range(item_count(job.result, corrections)):
        view = item_view(job.result, corrections, index)
        match = matches.get(index)

        type_hint = None
        if match is None or match.status == "no_match":
            similar = similar_product_of_other_type(
                effective_item(job.result, corrections, index), catalog
            )
            if similar:
                type_hint = (
                    f"Named like your product “{similar.designation}” "
                    f"({similar.product_type}) — check the product type."
                )

        items.append(
            EditorItem(
                **view.model_dump(),
                match_status=match.status if match else None,
                matched_product=match.product.designation if match and match.product else None,
                type_hint=type_hint,
                in_catalog=bool(type_hint) or (match is not None and match.status != "no_match"),
            )
        )

    active = [item for item in items if not item.excluded]

    return EditorState(
        items=items,
        summary=EditorSummary(
            total=len(active),
            reviewed=sum(item.reviewed for item in active),
            in_catalog=sum(item.in_catalog for item in active),
            in_catalog_reviewed=sum(item.in_catalog and item.reviewed for item in active),
            edited=sum(item.edited for item in active),
            added=sum(item.added for item in active),
            excluded=len(items) - len(active),
            requirement_changes=sum(
                sum(r.change is not None for r in item.requirements) + len(item.removed_requirements)
                for item in active
            ),
        ),
        product_types=sorted({product.product_type for product in catalog}) + ["other"],
        parameters=sorted(
            {attribute.name for product in catalog for attribute in product.attributes}
        ),
        pdf_available=_pdf_path(job.id) is not None,
        editable=job.id != "sample",
    )


def _pdf_path(job_id: str) -> Optional[Path]:
    path = SAMPLE_PDF_PATH if job_id == "sample" else UPLOAD_DIR / f"{job_id}.pdf"
    return path if path.exists() else None


def _save_correction(job: Job, index: int, correction: ItemCorrection) -> None:
    before = effective_item(job.result, job.corrections, index).technical_requirements

    apply_correction(job.result, job.corrections, index, correction)
    job.corrections.reviewed.add(index)

    # A confirmation was given for the old requirements.
    if effective_item(job.result, job.corrections, index).technical_requirements != before:
        job.match_confirmations.pop(index, None)

    _save_job(job)


@app.get("/api/extractions/{job_id}/pdf")
def get_tender_pdf(job_id: str) -> FileResponse:
    """The uploaded tender document, shown next to the editor."""

    path = _pdf_path(job_id)
    if path is None:
        raise HTTPException(status_code=404, detail="The tender PDF is not available")

    return FileResponse(
        path, media_type="application/pdf", content_disposition_type="inline"
    )


@app.get("/api/extractions/{job_id}/editor", response_model=EditorState)
def get_editor(job_id: str) -> EditorState:
    """Every item with the owner's corrections and review progress."""

    return _editor_state(_finished_job(job_id))


@app.put("/api/extractions/{job_id}/items/{item_index}", response_model=EditorState)
def update_item(job_id: str, item_index: int, data: ItemInput) -> EditorState:
    """Save the owner's corrected version of one item."""

    job = _editable_job(job_id, item_index)
    _save_correction(job, item_index, _to_correction(data))

    return _editor_state(job)


@app.delete("/api/extractions/{job_id}/items/{item_index}/changes", response_model=EditorState)
def undo_item_changes(job_id: str, item_index: int) -> EditorState:
    """Go back to what Gemini extracted for one item."""

    job = _editable_job(job_id, item_index)

    if is_added(job.result, item_index):
        raise HTTPException(
            status_code=400, detail="You added this item yourself: exclude it instead"
        )

    _save_correction(job, item_index, as_correction(job.result.products[item_index]))

    return _editor_state(job)


@app.post("/api/extractions/{job_id}/items", response_model=EditorState)
def add_item(job_id: str, data: ItemInput) -> EditorState:
    """Add a tender line the extraction missed."""

    if job_id == "sample":
        raise HTTPException(status_code=400, detail="The example tender can't be changed")

    job = _finished_job(job_id)
    job.corrections.added.append(as_product(_to_correction(data)))
    job.corrections.reviewed.add(item_count(job.result, job.corrections) - 1)
    _save_job(job)

    return _editor_state(job)


@app.put("/api/extractions/{job_id}/items/{item_index}/excluded", response_model=EditorState)
def set_item_excluded(job_id: str, item_index: int, flag: FlagInput) -> EditorState:
    """Exclude a line that is not a real item, or bring it back."""

    job = _editable_job(job_id, item_index)

    if flag.value:
        job.corrections.excluded.add(item_index)
        job.corrections.reviewed.add(item_index)
    else:
        job.corrections.excluded.discard(item_index)
    _save_job(job)

    return _editor_state(job)


@app.put("/api/extractions/{job_id}/items/{item_index}/reviewed", response_model=EditorState)
def set_item_reviewed(job_id: str, item_index: int, flag: FlagInput) -> EditorState:

    job = _editable_job(job_id, item_index)

    if flag.value:
        job.corrections.reviewed.add(item_index)
    else:
        job.corrections.reviewed.discard(item_index)
    _save_job(job)

    return _editor_state(job)
