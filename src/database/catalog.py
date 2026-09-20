"""Read the product catalog out of the SQLite database."""

import sqlite3
from typing import Literal, Optional

from pydantic import BaseModel


# When a product has the same attribute from several sources, the most
# authoritative one wins.
SOURCE_PRIORITY = {"owner": 0, "datasheet": 1, "tender_spec": 2, "designation": 3}


class CatalogAttribute(BaseModel):

    name: str

    value_type: Literal["number", "range", "boolean", "text"]

    value_num: Optional[float] = None

    min_value: Optional[float] = None

    max_value: Optional[float] = None

    value_bool: Optional[bool] = None

    value_text: Optional[str] = None

    unit: Optional[str] = None

    source: Literal["designation", "tender_spec", "datasheet", "owner"]


class CatalogProduct(BaseModel):

    key: str

    designation: str

    category: str

    product_type: str

    brand: Optional[str] = None

    manufacturer_reference: Optional[str] = None

    origin_country: Optional[str] = None

    attributes: list[CatalogAttribute] = []

    def attribute(self, name: str) -> Optional[CatalogAttribute]:
        found = [attribute for attribute in self.attributes if attribute.name == name]
        return min(found, key=lambda a: SOURCE_PRIORITY[a.source]) if found else None


def load_catalog(connection: sqlite3.Connection) -> list[CatalogProduct]:

    products = {
        row["id"]: CatalogProduct(
            key=row["key"],
            designation=row["designation"],
            category=row["category"],
            product_type=row["product_type"],
            brand=row["brand"],
            manufacturer_reference=row["manufacturer_reference"],
            origin_country=row["origin_country"],
        )
        for row in connection.execute(
            """
            SELECT p.id, p.key, p.designation, p.category, p.product_type, b.name AS brand,
                   p.manufacturer_reference, p.origin_country
            FROM products p
            LEFT JOIN brands b ON b.id = p.brand_id
            ORDER BY p.designation
            """
        )
    }

    for row in connection.execute("SELECT * FROM product_attributes"):
        products[row["product_id"]].attributes.append(
            CatalogAttribute(
                name=row["name"],
                value_type=row["value_type"],
                value_num=row["value_num"],
                min_value=row["min_value"],
                max_value=row["max_value"],
                value_bool=None if row["value_bool"] is None else bool(row["value_bool"]),
                value_text=row["value_text"],
                unit=row["unit"],
                source=row["source"],
            )
        )

    return list(products.values())
