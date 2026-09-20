"""Tests for the fixed matching rules agreed with the business owner."""

import json
from pathlib import Path

import pytest

from src.database.catalog import CatalogAttribute, CatalogProduct
from src.extraction.schemas import Product, TechnicalRequirement, TenderExtraction
from src.matching.engine import match_item, match_tender
from src.matching.names import similarity
from src.matching.rules import check_requirement
from src.matching.units import convert


FIXTURES = Path(__file__).parent / "fixtures"


def requirement(kind, value=None, unit=None, original=None, min_value=None, max_value=None):
    operator = {"numeric_minimum": ">=", "numeric_maximum": "<=", "numeric_exact": "="}.get(kind)
    return TechnicalRequirement(
        parameter="x", requirement_type=kind, operator=operator, value=value,
        min_value=min_value, max_value=max_value, unit=unit, original_requirement=original,
    )


def number(value, unit=None):
    return CatalogAttribute(name="x", value_type="number", value_num=value, unit=unit, source="datasheet")


def verdict(req, attribute):
    return check_requirement(req, attribute).verdict


# ============================================================
# Numeric rules
# ============================================================


def test_minimum():
    assert verdict(requirement("numeric_minimum", 150, "kg"), number(150, "kg")) == "met"
    assert verdict(requirement("numeric_minimum", 150, "kg"), number(120, "kg")) == "not_met"


def test_maximum():
    assert verdict(requirement("numeric_maximum", 60, "s"), number(45, "s")) == "met"
    assert verdict(requirement("numeric_maximum", 60, "s"), number(61, "s")) == "not_met"


def test_exact_is_strict_without_approx_wording():
    req = requirement("numeric_exact", 40, "mm", original="Frame diameter: 40 mm")
    assert verdict(req, number(40, "mm")) == "met"
    assert verdict(req, number(41, "mm")) == "not_met"


def test_exact_allows_ten_percent_when_tender_says_approx():
    req = requirement("numeric_exact", 40, "mm", original="Frame, diameter: approx. 40 mm")
    assert verdict(req, number(43.9, "mm")) == "met"
    assert verdict(req, number(44.5, "mm")) == "not_met"

    french = requirement("numeric_exact", 30, "kg/m3", original="densité environ 30 kg/m3")
    assert verdict(french, number(32, "kg/m3")) == "met"


def test_range_requirement_and_range_product_overlap():
    req = requirement("numeric_range", None, "cm", min_value=18, max_value=20)
    assert verdict(req, number(19, "cm")) == "met"
    assert verdict(req, number(25, "cm")) == "not_met"

    sizes = CatalogAttribute(name="x", value_type="range", min_value=15, max_value=18, unit="cm", source="datasheet")
    assert verdict(req, sizes) == "met"


# ============================================================
# Units
# ============================================================


def test_units_are_converted():
    assert convert(4, "m", "cm") == pytest.approx(400)
    assert verdict(requirement("numeric_minimum", 100, "mm"), number(12, "cm")) == "met"
    assert verdict(requirement("numeric_exact", 5, "L"), number(5000, "ml")) == "met"


def test_missing_or_incompatible_unit_needs_verification():
    assert verdict(requirement("numeric_exact", 10, "cm"), number(10)) == "to_verify"
    assert verdict(requirement("numeric_exact", 10), number(10, "cm")) == "to_verify"
    assert verdict(requirement("numeric_exact", 10, "cm"), number(10, "Fr")) == "to_verify"


def test_unitless_counts_compare_directly():
    assert verdict(requirement("numeric_exact", 12), number(12)) == "met"


def test_gauge_is_not_mistaken_for_grams():
    assert verdict(requirement("numeric_exact", 16, "G"), number(16, "g")) == "to_verify"


# ============================================================
# Other requirement types
# ============================================================


def test_missing_specification_is_never_a_failure():
    assert verdict(requirement("numeric_minimum", 150, "kg"), None) == "to_verify"


def test_boolean():
    yes = CatalogAttribute(name="x", value_type="boolean", value_bool=True, source="datasheet")
    assert verdict(requirement("boolean", True), yes) == "met"
    assert verdict(requirement("boolean", False), yes) == "not_met"


def test_descriptions_pass_only_when_clearly_equal():
    text = CatalogAttribute(name="x", value_type="text", value_text="epoxy coated tubular steel", source="datasheet")
    assert verdict(requirement("categorical", "Epoxy coated tubular steel"), text) == "met"
    assert verdict(requirement("categorical", "stainless steel"), text) == "to_verify"


