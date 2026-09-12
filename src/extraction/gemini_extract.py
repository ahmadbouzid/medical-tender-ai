import os
from typing import Optional, Union, Literal

from dotenv import load_dotenv
from google import genai
from pydantic import (
    BaseModel,
    Field,
    ValidationError,
    model_validator
)


# ============================================================
# Pydantic models
# ============================================================


class TechnicalRequirement(BaseModel):

    parameter: str = Field(
        description=(
            "Concise normalized technical parameter name "
            "written in snake_case."
        )
    )

    requirement_type: Literal[
        "numeric_minimum",
        "numeric_maximum",
        "numeric_exact",
        "numeric_range",
        "boolean",
        "categorical"
    ] = Field(
        description=(
            "Type of requirement: "
            "numeric_minimum for a lower bound; "
            "numeric_maximum for an upper bound; "
            "numeric_exact for one exact numeric value; "
            "numeric_range for two numeric bounds; "
            "boolean for true/false features; "
            "categorical for textual specifications."
        )
    )

    operator: Optional[
        Literal[">=", "<=", "="]
    ] = Field(
        description=(
            "Operator for numeric requirements. "
            "Use '>=' for numeric_minimum, "
            "'<=' for numeric_maximum, "
            "'=' for numeric_exact. "
            "Must be null for numeric_range, boolean, and categorical."
        )
    )

    value: Optional[Union[float, bool, str]] = Field(
        description=(
            "Main value of the requirement. "
            "For numeric_minimum, numeric_maximum, and numeric_exact, "
            "this must contain the numeric value. "
            "For boolean, this must be true or false. "
            "For categorical, this must be a string. "
            "For numeric_range, this MUST be null."
        )
    )

    min_value: Optional[float] = Field(
        description=(
            "Lower bound of a numeric range. "
            "Use only for numeric_range. "
            "Must be null for all other requirement types."
        )
    )

    max_value: Optional[float] = Field(
        description=(
            "Upper bound of a numeric range. "
            "Use only for numeric_range. "
            "Must be null for all other requirement types. "
            "When the tender states two numeric limits, "
            "this field MUST contain the upper limit."
        )
    )

    unit: Optional[str] = Field(
        description=(
            "Unit explicitly stated in the tender, "
            "such as kg, mm, V, Hz, °C, W, rpm, or mmHg. "
            "Use null when no unit is stated."
        )
    )

    original_requirement: Optional[str] = Field(
        default=None,
        description=(
            "Original requirement wording from the tender, "
            "when available."
        )
    )


    # ========================================================
    # Validation rules
    # ========================================================

    @model_validator(mode="after")
    def validate_requirement(self):

        # ----------------------------------------------------
        # NUMERIC MINIMUM
        # ----------------------------------------------------

        if self.requirement_type == "numeric_minimum":

            if self.operator != ">=":
                raise ValueError(
                    "numeric_minimum requires operator '>='"
                )

            if (
                not isinstance(self.value, (int, float))
                or isinstance(self.value, bool)
            ):
                raise ValueError(
                    "numeric_minimum requires numeric value"
                )

            if self.min_value is not None:
                raise ValueError(
                    "numeric_minimum cannot use min_value"
                )

            if self.max_value is not None:
                raise ValueError(
                    "numeric_minimum cannot use max_value"
                )


        # ----------------------------------------------------
        # NUMERIC MAXIMUM
        # ----------------------------------------------------

        elif self.requirement_type == "numeric_maximum":

            if self.operator != "<=":
                raise ValueError(
                    "numeric_maximum requires operator '<='"
                )

            if (
                not isinstance(self.value, (int, float))
                or isinstance(self.value, bool)
            ):
                raise ValueError(
                    "numeric_maximum requires numeric value"
                )

            if self.min_value is not None:
                raise ValueError(
                    "numeric_maximum cannot use min_value"
                )

            if self.max_value is not None:
                raise ValueError(
                    "numeric_maximum cannot use max_value"
                )


        # ----------------------------------------------------
        # NUMERIC EXACT
        # ----------------------------------------------------

        elif self.requirement_type == "numeric_exact":

            if self.operator != "=":
                raise ValueError(
                    "numeric_exact requires operator '='"
                )

            if (
                not isinstance(self.value, (int, float))
                or isinstance(self.value, bool)
            ):
                raise ValueError(
                    "numeric_exact requires numeric value"
                )

            if self.min_value is not None:
                raise ValueError(
                    "numeric_exact cannot use min_value"
                )

            if self.max_value is not None:
                raise ValueError(
                    "numeric_exact cannot use max_value"
                )


        # ----------------------------------------------------
        # NUMERIC RANGE
        # ----------------------------------------------------

        elif self.requirement_type == "numeric_range":

            if self.operator is not None:
                raise ValueError(
                    "numeric_range requires operator null"
                )

            if self.value is not None:
                raise ValueError(
                    "numeric_range requires value null"
                )

            if self.min_value is None:
                raise ValueError(
                    "numeric_range requires min_value"
                )

            if self.max_value is None:
                raise ValueError(
                    "numeric_range requires max_value"
                )

            if self.min_value > self.max_value:
                raise ValueError(
                    "min_value cannot be greater than max_value"
                )


        # ----------------------------------------------------
        # BOOLEAN
        # ----------------------------------------------------

        elif self.requirement_type == "boolean":

            if self.operator is not None:
                raise ValueError(
                    "boolean requirement requires operator null"
                )

            if not isinstance(self.value, bool):
                raise ValueError(
                    "boolean requirement requires boolean value"
                )

            if self.min_value is not None:
                raise ValueError(
                    "boolean requirement cannot use min_value"
                )

            if self.max_value is not None:
                raise ValueError(
                    "boolean requirement cannot use max_value"
                )

            if self.unit is not None:
                raise ValueError(
                    "boolean requirement cannot have a unit"
                )


        # ----------------------------------------------------
        # CATEGORICAL
        # ----------------------------------------------------

        elif self.requirement_type == "categorical":

            if self.operator is not None:
                raise ValueError(
                    "categorical requirement requires operator null"
                )

            if not isinstance(self.value, str):
                raise ValueError(
                    "categorical requirement requires string value"
                )

            if self.min_value is not None:
                raise ValueError(
                    "categorical requirement cannot use min_value"
                )

            if self.max_value is not None:
                raise ValueError(
                    "categorical requirement cannot use max_value"
                )

        return self


