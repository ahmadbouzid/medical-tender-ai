"""The owner's corrections to an extraction, kept on top of Gemini's original.

Items are addressed by their position, which match choices and confirmations
also use, so positions never change: new items are appended and unwanted
items are excluded rather than removed."""

from typing import Literal, Optional

from pydantic import BaseModel

from src.extraction.schemas import Product, TechnicalRequirement, TenderExtraction


class CorrectedRequirement(BaseModel):

    # Position in Gemini's requirement list, or None when the owner added it.
    original_index: Optional[int] = None

    requirement: TechnicalRequirement


class ItemCorrection(BaseModel):

    product_name: str

    product_type: Optional[str] = None

    quantity: Optional[int] = None

    requirements: list[CorrectedRequirement]


class TenderCorrections(BaseModel):

    # Original item position -> the owner's corrected version of it.
    items: dict[int, ItemCorrection] = {}

    # Items the extraction missed; position = original count + list position.
    added: list[Product] = []

    excluded: set[int] = set()

    reviewed: set[int] = set()


RequirementChange = Literal["added", "edited"]


class RequirementView(BaseModel):

    original_index: Optional[int] = None

    change: Optional[RequirementChange] = None

    requirement: TechnicalRequirement

    # What Gemini extracted, for an edited requirement.
    original: Optional[TechnicalRequirement] = None


class RemovedRequirement(BaseModel):

    original_index: int

    requirement: TechnicalRequirement


class ItemView(BaseModel):

    index: int

    added: bool

    edited: bool

    excluded: bool

    reviewed: bool

    product_name: str

    product_type: Optional[str] = None

    quantity: Optional[int] = None

    # Gemini's version of the item, without requirements (None for added items).
    original_name: Optional[str] = None

    original_type: Optional[str] = None

    original_quantity: Optional[int] = None

    requirements: list[RequirementView]

    removed_requirements: list[RemovedRequirement]


# ============================================================
# Applying corrections
# ============================================================


def item_count(original: TenderExtraction, corrections: TenderCorrections) -> int:
    return len(original.products) + len(corrections.added)


def is_added(original: TenderExtraction, index: int) -> bool:
    return index >= len(original.products)


def as_correction(product: Product) -> ItemCorrection:
    return ItemCorrection(
        product_name=product.product_name,
        product_type=product.product_type,
        quantity=product.quantity,
        requirements=[
            CorrectedRequirement(original_index=position, requirement=requirement)
            for position, requirement in enumerate(product.technical_requirements)
        ],
    )


def as_product(correction: ItemCorrection) -> Product:
    return Product(
        product_name=correction.product_name,
        product_type=correction.product_type,
        quantity=correction.quantity,
        technical_requirements=[entry.requirement for entry in correction.requirements],
    )


def effective_item(
    original: TenderExtraction, corrections: TenderCorrections, index: int
) -> Product:
    if is_added(original, index):
        return corrections.added[index - len(original.products)]
    if index in corrections.items:
        return as_product(corrections.items[index])
    return original.products[index]


def effective_extraction(
    original: TenderExtraction, corrections: TenderCorrections
) -> TenderExtraction:
    """Every item with the owner's corrections, excluded ones included so
    positions stay stable; callers skip corrections.excluded."""

    return TenderExtraction(
        tender=original.tender,
        products=[
            effective_item(original, corrections, index)
            for index in range(item_count(original, corrections))
        ],
    )


def apply_correction(
    original: TenderExtraction,
    corrections: TenderCorrections,
    index: int,
    correction: ItemCorrection,
) -> None:
    """Store a corrected item. A correction identical to Gemini's version
    is dropped, so the item no longer shows as edited."""

    if is_added(original, index):
        corrections.added[index - len(original.products)] = as_product(correction)
        return

    if correction == as_correction(original.products[index]):
        corrections.items.pop(index, None)
    else:
        corrections.items[index] = correction


# ============================================================
# Views for the editor
# ============================================================


def item_view(
    original: TenderExtraction, corrections: TenderCorrections, index: int
) -> ItemView:

    common = dict(
        index=index,
        excluded=index in corrections.excluded,
        reviewed=index in corrections.reviewed,
    )

    if is_added(original, index):
        product = effective_item(original, corrections, index)
        return ItemView(
            **common,
            added=True,
            edited=False,
            product_name=product.product_name,
            product_type=product.product_type,
            quantity=product.quantity,
            requirements=[
                RequirementView(change="added", requirement=requirement)
                for requirement in product.technical_requirements
            ],
            removed_requirements=[],
        )

    source = original.products[index]
    correction = corrections.items.get(index) or as_correction(source)

    requirements = []
    kept = set()
    for entry in correction.requirements:
        before = (
            source.technical_requirements[entry.original_index]
            if entry.original_index is not None
            and entry.original_index < len(source.technical_requirements)
            else None
        )
        if before is None:
            change = "added"
        else:
            kept.add(entry.original_index)
            change = "edited" if entry.requirement != before else None

        requirements.append(
            RequirementView(
                original_index=entry.original_index if before else None,
                change=change,
                requirement=entry.requirement,
                original=before if change == "edited" else None,
            )
        )

    return ItemView(
        **common,
        added=False,
        edited=index in corrections.items,
        product_name=correction.product_name,
        product_type=correction.product_type,
        quantity=correction.quantity,
        original_name=source.product_name,
        original_type=source.product_type,
        original_quantity=source.quantity,
        requirements=requirements,
        removed_requirements=[
            RemovedRequirement(original_index=position, requirement=requirement)
            for position, requirement in enumerate(source.technical_requirements)
            if position not in kept
        ],
    )
