# medical-tender-ai

Implement a solution leveraging Large Language Models (LLMs) to automatically extract the technical requirements from tender documents and recommend medical products that meet the requested criteria, evaluate requirements coverage, and generate a decision-support report.

## Status

| Stage | State |
| --- | --- |
| Requirement extraction | Implemented — Gemini + strict Pydantic validation |
| Web interface (upload & results) | Implemented — React + FastAPI |
| Product catalog database | Implemented — SQLite, seeded from 2 bids (31 products) |
| Requirements review & correction | Implemented — owner corrections kept on top of the extraction, PDF side by side |
| Product matching & coverage | Implemented — fixed rules, owner can override matches |
| Decision-support report | Implemented — fixed thresholds, printable, owner can override |

## Architecture

```
data/raw/*.pdf          tender documents
        │
        ▼
src/extraction/         extractor.py  → one Gemini call, document in, JSON out
                        schemas.py    → Pydantic contract, rejects malformed output
        │
        ▼
src/api/main.py         FastAPI: upload, background extraction, job polling
        │
        ▼
frontend/               React + Vite + Tailwind UI
```

A requirement is typed as one of `numeric_minimum`, `numeric_maximum`,
`numeric_exact`, `numeric_range`, `boolean` or `categorical`, and the Pydantic
validators enforce each type's shape — a range without both bounds, or a
minimum whose operator is not `>=`, never leaves the extractor.

## Setup

```bash
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt

echo "GEMINI_API_KEY=your-key" > .env
```

## Running

**Backend** (from the project root):

```bash
uvicorn src.api.main:app --reload --port 8000
```

**Frontend** (in a second terminal):

```bash
cd frontend
npm install
npm run dev
```

Then open http://localhost:5173. Vite proxies `/api` to the backend, so no
extra configuration is needed.

Open http://localhost:5173/?sample to load the stored sample extraction
immediately — useful for a demo, since it needs neither an API key nor the
network.

## Product database

The company's products, the tenders it bid on, and its bid prices live in a
SQLite database built from a hand-verified seed file:

```bash
python -m src.database.seed
```

This deletes and rebuilds `data/medical_tender.db` from
`data/seed/catalog_seed.json`, then recomputes every price and checks it
against the totals declared in the original bids. It exits with an error if
anything disagrees.

| Table | Holds |
| --- | --- |
| `products`, `brands` | Catalog: designation, brand, origin, packaging |
| `product_attributes` | Technical values shaped like the extractor's requirements, each tagged with its source (`designation`, `tender_spec`, `datasheet`) |
| `buyers`, `tenders`, `tender_items` | Hospitals and the tender lines bid on |
| `offers`, `offer_lines` | Bid prices (HT + VAT rate) with the totals declared in the documents |
| `v_offer_lines` (view) | Lines with computed VAT-inclusive prices |

Money is stored as integer millimes (1 TND = 1000 millimes) to avoid
rounding errors. Doubts about the source data are recorded in `review_notes`
columns and listed after every rebuild.

## Requirements review

The **Tender requirements** tab is an editor: the owner checks each line
against the tender PDF (shown side by side) and corrects what the AI got
wrong — requirement values, units and kinds, added or deleted requirements,
the item name, quantity and product type, missing lines, and lines that are
not real items (excluded).

Corrections are stored in the tender's job file (`corrections`) **on top of**
Gemini's extraction, which is never modified: every change shows what was
extracted and can be undone, and the number of corrections measures
extraction quality. Matching and the report use the corrected version.
Positions never change — added lines go at the end, and excluded lines are
skipped rather than removed — so match choices stay attached to the right
line.

Review progress is tracked per line, first for the lines matched to the
owner's products. A line whose name is almost identical (≥ 85%, strict) to a
catalog product of another type is flagged *Type may be wrong*.

## Product matching

`src/matching/` compares each extracted tender item with the catalog using
fixed, explainable rules, shown in the **Product matching** tab. The AI only
extracts and classifies; the rules decide.

