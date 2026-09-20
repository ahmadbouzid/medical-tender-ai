"""Rebuild the SQLite database from the hand-verified seed file.

The seed is the source of truth: the database file is deleted and rebuilt
on every run, then each offer's arithmetic is checked against the totals
declared in the original bid documents.

Usage:
    python -m src.database.seed [--seed PATH] [--db PATH]
"""

import argparse
import json
import sqlite3
import sys
from decimal import ROUND_HALF_UP, Decimal
from pathlib import Path
from typing import Literal, Optional

from pydantic import BaseModel, field_validator, model_validator

from src.database.attributes import Attribute, insert_attribute
from src.database.db import DB_PATH, ROOT, connect, create_schema
from src.database.owner_specs import OWNER_SPECS_PATH, apply_owner_specs, load_owner_specs


SEED_PATH = ROOT / "data" / "seed" / "catalog_seed.json"


# ============================================================
# Money
# ============================================================


def to_millimes(amount: str) -> int:
    """Convert a dinar amount written '1.200' into 1200 millimes."""

    if amount.count(".") != 1 or len(amount.split(".")[1]) != 3:
        raise ValueError(f"expected dinars with 3 decimals, got {amount!r}")

    return int(Decimal(amount) * 1000)


def ttc_unit_price(ht_millimes: int, vat_rate: int) -> int:
    """VAT-inclusive unit price, rounded half up to the millime."""

    return int(
        (Decimal(ht_millimes) * (100 + vat_rate) / 100).quantize(
            Decimal("1"), rounding=ROUND_HALF_UP
        )
    )


def dinars(millimes: int) -> str:
    return f"{millimes / 1000:,.3f}"


# ============================================================
# Seed models
# ============================================================


class Product(BaseModel):

    key: str

    designation: str

    category: str

    product_type: str

    brand: Optional[str] = None

    manufacturer_reference: Optional[str] = None

    origin_country: Optional[str] = None

    packaging_unit: Optional[Literal["unit", "box", "bag", "can"]] = None

    units_per_package: Optional[int] = None

    description: Optional[str] = None

    attributes: list[Attribute] = []

    review_notes: list[str] = []

    @field_validator("origin_country")
    @classmethod
    def check_country(cls, value):
        if value is not None and (len(value) != 2 or not value.isupper()):
            raise ValueError(f"origin_country must be ISO alpha-2, got {value!r}")
        return value


class OfferLine(BaseModel):

    item_number: int

    designation: str

    unit: Optional[str] = None

    quantity: int

    product: str

    unit_price_ht: str

    vat_rate: int

    declared_unit_price_ttc: Optional[str] = None

    declared_line_total_ttc: Optional[str] = None

    source_page: Optional[int] = None

    review_notes: list[str] = []


class Offer(BaseModel):

    bidder: str

    signed_on: Optional[str] = None

    declared_total_ht: Optional[str] = None

    declared_total_vat: Optional[str] = None

    declared_total_ttc: Optional[str] = None

    lines: list[OfferLine]


class Buyer(BaseModel):

    name: str

    city: Optional[str] = None


class Tender(BaseModel):

    key: str

    buyer: Buyer

    reference: str

    title: str

    submission_deadline: Optional[str] = None

    provisional_guarantee: Optional[str] = None

    source_document: Optional[str] = None

    offer: Offer


class Seed(BaseModel):

    products: list[Product]

    tenders: list[Tender]

    @model_validator(mode="after")
    def check_references(self):
        keys = [product.key for product in self.products]

        duplicates = {key for key in keys if keys.count(key) > 1}
        if duplicates:
            raise ValueError(f"duplicate product keys: {sorted(duplicates)}")

        for tender in self.tenders:
            for line in tender.offer.lines:
                if line.product not in keys:
                    raise ValueError(
                        f"{tender.key} item {line.item_number}: "
                        f"unknown product {line.product!r}"
                    )

        return self


# ============================================================
# Loading
# ============================================================


def optional_millimes(amount: Optional[str]) -> Optional[int]:
    return to_millimes(amount) if amount is not None else None


def notes(items: list[str]) -> Optional[str]:
    return "\n".join(items) if items else None


