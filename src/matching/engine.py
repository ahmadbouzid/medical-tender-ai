"""Match every item of an extracted tender against the product catalog."""

from typing import Literal, Optional

from pydantic import BaseModel

from src.database.catalog import CatalogAttribute, CatalogProduct
from src.extraction.schemas import Product as TenderItem
from src.extraction.schemas import TechnicalRequirement, TenderExtraction
from src.matching.names import similarity
from src.matching.rules import RequirementCheck, check_requirement
from src.matching.units import convert


Status = Literal["compliant", "to_verify", "not_compliant", "no_match"]

# Below this name similarity (0-100) a product is not considered a candidate.
SIMILARITY_THRESHOLD = 70

# An item with no technical requirements is confirmed on its name alone
# only when the names are practically identical.
NAME_ONLY_THRESHOLD = 90

MAX_CANDIDATES = 3

# An unmatched item this similar (strict comparison) to a product of another
# type probably has the wrong product type. Kept high: shared words such as
# "stérile" or "propre" make loosely similar names common.
TYPE_HINT_THRESHOLD = 85

OTHER_TYPE = "other"

# Tender parameter names that mean the same thing as a catalog attribute.
PARAMETER_SYNONYMS = {
    "number_of_lumens": "lumen_count",
    "lumens": "lumen_count",
    "number_of_plies": "ply_count",
    "plies": "ply_count",
    "sterility": "sterile",
    "is_sterile": "sterile",
    "gauge": "needle_gauge",
}


class ProductSummary(BaseModel):

    key: str

    designation: str

    product_type: str

    brand: Optional[str] = None

    origin_country: Optional[str] = None

    category: str


class Candidate(BaseModel):

    product: ProductSummary

    similarity: float

    penalties: list[str] = []

    requirements_met: int

    requirements_failed: int


class ItemMatch(BaseModel):

    index: int

    product_name: str

    product_type: Optional[str] = None

    quantity: Optional[int] = None

    status: Status

    requirements_met: int

    requirements_total: int

    product: Optional[ProductSummary] = None

    similarity: Optional[float] = None

    chosen_by: Literal["auto", "owner"]

    confirmed_by_owner: bool = False

    candidates: list[Candidate]

    checks: list[RequirementCheck]

    note: Optional[str] = None


class CoverageSummary(BaseModel):

    total: int

    compliant: int

    to_verify: int

    not_compliant: int

    no_match: int

    confirmed_percent: int

    # Items that still need checking: drops as the owner confirms them.
    to_verify_percent: int

    # Best case, if every item still to verify checks out.
    potential_percent: int


class MatchingReport(BaseModel):

    summary: CoverageSummary

    items: list[ItemMatch]


# ============================================================
# Helpers
# ============================================================


def summarize(product: CatalogProduct) -> ProductSummary:
    return ProductSummary(**product.model_dump(include=set(ProductSummary.model_fields)))


def normalize_type(product_type: Optional[str]) -> Optional[str]:
    return product_type.strip().lower() if product_type and product_type.strip() else None


def find_attribute(product: CatalogProduct, parameter: str) -> Optional[CatalogAttribute]:
    """Exact name, then synonym, then a generic suffix ('sheath_length' -> 'length')."""

    name = parameter.strip().lower()

    found = product.attribute(name) or product.attribute(PARAMETER_SYNONYMS.get(name, name))
    if found:
        return found

    for attribute in product.attributes:
        if name.endswith("_" + attribute.name):
            return product.attribute(attribute.name)

    return None


def oriented_requirements(item: TenderItem) -> list[TechnicalRequirement]:
    """Rename exact length/width so that length is always the longer side."""

    requirements = item.technical_requirements
    by_name = {r.parameter: r for r in requirements if r.requirement_type == "numeric_exact"}

    length, width = by_name.get("length"), by_name.get("width")
    if not (length and width):
        return requirements

    width_in_length_unit = convert(width.value, width.unit, length.unit)
    if width_in_length_unit is None or width_in_length_unit <= length.value:
        return requirements

    swapped = {"length": "width", "width": "length"}
    return [
        r.model_copy(update={"parameter": swapped[r.parameter]}) if r is length or r is width else r
        for r in requirements
    ]


def run_checks(item: TenderItem, product: CatalogProduct) -> list[RequirementCheck]:
    return [
        check_requirement(requirement, find_attribute(product, requirement.parameter))
        for requirement in oriented_requirements(item)
    ]


def status_of(checks: list[RequirementCheck], name_similarity: float) -> Status:
    verdicts = {check.verdict for check in checks}

    if "not_met" in verdicts:
        return "not_compliant"
    if "to_verify" in verdicts:
        return "to_verify"
    if not checks:
        return "compliant" if name_similarity >= NAME_ONLY_THRESHOLD else "to_verify"
    return "compliant"


def eligible(item_type: Optional[str], product: CatalogProduct) -> bool:
    """Only products of the same type can match. Extractions made before
    product types existed (no type) fall back to name similarity alone."""

    if item_type is None:
        return True
    if item_type == OTHER_TYPE:
        return False
    return normalize_type(product.product_type) == item_type


