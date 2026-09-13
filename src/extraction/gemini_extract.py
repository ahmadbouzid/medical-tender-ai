"""CLI entry point: extract a tender PDF and save the validated JSON.

Usage:
    python -m src.extraction.gemini_extract [pdf_path] [output_json]
"""

import os
import sys

from pydantic import ValidationError

from src.extraction.extractor import extract_tender


def main() -> int:

    pdf_path = sys.argv[1] if len(sys.argv) > 1 else "data/raw/tender.pdf"

    output_path = (
        sys.argv[2]
        if len(sys.argv) > 2
        else "tests/validated_output_2.json"
    )

    try:
        extraction, raw_output = extract_tender(pdf_path)

    except ValidationError as error:
        print("\n========== PYDANTIC VALIDATION FAILED ==========\n")
        print(error)
        return 1

    print("\n========== GEMINI OUTPUT ==========\n")
    print(raw_output)

    os.makedirs(os.path.dirname(output_path) or ".", exist_ok=True)

    with open(output_path, "w", encoding="utf-8") as file:
        file.write(extraction.model_dump_json(indent=2))

    print("\n========== PYDANTIC VALIDATION ==========\n")
    print("Validation successful!")
    print(f"Validated JSON saved to {output_path}")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