# ============================================================
# Names
# ============================================================


def test_sizes_in_names_must_match():
    same, _ = similarity("Compresse stérile 10x10 12 plis sachet de 5",
                         "Compresse stérile 10*10 /12 plis sachet de 5 compresse")
    other, penalties = similarity("Compresse stérile 10x10 12 plis sachet de 5",
                                  "Compresse stérile 10*10 /12 plis sachet de 10 compresse")
    assert same >= 90
    assert other < 70 and penalties


def test_conflicting_variants_do_not_match():
    score, _ = similarity("Gant propre large bte 100", "Gant propre medium bte 100")
    assert score < 70


def test_accents_and_typos_still_match():
    score, _ = similarity("Désilet fémoral", "DESILET FEMORAL")
    assert score == 100


# ============================================================
# Item status and overrides
# ============================================================


CATALOG = [
    CatalogProduct(
        key="bed", designation="Delivery bed 2 sections", category="furniture", product_type="delivery bed",
        attributes=[CatalogAttribute(name="carrying_capacity", value_type="number",
                                     value_num=120, unit="kg", source="datasheet")],
    ),
    CatalogProduct(key="couch", designation="Examination couch", category="furniture", product_type="examination couch"),
]


def item(requirements, product_type="delivery bed", name="Delivery bed 2 sections"):
    return Product(product_name=name, product_type=product_type, quantity=4, technical_requirements=requirements)


def capacity(minimum):
    req = requirement("numeric_minimum", minimum, "kg")
    return req.model_copy(update={"parameter": "carrying_capacity"})


def test_one_failed_requirement_makes_the_item_not_compliant():
    assert match_item(0, item([capacity(150)]), CATALOG).status == "not_compliant"
    assert match_item(0, item([capacity(100)]), CATALOG).status == "compliant"


def test_item_without_requirements_is_confirmed_only_on_a_near_identical_name():
    identical = match_item(0, item([]), CATALOG)
    assert identical.status == "compliant" and identical.note

    similar = match_item(0, item([], name="Delivery bed 2 sections electric"), CATALOG)
    assert similar.product and similar.similarity < 90
    assert similar.status == "to_verify"


def test_owner_can_choose_another_product_or_none():
    chosen = match_item(0, item([capacity(100)]), CATALOG, override="couch", has_override=True)
    assert chosen.product.key == "couch" and chosen.chosen_by == "owner"
    assert chosen.status == "to_verify"

    none = match_item(0, item([capacity(100)]), CATALOG, override=None, has_override=True)
    assert none.status == "no_match" and none.chosen_by == "owner"


def test_zaghouan_fixture_matches_the_products_actually_bid():
    """The five products BM Médicale bid on for Zaghouan 02/2026 must be found,
    and nothing else. Uses the real catalog database."""

    from src.database.catalog import load_catalog
    from src.database.db import DB_PATH, connect

    if not DB_PATH.exists():
        pytest.skip("run python -m src.database.seed first")

    extraction = TenderExtraction.model_validate(
        json.loads((FIXTURES / "zaghouan_02_2026_extraction.json").read_text(encoding="utf-8"))
    )
    report = match_tender(extraction, load_catalog(connect()))

    matched = {i.product_name for i in report.items if i.product}
    assert matched == {
        "KIT DE BRANCHEMENT ET DEBRANCHEMENT", "HEMOCLAV JUGULAIRE",
        "CONCENTRE D'ACIDE cc1.5%", "CITROSTERILE SOLUTION DESINFECTANTE", "DESILET FEMORAL",
    }
    assert report.summary.compliant == 2
    assert report.summary.no_match == 9


# ============================================================
# Product types, orientation, counts, owner confirmations
# ============================================================


CANNULA = CatalogProduct(key="cannula", designation="Lunette d'O2 adulte", category="oxygen", product_type="nasal oxygen cannula")


def test_products_of_another_type_never_match():
    ambu = Product(product_name="Ombu d'O2 adulte", product_type="manual resuscitator", technical_requirements=[])
    assert match_item(0, ambu, [CANNULA]).status == "no_match"


def test_other_type_gets_no_automatic_match():
    unknown = Product(product_name="Lunette d'O2 adulte", product_type="other", technical_requirements=[])
    assert match_item(0, unknown, [CANNULA]).status == "no_match"


