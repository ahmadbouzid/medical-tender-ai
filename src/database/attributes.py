"""Product attribute model shared by the seed file and owner confirmations."""

import sqlite3
from typing import Literal, Optional, Union

from pydantic import BaseModel, StrictBool, StrictFloat, StrictInt, StrictStr, model_validator


Source = Literal["designation", "tender_spec", "datasheet", "owner"]


class Attribute(BaseModel):
    """One technical value: a number, a min-max range, yes/no or text."""

    name: str

    value: Optional[Union[StrictBool, StrictInt, StrictFloat, StrictStr]] = None

    min: Optional[float] = None

    max: Optional[float] = None

    unit: Optional[str] = None

    source: Source = "designation"

    @model_validator(mode="after")
    def check_shape(self):
        is_range = self.min is not None or self.max is not None

        if is_range and self.value is not None:
            raise ValueError(f"{self.name}: use either value or min/max")

        if is_range and (self.min is None or self.max is None):
            raise ValueError(f"{self.name}: a range needs both min and max")

        if is_range and self.min > self.max:
            raise ValueError(f"{self.name}: min is greater than max")

        if not is_range and self.value is None:
            raise ValueError(f"{self.name}: missing value")

        return self

    @property
    def value_type(self) -> str:
        if self.min is not None:
            return "range"
        if isinstance(self.value, bool):
            return "boolean"
        if isinstance(self.value, (int, float)):
            return "number"
        return "text"


def insert_attribute(connection: sqlite3.Connection, product_id: int, attribute: Attribute) -> None:
    kind = attribute.value_type

    connection.execute(
        """
        INSERT INTO product_attributes (
            product_id, name, value_type, value_num, min_value,
            max_value, value_bool, value_text, unit, source
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            product_id,
            attribute.name,
            kind,
            attribute.value if kind == "number" else None,
            attribute.min,
            attribute.max,
            int(attribute.value) if kind == "boolean" else None,
            attribute.value if kind == "text" else None,
            attribute.unit,
            attribute.source,
        ),
    )
