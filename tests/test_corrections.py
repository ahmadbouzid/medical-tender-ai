"""Tests for the owner's corrections layered on top of an extraction."""

from src.database.catalog import CatalogProduct
from src.extraction.corrections import (
    CorrectedRequirement,
    TenderCorrections,
    apply_correction,
    as_correction,
    effective_extraction,
    item_view,
)
from src.extraction.schemas import Product, TechnicalRequirement, Tender, TenderExtraction
from src.matching.engine import match_tender, similar_product_of_other_type


def exact(parameter, value, unit=None):
    return TechnicalRequirement(
        parameter=parameter, requirement_type="numeric_exact", operator="=",
        value=value, min_value=None, max_value=None, unit=unit,
    )


def extraction():
    return TenderExtraction(
        tender=Tender(title="t"),
        products=[
            Product(
                product_name="Bonde à gaz 7*4 m", product_type="gauze bandage", quantity=6000,
                technical_requirements=[exact("length", 4, "m"), exact("width", 7, "m")],
            ),
            Product(product_name="Gant stérile n° 7", product_type="other", quantity=5000,
                    technical_requirements=[]),
        ],
    )


def test_edited_requirement_keeps_gemini_original():
    original, corrections = extraction(), TenderCorrections()
    correction = as_correction(original.products[0])
    correction.requirements[1].requirement = exact("width", 7, "cm")

    apply_correction(original, corrections, 0, correction)
    view = item_view(original, corrections, 0)

    assert view.edited
    assert [r.change for r in view.requirements] == [None, "edited"]
    assert view.requirements[1].original.unit == "m"
    assert original.products[0].technical_requirements[1].unit == "m"
    assert effective_extraction(original, corrections).products[0].technical_requirements[1].unit == "cm"


def test_deleted_and_added_requirements_are_shown():
    original, corrections = extraction(), TenderCorrections()
    correction = as_correction(original.products[0])
    correction.requirements = [
        correction.requirements[0],
        CorrectedRequirement(requirement=exact("ply_count", 12)),
    ]

    apply_correction(original, corrections, 0, correction)
    view = item_view(original, corrections, 0)

    assert [r.change for r in view.requirements] == [None, "added"]
    assert [r.requirement.parameter for r in view.removed_requirements] == ["width"]


def test_correction_identical_to_original_is_not_an_edit():
    original, corrections = extraction(), TenderCorrections()
    edited = as_correction(original.products[0])
    edited.quantity = 1
    apply_correction(original, corrections, 0, edited)
    assert item_view(original, corrections, 0).edited

    apply_correction(original, corrections, 0, as_correction(original.products[0]))
    assert not item_view(original, corrections, 0).edited
    assert corrections.items == {}


def test_added_item_comes_after_original_positions():
    original = extraction()
    corrections = TenderCorrections(added=[Product(product_name="Megafix 5m", technical_requirements=[])])

    products = effective_extraction(original, corrections).products
    assert len(products) == 3
    assert item_view(original, corrections, 2).added


def test_excluded_items_are_not_matched_and_keep_positions():
    report = match_tender(extraction(), [], excluded={0})
    assert [item.index for item in report.items] == [1]
    assert report.summary.total == 1


def test_hint_when_named_like_a_product_of_another_type():
    catalog = [
        CatalogProduct(key="pleur", designation="Pleurevvac 2l", category="c",
                       product_type="chest drainage system", attributes=[]),
    ]
    item = Product(product_name="Pleurevvac 2l", product_type="other", technical_requirements=[])
    assert similar_product_of_other_type(item, catalog).key == "pleur"

    item.product_type = "chest drainage system"
    assert similar_product_of_other_type(item, catalog) is None


def test_no_hint_for_names_sharing_only_common_words():
    catalog = [
        CatalogProduct(key="comp", designation="Compresse stérile 7.5*7.5 /12 plis sachet de 10 compresse",
                       category="c", product_type="gauze compress", attributes=[]),
    ]
    item = Product(product_name="Gant stérile n° 7.5", product_type="other", technical_requirements=[])
    assert similar_product_of_other_type(item, catalog) is None