def test_extractions_without_types_fall_back_to_names():
    legacy = Product(product_name="Lunette d'O2 adulte", technical_requirements=[])
    assert match_item(0, legacy, [CANNULA]).product.key == "cannula"


def test_length_is_always_the_longer_side():
    sponge = CatalogProduct(
        key="sponge", designation="Compresse laparatomique 40*50 cm", category="dressings", product_type="laparotomy sponge",
        attributes=[
            CatalogAttribute(name="length", value_type="number", value_num=50, unit="cm", source="designation"),
            CatalogAttribute(name="width", value_type="number", value_num=40, unit="cm", source="designation"),
        ],
    )
    width = requirement("numeric_exact", 50, "cm").model_copy(update={"parameter": "width"})
    length = requirement("numeric_exact", 40, "cm").model_copy(update={"parameter": "length"})
    tender = Product(product_name="Compresse laparatomique 40*50 cm", product_type="laparotomy sponge",
                     technical_requirements=[width, length])
    assert match_item(0, tender, [sponge]).status == "compliant"


def test_counting_words_are_not_units():
    plies = requirement("numeric_exact", 12, "plis")
    assert verdict(plies, number(12)) == "met"


def test_owner_confirmation_upgrades_only_to_verify_items():
    missing_spec = item([requirement("numeric_minimum", 10, "cm").model_copy(update={"parameter": "height"})])
    confirmed = match_item(0, missing_spec, CATALOG, confirmed_product="bed")
    assert confirmed.status == "compliant" and confirmed.confirmed_by_owner

    failing = match_item(0, item([capacity(150)]), CATALOG, confirmed_product="bed")
    assert failing.status == "not_compliant" and not failing.confirmed_by_owner

    other_product = match_item(0, missing_spec, CATALOG, override="couch", has_override=True, confirmed_product="bed")
    assert not other_product.confirmed_by_owner


def test_owner_value_takes_priority_over_catalog_sources():
    product = CatalogProduct(
        key="p", designation="p", category="c", product_type="t",
        attributes=[
            CatalogAttribute(name="size", value_type="text", value_text="M", source="designation"),
            CatalogAttribute(name="size", value_type="text", value_text="medium", source="owner"),
        ],
    )
    assert product.attribute("size").value_text == "medium"


def test_owner_specifications_are_saved_and_survive_a_rebuild(tmp_path):
    from src.database.db import connect, create_schema
    from src.database.owner_specs import OwnerAttribute, apply_owner_specs, load_owner_specs, save_owner_attribute

    specs_file = tmp_path / "owner_confirmed.json"

    def fresh_database():
        connection = connect(tmp_path / "test.db")
        connection.executescript("DROP VIEW IF EXISTS v_offer_lines;" + "".join(
            f"DROP TABLE IF EXISTS {t};" for t in
            ("offer_lines", "offers", "tender_items", "tenders", "buyers", "product_attributes", "products", "brands")))
        create_schema(connection)
        connection.execute("INSERT INTO products (key, designation, category, product_type) VALUES ('kit', 'Kit', 'c', 't')")
        return connection

    connection = fresh_database()
    save_owner_attribute(connection, OwnerAttribute(product="kit", name="drape_length", value=50, unit="cm"), specs_file)
    save_owner_attribute(connection, OwnerAttribute(product="kit", name="drape_length", value=55, unit="cm"), specs_file)

    stored = load_owner_specs(specs_file).attributes
    assert len(stored) == 1 and stored[0].value == 55

    rebuilt = fresh_database()
    assert apply_owner_specs(rebuilt, load_owner_specs(specs_file)) == []
    row = rebuilt.execute("SELECT value_num, source FROM product_attributes WHERE name = 'drape_length'").fetchone()
    assert (row["value_num"], row["source"]) == (55, "owner")


def test_confirming_raises_confirmed_and_lowers_still_to_verify():
    missing_spec = item([requirement("numeric_minimum", 10, "cm").model_copy(update={"parameter": "height"})])
    tender = TenderExtraction(tender={}, products=[missing_spec])

    before = match_tender(tender, CATALOG).summary
    after = match_tender(tender, CATALOG, confirmations={0: "bed"}).summary

    assert (before.confirmed_percent, before.to_verify_percent) == (0, 100)
    assert (after.confirmed_percent, after.to_verify_percent) == (100, 0)
    assert before.potential_percent == after.potential_percent == 100
