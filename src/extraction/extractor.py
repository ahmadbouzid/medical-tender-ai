"""Reusable tender extraction pipeline.

Wraps the Gemini call so it can be driven from the CLI script or from the
FastAPI service in ``src/api``.
"""

import os

from dotenv import load_dotenv
from google import genai

from src.extraction.schemas import TenderExtraction


DEFAULT_MODEL = "gemini-3.6-flash"


EXTRACTION_PROMPT = """
Extract all medical products and their explicitly stated
technical requirements from the tender.

Return ONLY JSON matching the provided schema.

Rules:

- Extract only information explicitly stated in the tender.
- Never invent, calculate, estimate, concatenate, or transform
  numeric values.
- Copy numeric values exactly as stated in the tender.
- Normalize parameter names to concise snake_case.
- Return every explicitly stated technical requirement.
- Do not omit requirements.
- Every requirement MUST contain all schema fields.
- If a field does not apply, use null.

Requirement types:

- numeric_exact:
  One exact numeric value.
  Use operator "=" and put the number in value.

- numeric_minimum:
  A lower bound such as "minimum", "at least",
  or "not less than".
  Use operator ">=" and put the number in value.

- numeric_maximum:
  An upper bound such as "maximum", "up to",
  or "not more than".
  Use operator "<=" and put the number in value.

- numeric_range:
  Two numeric limits.
  Use operator null.
  Use value null.
  Put the lower number in min_value.
  Put the upper number in max_value.
  NEVER put range values inside value.

- boolean:
  A true/false feature.
  Use operator null and value true or false.

- categorical:
  A descriptive or textual specification.
  Use operator null and put the text in value.

Numeric rules:

- Numeric values must be simple numbers.
- Never generate long decimals.
- Never generate a numeric value that is not explicitly present
  in the tender.
- Never calculate a value.
- Never concatenate numbers.
- Keep the unit separately in the unit field.

Examples:

"Number of sections: 2"

{
  "parameter": "number_of_sections",
  "requirement_type": "numeric_exact",
  "operator": "=",
  "value": 2,
  "min_value": null,
  "max_value": null,
  "unit": null
}

"Carrying capacity: minimum 150 kg"

{
  "parameter": "carrying_capacity",
  "requirement_type": "numeric_minimum",
  "operator": ">=",
  "value": 150,
  "min_value": null,
  "max_value": null,
  "unit": "kg"
}

"Measurement time: maximum 60 seconds"

{
  "parameter": "measurement_time",
  "requirement_type": "numeric_maximum",
  "operator": "<=",
  "value": 60,
  "min_value": null,
  "max_value": null,
  "unit": "seconds"
}

"Pressure measurement range: 0–250 mmHg"

{
  "parameter": "pressure_measurement_range",
  "requirement_type": "numeric_range",
  "operator": null,
  "value": null,
  "min_value": 0,
  "max_value": 250,
  "unit": "mmHg"
}

Return no explanation. Return only JSON.
"""


class ExtractionError(RuntimeError):
    """Raised when the tender could not be extracted."""


def get_client() -> genai.Client:
    """Build a Gemini client, failing loudly when the key is missing."""

    load_dotenv()

    if not os.getenv("GEMINI_API_KEY"):
        raise ExtractionError(
            "GEMINI_API_KEY is not set. Add it to your .env file."
        )

    return genai.Client()


def extract_tender(
    pdf_path: str,
    model: str = DEFAULT_MODEL,
    client: genai.Client | None = None,
) -> tuple[TenderExtraction, str]:
    """Extract products and technical requirements from a tender PDF.

    Returns the validated extraction together with the raw model output,
    so callers can persist the unvalidated text for debugging.
    """

    client = client or get_client()

    uploaded_file = client.files.upload(file=pdf_path)

    interaction = client.interactions.create(
        model=model,

        input=[
            {
                "type": "document",
                "uri": uploaded_file.uri,
                "mime_type": uploaded_file.mime_type
            },
            {
                "type": "text",
                "text": EXTRACTION_PROMPT
            }
        ],

        response_format={
            "type": "text",
            "mime_type": "application/json",
            "schema": TenderExtraction.model_json_schema()
        }
    )

    output = interaction.output_text

    return TenderExtraction.model_validate_json(output), output
