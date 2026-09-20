"""Turn a matching result into a bid recommendation with fixed rules.

Only tender lines where the owner has a product count towards the verdict:
big pharmacy tenders list hundreds of items outside a supplier's catalog,
and a supplier may bid on part of a tender."""

from typing import Literal, Optional

from pydantic import BaseModel, Field

from src.matching.engine import MatchingReport


Verdict = Literal["recommended", "bid_after_checks", "not_recommended"]

VERDICT_LABELS: dict[str, str] = {
    "recommended": "Recommended to bid",
    "bid_after_checks": "Bid after checks",
    "not_recommended": "Not recommended",
}

# "Recommended to bid": at least this share of your lines confirmed compliant,
# with nothing left to verify.
RECOMMENDED_CONFIRMED_PERCENT = 80

# "Bid after checks": at least this share of your lines compliant or to verify.
BID_AFTER_CHECKS_POSSIBLE_PERCENT = 50

# Every positive verdict needs at least this many lines you could bid on.
MIN_BIDDABLE_LINES = 1


class Thresholds(BaseModel):

    recommended_confirmed_percent: int = RECOMMENDED_CONFIRMED_PERCENT

    bid_after_checks_possible_percent: int = BID_AFTER_CHECKS_POSSIBLE_PERCENT

    min_biddable_lines: int = MIN_BIDDABLE_LINES


class DecisionFigures(BaseModel):

    tender_lines: int

    # Lines where a product of yours was matched (compliant, to verify or not compliant).
    in_catalog: int

    compliant: int

    to_verify: int

    not_compliant: int

    outside_catalog: int

    # Shares of in_catalog, rounded down so a displayed 80% never hides 79.6%.
    confirmed_percent: int

    possible_percent: int


class DecisionRule(BaseModel):
    """One condition of the verdict, and whether this tender satisfies it."""

    verdict: Verdict

    condition: str

    actual: str

    passed: bool


class OwnerDecision(BaseModel):
    """The owner's override of the verdict and their note for the report."""

    verdict: Optional[Verdict] = None

    # The rules' verdict when the owner overrode it, to flag later changes.
    rule_verdict_at_override: Optional[Verdict] = None

    note: str = Field(default="", max_length=2000)

    updated_at: Optional[str] = None


class DecisionReport(BaseModel):

    rule_verdict: Verdict

    verdict: Verdict

    overridden: bool

    # The owner overrode an earlier verdict, and the rules now say something else.
    rules_changed_since_override: bool

    summary: str

    figures: DecisionFigures

    thresholds: Thresholds

    rules: list[DecisionRule]

    owner: OwnerDecision

    matching: MatchingReport


# ============================================================
# Rules
# ============================================================


def figures_of(matching: MatchingReport) -> DecisionFigures:
    s = matching.summary
    in_catalog = s.compliant + s.to_verify + s.not_compliant

    def share(count: int) -> int:
        return 100 * count // in_catalog if in_catalog else 0

    return DecisionFigures(
        tender_lines=s.total,
        in_catalog=in_catalog,
        compliant=s.compliant,
        to_verify=s.to_verify,
        not_compliant=s.not_compliant,
        outside_catalog=s.no_match,
        confirmed_percent=share(s.compliant),
        possible_percent=share(s.compliant + s.to_verify),
    )


def at_least(count: int, total: int, percent: int) -> bool:
    """count / total >= percent%, without rounding."""

    return total > 0 and 100 * count >= percent * total


def evaluate_rules(f: DecisionFigures, t: Thresholds) -> list[DecisionRule]:
    lines = lambda n: f"{n} line{'' if n == 1 else 's'}"  # noqa: E731
    possible = f.compliant + f.to_verify

    return [
        DecisionRule(
            verdict="recommended",
            condition=f"At least {t.recommended_confirmed_percent}% of your lines are confirmed compliant",
            actual=f"{f.confirmed_percent}% ({f.compliant} of {f.in_catalog})",
            passed=at_least(f.compliant, f.in_catalog, t.recommended_confirmed_percent),
        ),
        DecisionRule(
            verdict="recommended",
            condition="No line is left to verify",
            actual=f"{lines(f.to_verify)} to verify",
            passed=f.to_verify == 0,
        ),
        DecisionRule(
            verdict="recommended",
            condition=f"At least {lines(t.min_biddable_lines)} confirmed compliant",
            actual=lines(f.compliant),
            passed=f.compliant >= t.min_biddable_lines,
        ),
        DecisionRule(
            verdict="bid_after_checks",
            condition=(
                f"At least {t.bid_after_checks_possible_percent}% of your lines are "
                "compliant or to verify"
            ),
            actual=f"{f.possible_percent}% ({possible} of {f.in_catalog})",
            passed=at_least(possible, f.in_catalog, t.bid_after_checks_possible_percent),
        ),
        DecisionRule(
            verdict="bid_after_checks",
            condition=f"At least {lines(t.min_biddable_lines)} compliant or to verify",
            actual=lines(possible),
            passed=possible >= t.min_biddable_lines,
        ),
    ]


def decide(rules: list[DecisionRule]) -> Verdict:
    for verdict in ("recommended", "bid_after_checks"):
        if all(rule.passed for rule in rules if rule.verdict == verdict):
            return verdict
    return "not_recommended"


def summarize(verdict: Verdict, f: DecisionFigures) -> str:
    if f.in_catalog == 0:
        return (
            f"None of the {f.tender_lines} tender lines matches a product in your catalog."
        )

    scope = f"You have a product for {f.in_catalog} of the {f.tender_lines} tender lines"

    if verdict == "recommended":
        return f"{scope}, and {f.compliant} of them are confirmed compliant."
    if verdict == "bid_after_checks":
        return (
            f"{scope}: {f.compliant} are confirmed compliant and {f.to_verify} "
            "need checking before you bid."
        )
    return (
        f"{scope}, but only {f.compliant + f.to_verify} could be offered "
        f"({f.not_compliant} fail a requirement)."
    )


def build_decision(
    matching: MatchingReport,
    owner: Optional[OwnerDecision] = None,
    thresholds: Optional[Thresholds] = None,
) -> DecisionReport:

    owner = owner or OwnerDecision()
    thresholds = thresholds or Thresholds()

    figures = figures_of(matching)
    rules = evaluate_rules(figures, thresholds)
    rule_verdict = decide(rules)

    overridden = owner.verdict is not None and owner.verdict != rule_verdict
    verdict = owner.verdict if overridden else rule_verdict

    return DecisionReport(
        rule_verdict=rule_verdict,
        verdict=verdict,
        overridden=overridden,
        rules_changed_since_override=(
            owner.verdict is not None
            and owner.rule_verdict_at_override is not None
            and owner.rule_verdict_at_override != rule_verdict
        ),
        summary=summarize(rule_verdict, figures),
        figures=figures,
        thresholds=thresholds,
        rules=rules,
        owner=owner,
        matching=matching,
    )
