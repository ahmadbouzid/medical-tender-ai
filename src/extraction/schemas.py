"""Pydantic schema for tender extraction.

Moved out of ``gemini_extract.py`` so the CLI script and the FastAPI
service share one definition of the contract.
"""

from typing import Optional, Union, Literal

from pydantic import (
    BaseModel,
    Field,
    model_validator
)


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

    product_type: Optional[str] = Field(
        default=None,
        description=(
            "Canonical English product type chosen from the provided list, "
            "or 'other' when none of them is truly this kind of product."
        ),
    )

    quantity: Optional[int] = None

    technical_requirements: list[TechnicalRequirement]


class Tender(BaseModel):

    title: Optional[str] = None

    reference: Optional[str] = None


class TenderExtraction(BaseModel):

    tender: Tender

    products: list[Product]
