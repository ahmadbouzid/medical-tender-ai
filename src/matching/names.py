"""Name similarity between a requested tender item and a catalog product.

Fuzzy similarity alone confuses products that differ only by size or
variant ("sachet de 5" vs "sachet de 10", "medium" vs "large"), so two
fixed guards run on top of it:

- every number in the requested name must appear in the product name;
- the names must not carry conflicting qualifiers (adult vs pediatric...).
"""

import re
import unicodedata

from rapidfuzz import fuzz


# Words within a group describe mutually exclusive variants.
CONFLICTING_QUALIFIERS = [
    {"small", "medium", "large", "xs", "xl", "xxl"},
    {"adulte", "adult", "pediatrique", "pediatric", "enfant", "neonatal"},
    {"sterile", "nonsterile"},
    {"latex", "sanslatex"},
    {"femoral", "femorale", "jugular", "jugulaire", "subclavian", "sousclaviere"},
]

NUMBER_PENALTY = 40

QUALIFIER_PENALTY = 40


def normalize(name: str) -> str:
    """Lowercase, strip accents, and split glued tokens like '10x10' or '3m'."""

    text = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode()
    text = text.lower().replace(",", ".")

    text = re.sub(r"non[\s-]*sterile", " nonsterile ", text)
    text = re.sub(r"\bpropre\b", " nonsterile ", text)
    text = re.sub(r"sans[\s-]*latex", " sanslatex ", text)

    text = re.sub(r"(\d)([a-z])", r"\1 \2", text)
    text = re.sub(r"([a-z])(\d)", r"\1 \2", text)
    text = re.sub(r"[^a-z0-9.]+", " ", text)
    text = re.sub(r"(?<!\d)\.|\.(?!\d)", " ", text)

    return " ".join(text.split())


def numbers(normalized: str) -> set[str]:
    return {
        str(float(token)).rstrip("0").rstrip(".")
        for token in re.findall(r"\d+(?:\.\d+)?", normalized)
    }


def qualifiers(normalized: str) -> list[set[str]]:
    tokens = set(normalized.split())
    return [group & tokens for group in CONFLICTING_QUALIFIERS]


def similarity(requested: str, product: str, strict: bool = False) -> tuple[float, list[str]]:
    """Return a 0-100 similarity score and the guards that lowered it.

    The default score is lenient: a name contained in the other scores 100,
    which is right for finding candidates. strict=True compares the whole
    names, so extra words ("... embout cathéter") lower the score; it is
    used before confirming a product on its name alone.
    """

    left, right = normalize(requested), normalize(product)

    score = fuzz.token_sort_ratio(left, right) if strict else fuzz.token_set_ratio(left, right)
    penalties = []

    missing = numbers(left) - numbers(right)
    if missing:
        score -= NUMBER_PENALTY
        penalties.append(f"size or count differs ({', '.join(sorted(missing))})")

    for wanted, offered in zip(qualifiers(left), qualifiers(right)):
        if wanted and offered and not wanted & offered:
            score -= QUALIFIER_PENALTY
            penalties.append(
                f"variant differs ({'/'.join(sorted(wanted))} vs {'/'.join(sorted(offered))})"
            )

    return max(score, 0.0), penalties
