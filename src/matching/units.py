"""Unit normalization and conversion for requirement checks."""

from typing import Optional


# Each dimension maps units to a factor relative to its base unit.
DIMENSIONS = {
    "length": {"mm": 0.001, "cm": 0.01, "m": 1.0},
    "mass": {"mg": 0.000001, "g": 0.001, "kg": 1.0},
    "volume": {"ml": 0.001, "cl": 0.01, "dl": 0.1, "l": 1.0},
}

ALIASES = {
    "millimeter": "mm", "millimetre": "mm",
    "centimeter": "cm", "centimetre": "cm",
    "meter": "m", "metre": "m",
    "gram": "g", "gramme": "g", "grams": "g",
    "kilogram": "kg", "kilogramme": "kg",
    "milliliter": "ml", "millilitre": "ml",
    "liter": "l", "litre": "l", "litres": "l", "liters": "l", "lt": "l",
    "french": "fr", "f": "fr",
}


# Words that only name what is being counted ("12 plis") carry no unit.
COUNTING_WORDS = {
    "pli", "plis", "ply", "plies", "piece", "pieces", "pcs", "pc", "unit", "units",
    "unite", "unites", "unité", "unités", "compresse", "compresses", "pair", "pairs",
    "paire", "paires", "voie", "voies", "way", "ways", "lumen", "lumens",
}


def normalize_unit(unit: Optional[str]) -> Optional[str]:
    if unit is None or not unit.strip() or unit.strip().lower() in COUNTING_WORDS:
        return None

    unit = unit.strip()

    # Needle gauge is written 'G'; lowercasing would turn it into grams.
    if unit == "G":
        return "gauge"

    unit = unit.lower().replace(" ", "")
    return ALIASES.get(unit, unit)


def convert(value: float, unit: Optional[str], target: Optional[str]) -> Optional[float]:
    """Convert value from unit to target, or None when they are incompatible."""

    unit, target = normalize_unit(unit), normalize_unit(target)

    if unit == target:
        return value

    for factors in DIMENSIONS.values():
        if unit in factors and target in factors:
            return value * factors[unit] / factors[target]

    return None