class Product(BaseModel):

    product_name: str

    quantity: Optional[int] = None

    technical_requirements: list[TechnicalRequirement]


class Tender(BaseModel):

    title: Optional[str] = None

    reference: Optional[str] = None


class TenderExtraction(BaseModel):

    tender: Tender

    products: list[Product]


# ============================================================
# Gemini setup
# ============================================================

load_dotenv()

if not os.getenv("GEMINI_API_KEY"):
    raise ValueError("GEMINI_API_KEY is not set")

client = genai.Client()


# ============================================================
# Upload tender
# ============================================================

uploaded_file = client.files.upload(
    file="data/raw/tender.pdf"
)


# ============================================================
# Prompt
# ============================================================

prompt = """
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


# ============================================================
# Gemini request
# ============================================================

interaction = client.interactions.create(
    model="gemini-3.6-flash",

    input=[
        {
            "type": "document",
            "uri": uploaded_file.uri,
            "mime_type": uploaded_file.mime_type
        },
        {
            "type": "text",
            "text": prompt
        }
    ],

    response_format={
        "type": "text",
        "mime_type": "application/json",
        "schema": TenderExtraction.model_json_schema()
    }
)


# ============================================================
# Get Gemini output
# ============================================================

output = interaction.output_text


# ============================================================
# Save raw output
# ============================================================

os.makedirs("tests", exist_ok=True)

with open(
    "tests/gemini_output_2.txt",
    "w",
    encoding="utf-8"
) as file:

    file.write(output)


print("\n========== GEMINI OUTPUT ==========\n")
print(output)


# ============================================================
# Pydantic validation
# ============================================================

try:

    extraction = TenderExtraction.model_validate_json(output)

    print(
        "\n========== PYDANTIC VALIDATION ==========\n"
    )

    print("Validation successful!")


    # ========================================================
    # Save clean validated JSON
    # ========================================================

    with open(
        "tests/validated_output_2.json",
        "w",
        encoding="utf-8"
    ) as file:

        file.write(
            extraction.model_dump_json(indent=2)
        )

    print(
        "Validated JSON saved to "
        "tests/validated_output_2.json"
    )


except ValidationError as e:

    print(
        "\n========== PYDANTIC VALIDATION FAILED ==========\n"
    )

    print(e)