def load(connection: sqlite3.Connection, seed: Seed) -> None:

    product_ids: dict[str, int] = {}

    for product in seed.products:

        brand_id = None
        if product.brand:
            connection.execute(
                "INSERT OR IGNORE INTO brands (name) VALUES (?)", (product.brand,)
            )
            brand_id = connection.execute(
                "SELECT id FROM brands WHERE name = ?", (product.brand,)
            ).fetchone()["id"]

        cursor = connection.execute(
            """
            INSERT INTO products (
                key, designation, category, product_type, brand_id,
                manufacturer_reference, origin_country, packaging_unit,
                units_per_package, description, review_notes
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                product.key,
                product.designation,
                product.category,
                product.product_type.strip().lower(),
                brand_id,
                product.manufacturer_reference,
                product.origin_country,
                product.packaging_unit,
                product.units_per_package,
                product.description,
                notes(product.review_notes),
            ),
        )
        product_ids[product.key] = cursor.lastrowid

        for attribute in product.attributes:
            insert_attribute(connection, cursor.lastrowid, attribute)

    for tender in seed.tenders:

        connection.execute(
            "INSERT OR IGNORE INTO buyers (name, city) VALUES (?, ?)",
            (tender.buyer.name, tender.buyer.city),
        )
        buyer_id = connection.execute(
            "SELECT id FROM buyers WHERE name = ?", (tender.buyer.name,)
        ).fetchone()["id"]

        tender_id = connection.execute(
            """
            INSERT INTO tenders (
                key, buyer_id, reference, title, submission_deadline,
                provisional_guarantee_millimes, source_document
            ) VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (
                tender.key,
                buyer_id,
                tender.reference,
                tender.title,
                tender.submission_deadline,
                optional_millimes(tender.provisional_guarantee),
                tender.source_document,
            ),
        ).lastrowid

        offer = tender.offer
        offer_id = connection.execute(
            """
            INSERT INTO offers (
                tender_id, bidder, signed_on, declared_total_ht_millimes,
                declared_total_vat_millimes, declared_total_ttc_millimes
            ) VALUES (?, ?, ?, ?, ?, ?)
            """,
            (
                tender_id,
                offer.bidder,
                offer.signed_on,
                optional_millimes(offer.declared_total_ht),
                optional_millimes(offer.declared_total_vat),
                optional_millimes(offer.declared_total_ttc),
            ),
        ).lastrowid

        for line in offer.lines:
            item_id = connection.execute(
                """
                INSERT INTO tender_items (tender_id, item_number, designation, unit, quantity)
                VALUES (?, ?, ?, ?, ?)
                """,
                (tender_id, line.item_number, line.designation, line.unit, line.quantity),
            ).lastrowid

            connection.execute(
                """
                INSERT INTO offer_lines (
                    offer_id, tender_item_id, product_id, unit_price_ht_millimes,
                    vat_rate, declared_unit_price_ttc_millimes,
                    declared_line_total_ttc_millimes, source_page, review_notes
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    offer_id,
                    item_id,
                    product_ids[line.product],
                    to_millimes(line.unit_price_ht),
                    line.vat_rate,
                    optional_millimes(line.declared_unit_price_ttc),
                    optional_millimes(line.declared_line_total_ttc),
                    line.source_page,
                    notes(line.review_notes),
                ),
            )


# ============================================================
# Verification
# ============================================================


def verify(connection: sqlite3.Connection) -> list[str]:
    """Recompute every price in Python and compare with the bid documents."""

    errors = []

    lines = connection.execute(
        """
        SELECT v.*, o.id AS offer_id
        FROM v_offer_lines v
        JOIN tenders t ON t.key = v.tender_key
        JOIN offers o  ON o.tender_id = t.id
        """
    ).fetchall()

    for line in lines:
        label = f"{line['tender_key']} item {line['item_number']}"
        unit_ttc = ttc_unit_price(line["unit_price_ht_millimes"], line["vat_rate"])

        # The SQL view must agree with exact decimal arithmetic.
        if unit_ttc != line["unit_price_ttc_millimes"]:
            errors.append(f"{label}: view TTC {line['unit_price_ttc_millimes']} != {unit_ttc}")

        declared_unit = line["declared_unit_price_ttc_millimes"]
        if declared_unit is not None and declared_unit != unit_ttc:
            errors.append(
                f"{label}: unit TTC {dinars(unit_ttc)} != declared {dinars(declared_unit)}"
            )

        declared_total = line["declared_line_total_ttc_millimes"]
        if declared_total is not None and declared_total != line["quantity"] * unit_ttc:
            errors.append(
                f"{label}: line TTC {dinars(line['quantity'] * unit_ttc)} "
                f"!= declared {dinars(declared_total)}"
            )

    for offer in connection.execute(
        """
        SELECT o.*, t.key AS tender_key,
               SUM(v.line_total_ht_millimes)  AS total_ht,
               SUM(v.line_total_ttc_millimes) AS total_ttc
        FROM offers o
        JOIN tenders t       ON t.id = o.tender_id
        JOIN v_offer_lines v ON v.tender_key = t.key
        GROUP BY o.id
        """
    ):
        computed = {
            "HT": offer["total_ht"],
            "VAT": offer["total_ttc"] - offer["total_ht"],
            "TTC": offer["total_ttc"],
        }
        declared = {
            "HT": offer["declared_total_ht_millimes"],
            "VAT": offer["declared_total_vat_millimes"],
            "TTC": offer["declared_total_ttc_millimes"],
        }
        for name, value in declared.items():
            if value is not None and value != computed[name]:
                errors.append(
                    f"{offer['tender_key']}: total {name} {dinars(computed[name])} "
                    f"!= declared {dinars(value)}"
                )

    return errors


def report(connection: sqlite3.Connection) -> None:

    counts = {
        table: connection.execute(f"SELECT COUNT(*) FROM {table}").fetchone()[0]
        for table in (
            "brands", "products", "product_attributes",
            "buyers", "tenders", "offers", "offer_lines",
        )
    }
    print("Loaded: " + ", ".join(f"{count} {table}" for table, count in counts.items()))

    print("\nOffers:")
    for row in connection.execute(
        """
        SELECT b.name AS buyer, t.reference, COUNT(*) AS lines,
               SUM(v.line_total_ttc_millimes) AS total_ttc
        FROM v_offer_lines v
        JOIN tenders t ON t.key = v.tender_key
        JOIN buyers b  ON b.id = t.buyer_id
        GROUP BY t.id
        """
    ):
        print(
            f"  {row['buyer']} {row['reference']}: "
            f"{row['lines']} lines, {dinars(row['total_ttc'])} TND TTC"
        )

    flagged = connection.execute(
        """
        SELECT key AS label, review_notes FROM products WHERE review_notes IS NOT NULL
        UNION ALL
        SELECT t.key || ' item ' || ti.item_number, ol.review_notes
        FROM offer_lines ol
        JOIN tender_items ti ON ti.id = ol.tender_item_id
        JOIN tenders t       ON t.id = ti.tender_id
        WHERE ol.review_notes IS NOT NULL
        """
    ).fetchall()

    flagged_notes = [
        (row["label"], note)
        for row in flagged
        for note in row["review_notes"].splitlines()
    ]

    print(f"\nOpen review notes ({len(flagged_notes)}):")
    for label, note in flagged_notes:
        print(f"  - {label}: {note}")


def main() -> int:

    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--seed", type=Path, default=SEED_PATH)
    parser.add_argument("--db", type=Path, default=DB_PATH)
    parser.add_argument("--owner-specs", type=Path, default=OWNER_SPECS_PATH)
    args = parser.parse_args()

    seed = Seed.model_validate(json.loads(args.seed.read_text(encoding="utf-8")))

    args.db.parent.mkdir(parents=True, exist_ok=True)
    args.db.unlink(missing_ok=True)

    connection = connect(args.db)
    try:
        with connection:
            create_schema(connection)
            load(connection, seed)
            owner_specs = load_owner_specs(args.owner_specs)
            unknown = apply_owner_specs(connection, owner_specs)

        report(connection)
        print(f"\nOwner-confirmed specifications merged: {len(owner_specs.attributes) - len(unknown)}")
        for key in unknown:
            print(f"  ! skipped a confirmation for unknown product {key!r}")
        errors = verify(connection)
    finally:
        connection.close()

    if errors:
        print("\nVERIFICATION FAILED:")
        for error in errors:
            print(f"  ✗ {error}")
        return 1

    print(f"\n✓ Every price and total matches the bid documents. Database: {args.db}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
