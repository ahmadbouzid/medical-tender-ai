# medical-tender-ai

Implement a solution leveraging Large Language Models (LLMs) to automatically extract the technical requirements from tender documents and recommend medical products that meet the requested criteria, evaluate requirements coverage, and generate a decision-support report.

## Status

| Stage | State |
| --- | --- |
| Requirement extraction | Implemented — Gemini + strict Pydantic validation |
| Web interface (upload & results) | Implemented — React + FastAPI |
| Requirements review & correction | Planned |
| Product matching & coverage | Planned |
| Decision-support report | Planned |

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

Interactive documentation is served at http://localhost:8000/docs.
