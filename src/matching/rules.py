"""Fixed rules that check one tender requirement against one product.

Every check ends in one of three verdicts:

- met:       the product satisfies the requirement;
- not_met:   the product clearly fails it;
- to_verify: it cannot be decided from the catalog (missing spec, missing
             or incompatible unit, free-text description).

A missing specification is never treated as a failure.
"""

import re
from typing import Literal, Optional, Union

from pydantic import BaseModel

from src.database.catalog import CatalogAttribute
from src.extraction.schemas import TechnicalRequirement
from src.matching.names import normalize
from src.matching.units import convert, normalize_unit


Verdict = Literal["met", "not_met", "to_verify"]

APPROXIMATE_TOLERANCE = 0.10

APPROXIMATE_WORDING = re.compile(
    r"\b(approx\w*|environ|about|around|circa|ca\.)|~|≈", re.IGNORECASE
)

EPSILON = 1e-9


class RequirementCheck(BaseModel):

    parameter: str

    requirement_type: str

    required_value: Optional[Union[bool, float, str]] = None

    required_min: Optional[float] = None

    required_max: Optional[float] = None

    required_unit: Optional[str] = None

    requirement_text: str

    original_requirement: Optional[str] = None

    product_attribute: Optional[str] = None

    product_value_text: Optional[str] = None

    # Where our value comes from; 'owner' means it was confirmed in the UI.
    product_value_source: Optional[str] = None

    verdict: Verdict

    reason: str


# ============================================================
# Plain-language formatting
# ============================================================


def number(value: float) -> str:
    return f"{value:.3f}".rstrip("0").rstrip(".")


def with_unit(text: str, unit: Optional[str]) -> str:
    return f"{text} {unit}" if unit else text


def is_approximate(requirement: TechnicalRequirement) -> bool:
    return bool(
        requirement.original_requirement
        and APPROXIMATE_WORDING.search(requirement.original_requirement)
    )


def describe_requirement(requirement: TechnicalRequirement) -> str:
    unit = requirement.unit
    kind = requirement.requirement_type

    if kind == "numeric_minimum":
        return with_unit(f"At least {number(requirement.value)}", unit)
    if kind == "numeric_maximum":
        return with_unit(f"At most {number(requirement.value)}", unit)
    if kind == "numeric_exact":
        prefix = "About" if is_approximate(requirement) else "Exactly"
        return with_unit(f"{prefix} {number(requirement.value)}", unit)
    if kind == "numeric_range":
        return with_unit(
            f"Between {number(requirement.min_value)} and {number(requirement.max_value)}",
            unit,
        )
    if kind == "boolean":
        return "Yes" if requirement.value else "No"
    return str(requirement.value)


def describe_attribute(attribute: CatalogAttribute) -> str:
    if attribute.value_type == "number":
        return with_unit(number(attribute.value_num), attribute.unit)
    if attribute.value_type == "range":
        return with_unit(
            f"{number(attribute.min_value)}–{number(attribute.max_value)}", attribute.unit
        )
    if attribute.value_type == "boolean":
        return "Yes" if attribute.value_bool else "No"
    return attribute.value_text


# ============================================================
# Checks
# ============================================================


def check_requirement(
    requirement: TechnicalRequirement,
    attribute: Optional[CatalogAttribute],
) -> RequirementCheck:

    def result(verdict: Verdict, reason: str) -> RequirementCheck:
        return RequirementCheck(
            parameter=requirement.parameter,
            requirement_type=requirement.requirement_type,
            required_value=requirement.value,
            required_min=requirement.min_value,
            required_max=requirement.max_value,
            required_unit=requirement.unit,
            requirement_text=describe_requirement(requirement),
            original_requirement=requirement.original_requirement,
            product_attribute=attribute.name if attribute else None,
            product_value_text=describe_attribute(attribute) if attribute else None,
            product_value_source=attribute.source if attribute else None,
            verdict=verdict,
            reason=reason,
        )

    if attribute is None:
        return result("to_verify", "This specification is not in your catalog yet.")

    kind = requirement.requirement_type

    if kind.startswith("numeric"):
        return check_numeric(requirement, attribute, result)

    if kind == "boolean":
        if attribute.value_type != "boolean":
            return result("to_verify", "Your catalog does not store this as yes/no.")
        if attribute.value_bool == requirement.value:
            return result("met", "Matches.")
        return result(
            "not_met",
            f"The tender requires {'yes' if requirement.value else 'no'}, "
            f"your product is {'yes' if attribute.value_bool else 'no'}.",
        )

    # Free-text descriptions only pass when the texts clearly agree.
    if attribute.value_type == "text":
        wanted, offered = normalize(str(requirement.value)), normalize(attribute.value_text)
        if wanted and offered and (wanted == offered or set(wanted.split()) <= set(offered.split())):
            return result("met", "Matches the description.")

    return result("to_verify", "Descriptions can't be compared automatically — check by hand.")


def check_numeric(requirement, attribute, result) -> RequirementCheck:

    if attribute.value_type not in ("number", "range"):
        return result("to_verify", "Your catalog does not store this as a number.")

    wanted_unit, offered_unit = normalize_unit(requirement.unit), normalize_unit(attribute.unit)

    if offered_unit is None and wanted_unit is not None:
        return result(
            "to_verify",
            f"Your catalog has no unit for this value — confirm it is in {requirement.unit}.",
        )
    if wanted_unit is None and offered_unit is not None:
        return result(
            "to_verify",
            f"The tender gives no unit — confirm it is in {attribute.unit}.",
        )

    if attribute.value_type == "number":
        low = high = attribute.value_num
    else:
        low, high = attribute.min_value, attribute.max_value

    low = convert(low, attribute.unit, requirement.unit)
    high = convert(high, attribute.unit, requirement.unit)

    if low is None or high is None:
        return result(
            "to_verify",
            f"Units can't be compared ({attribute.unit} vs {requirement.unit}).",
        )

    offered = describe_attribute(attribute)
    kind = requirement.requirement_type

    # A product stored as a range means several sizes are available: it
    # passes when at least one of them satisfies the requirement.
    if kind == "numeric_minimum":
        target = requirement.value
        if high >= target - EPSILON:
            return result("met", "Meets the minimum.")
        return result("not_met", f"{offered} is below the minimum of {with_unit(number(target), requirement.unit)}.")

    if kind == "numeric_maximum":
        target = requirement.value
        if low <= target + EPSILON:
            return result("met", "Within the maximum.")
        return result("not_met", f"{offered} is above the maximum of {with_unit(number(target), requirement.unit)}.")

    if kind == "numeric_exact":
        target = requirement.value
        approximate = is_approximate(requirement)
        tolerance = abs(target) * APPROXIMATE_TOLERANCE if approximate else EPSILON

        if low <= target + tolerance and high >= target - tolerance:
            exact = low <= target + EPSILON and high >= target - EPSILON
            return result(
                "met",
                "Matches." if exact else "Within ±10% (the tender says approximately).",
            )

        required = with_unit(number(target), requirement.unit)
        if approximate:
            return result("not_met", f"{offered} is more than 10% away from {required}.")
        return result("not_met", f"{offered} differs from the required {required}.")

    # numeric_range
    if low <= requirement.max_value + EPSILON and high >= requirement.min_value - EPSILON:
        return result("met", "Within the required range.")
    bounds = with_unit(
        f"{number(requirement.min_value)}–{number(requirement.max_value)}", requirement.unit
    )
    return result("not_met", f"{offered} is outside {bounds}.")