1. **Same product type.** Every catalog product has a canonical English type
   (e.g. `nasal oxygen cannula`). During extraction Gemini assigns each tender
   item a type from that list, or `other`, which handles synonyms and
   misspellings (Ambu / BAVU / "Ombu"). Only same-type pairs can match.
2. **Find the product.** Within the type, names are compared with fuzzy
   similarity (threshold 70/100). Sizes/counts ("sachet de 5" vs "10") and
   variants (medium/large, adult/pediatric, femoral/jugular) must agree.
3. **Check each requirement.** Minimum / maximum / range compared after unit
   conversion; "exactly" values must be equal, ±10% only when the tender says
   approx./environ; yes/no must match; free-text values (canonical English)
   pass only when clearly equal. For two-dimensional sizes, length is the
   longer side. Counting words ("12 plis") carry no unit. A specification
   missing from the catalog, or a missing or incompatible unit, is
   **To verify**, never a failure.
4. **Item status.** Compliant (all met) · To verify (nothing fails, something
   unconfirmed) · Not compliant (any requirement fails) · No match. An item
   with no requirements is compliant only if the names are ≥ 90% identical
   (strict comparison: extra words lower the score).

Coverage is reported as **confirmed** (compliant items) and **still to
verify** (items that need checking), with the best case (both together)
shown underneath. Confirming items raises the first and lowers the second.

**Owner actions:** pick a different product (or "no product"); **Confirm
this match** on a To verify item; **Mark as met** on a To verify requirement,
which saves the value to the product. Confirmed values are stored in
`data/catalog/owner_confirmed.json`, merged in by every database rebuild, and
reused for future tenders. A confirmation never hides a failed requirement.

## Decision-support report

`src/matching/decision.py` turns the matching result into a recommendation,
shown in the **Report** tab and printable (browser *Save as PDF*). Technical
compliance only — prices are not considered.

Only tender lines where the supplier **has a product** are counted (compliant,
to verify or not compliant): large pharmacy tenders list hundreds of items
outside the catalog, and a supplier can bid on part of a tender.

| Verdict | When |
| --- | --- |
| Recommended to bid | ≥ 80% of those lines confirmed compliant, none left to verify, ≥ 1 compliant line |
| Bid after checks | ≥ 50% compliant or to verify, ≥ 1 such line |
| Not recommended | otherwise |

Percentages are compared exactly (79.6% does not reach 80%). The report lists
the lines to bid on, the checks before bidding and the gaps (with the tender
value next to the product value), the rules as applied to this tender, and
the lines outside the catalog. The owner can change the verdict and add a
note; the report then shows both the owner's verdict and the rules' verdict.

Run the tests:

```bash
pytest
```

## Command line

The extractor also runs standalone:

```bash
python -m src.extraction.gemini_extract data/raw/tender.pdf tests/validated_output_2.json
```

## API

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | Service status and whether `GEMINI_API_KEY` is set |
| `POST` | `/api/extractions` | Upload a tender PDF; returns a job, extraction runs in the background |
| `GET` | `/api/extractions` | List past extractions, newest first |
| `GET` | `/api/extractions/{id}` | One extraction, including the validated result |
| `GET` | `/api/extractions/sample` | A stored extraction, for offline demos |
| `GET` | `/api/extractions/{id}/matching` | Match every item against the catalog |
| `GET` | `/api/extractions/{id}/report` | Bid recommendation with the fixed rules |
| `PUT` | `/api/extractions/{id}/report/decision` | Save the owner's verdict override and note |
| `GET` | `/api/extractions/{id}/editor` | Items with the owner's corrections and review progress |
| `PUT` | `/api/extractions/{id}/items/{i}` | Save a corrected item |
| `DELETE` | `/api/extractions/{id}/items/{i}/changes` | Undo all corrections to an item |
| `POST` | `/api/extractions/{id}/items` | Add a line the extraction missed |
| `PUT` | `/api/extractions/{id}/items/{i}/excluded` · `/reviewed` | Exclude a line · mark it reviewed |
| `GET` | `/api/extractions/{id}/pdf` | The uploaded tender PDF |

Interactive documentation is served at http://localhost:8000/docs.
