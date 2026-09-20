"""Specifications confirmed by the owner in the matching page.

They live in their own file, separate from the hand-verified seed, so a
database rebuild never erases them and owner input stays distinguishable
from transcribed data. Each confirmation is written to the file and to the
live database at the same time.
"""

import json
import sqlite3
from datetime import datetime, timezone
from pathlib import Path

from pydantic import BaseModel, field_validator

from src.database.attributes import Attribute, insert_attribute
from src.database.db import ROOT


OWNER_SPECS_PATH = ROOT / "data" / "catalog" / "owner_confirmed.json"


class OwnerAttribute(Attribute):

    product: str

    confirmed_at: str = ""

    @field_validator("source")
    @classmethod
    def always_owner(cls, value):
        return "owner"


class OwnerSpecs(BaseModel):

    attributes: list[OwnerAttribute] = []


def load_owner_specs(path: Path = OWNER_SPECS_PATH) -> OwnerSpecs:
    if not path.exists():
        return OwnerSpecs()
    return OwnerSpecs.model_validate(json.loads(path.read_text(encoding="utf-8")))


def product_id(connection: sqlite3.Connection, key: str) -> int | None:
    row = connection.execute("SELECT id FROM products WHERE key = ?", (key,)).fetchone()
    return row["id"] if row else None


def apply_owner_specs(connection: sqlite3.Connection, specs: OwnerSpecs) -> list[str]:
    """Insert owner attributes into the database; return keys of unknown products."""

    unknown = []
    for attribute in specs.attributes:
        found = product_id(connection, attribute.product)
        if found is None:
            unknown.append(attribute.product)
            continue
        insert_attribute(connection, found, Attribute(**attribute.model_dump(exclude={"product", "confirmed_at"}) | {"source": "owner"}))
    return unknown


def save_owner_attribute(
    connection: sqlite3.Connection,
    attribute: OwnerAttribute,
    path: Path = OWNER_SPECS_PATH,
) -> OwnerAttribute:
    """Replace any earlier owner value for the same product and attribute."""

    found = product_id(connection, attribute.product)
    if found is None:
        raise KeyError(attribute.product)

    attribute = attribute.model_copy(
        update={"source": "owner", "confirmed_at": datetime.now(timezone.utc).isoformat()}
    )

    specs = load_owner_specs(path)
    specs.attributes = [
        existing
        for existing in specs.attributes
        if (existing.product, existing.name) != (attribute.product, attribute.name)
    ] + [attribute]

    with connection:
        connection.execute(
            "DELETE FROM product_attributes WHERE product_id = ? AND name = ? AND source = 'owner'",
            (found, attribute.name),
        )
        insert_attribute(
            connection,
            found,
            Attribute(**attribute.model_dump(exclude={"product", "confirmed_at"})),
        )

    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(specs.model_dump_json(indent=2), encoding="utf-8")

    return attribute