# ============================================================
# Matching
# ============================================================


def match_item(
    index: int,
    item: TenderItem,
    catalog: list[CatalogProduct],
    override: Optional[str] = None,
    has_override: bool = False,
    confirmed_product: Optional[str] = None,
) -> ItemMatch:

    item_type = normalize_type(item.product_type)
    scored = []

    for product in catalog:
        if not eligible(item_type, product):
            continue

        score, penalties = similarity(item.product_name, product.designation)
        if score < SIMILARITY_THRESHOLD:
            continue

        checks = run_checks(item, product)
        met = sum(check.verdict == "met" for check in checks)
        failed = sum(check.verdict == "not_met" for check in checks)

        # Name similarity first; specification agreement breaks near-ties.
        rank = score + 3 * met - 10 * failed
        scored.append((rank, score, penalties, met, failed, product))

    scored.sort(key=lambda entry: entry[0], reverse=True)

    candidates = [
        Candidate(
            product=summarize(product),
            similarity=round(score),
            penalties=penalties,
            requirements_met=met,
            requirements_failed=failed,
        )
        for _, score, penalties, met, failed, product in scored[:MAX_CANDIDATES]
    ]

    by_key = {product.key: product for product in catalog}

    if has_override and (override is None or override in by_key):
        chosen = by_key.get(override) if override else None
        chosen_by = "owner"
    else:
        chosen = scored[0][-1] if scored else None
        chosen_by = "auto"

    if chosen is None:
        return ItemMatch(
            index=index,
            product_name=item.product_name,
            product_type=item.product_type,
            quantity=item.quantity,
            status="no_match",
            requirements_met=0,
            requirements_total=len(item.technical_requirements),
            chosen_by=chosen_by,
            candidates=candidates,
            checks=[],
        )

    name_similarity = round(similarity(item.product_name, chosen.designation, strict=True)[0])
    checks = run_checks(item, chosen)
    status = status_of(checks, name_similarity)

    # The owner can confirm an item whose only doubts are unverifiable
    # checks. A confirmation never hides a failed requirement, and it
    # lapses if the owner later picks a different product.
    confirmed = status == "to_verify" and confirmed_product == chosen.key
    if confirmed:
        status = "compliant"

    note = None
    if not item.technical_requirements:
        note = (
            "The tender lists no technical requirements for this item. "
            + (
                "It was matched on an almost identical name."
                if name_similarity >= NAME_ONLY_THRESHOLD
                else f"The names are only {name_similarity:.0f}% similar — confirm it is the right product."
            )
        )

    return ItemMatch(
        index=index,
        product_name=item.product_name,
        product_type=item.product_type,
        quantity=item.quantity,
        status=status,
        requirements_met=sum(check.verdict == "met" for check in checks),
        requirements_total=len(item.technical_requirements),
        product=summarize(chosen),
        similarity=name_similarity,
        chosen_by=chosen_by,
        confirmed_by_owner=confirmed,
        candidates=candidates,
        checks=checks,
        note=note,
    )


def match_tender(
    extraction: TenderExtraction,
    catalog: list[CatalogProduct],
    overrides: Optional[dict[int, Optional[str]]] = None,
    confirmations: Optional[dict[int, str]] = None,
    excluded: Optional[set[int]] = None,
) -> MatchingReport:
    """Match every tender item.

    overrides maps an item index to the product key the owner chose, or to
    None when no catalog product fits. confirmations maps an item index to
    the product key the owner confirmed for that item. Excluded items are
    left out; the others keep their position as index."""

    overrides = overrides or {}
    confirmations = confirmations or {}
    excluded = excluded or set()

    items = [
        match_item(
            index,
            item,
            catalog,
            override=overrides.get(index),
            has_override=index in overrides,
            confirmed_product=confirmations.get(index),
        )
        for index, item in enumerate(extraction.products)
        if index not in excluded
    ]

    counts = {status: sum(item.status == status for item in items) for status in Status.__args__}
    total = len(items)

    def percent(count: int) -> int:
        return round(100 * count / total) if total else 0

    return MatchingReport(
        summary=CoverageSummary(
            total=total,
            **counts,
            confirmed_percent=percent(counts["compliant"]),
            to_verify_percent=percent(counts["to_verify"]),
            potential_percent=percent(counts["compliant"] + counts["to_verify"]),
        ),
        items=items,
    )


def similar_product_of_other_type(
    item: TenderItem, catalog: list[CatalogProduct]
) -> Optional[CatalogProduct]:
    """A catalog product named like the item but of another type: a hint
    that the item's product type may be wrong."""

    item_type = normalize_type(item.product_type)
    best, best_score = None, TYPE_HINT_THRESHOLD

    for product in catalog:
        if item_type is not None and normalize_type(product.product_type) == item_type:
            continue
        score, _ = similarity(item.product_name, product.designation, strict=True)
        if score >= best_score:
            best, best_score = product, score

    return best
