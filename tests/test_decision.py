"""Tests for the fixed bid-recommendation rules agreed with the business owner."""

from src.matching.decision import OwnerDecision, build_decision
from src.matching.engine import CoverageSummary, ItemMatch, MatchingReport


def matching(compliant=0, to_verify=0, not_compliant=0, no_match=0) -> MatchingReport:
    statuses = (
        ["compliant"] * compliant
        + ["to_verify"] * to_verify
        + ["not_compliant"] * not_compliant
        + ["no_match"] * no_match
    )
    items = [
        ItemMatch(
            index=index, product_name=f"item {index}", status=status,
            requirements_met=0, requirements_total=0, chosen_by="auto",
            candidates=[], checks=[],
        )
        for index, status in enumerate(statuses)
    ]
    return MatchingReport(
        summary=CoverageSummary(
            total=len(items), compliant=compliant, to_verify=to_verify,
            not_compliant=not_compliant, no_match=no_match,
            confirmed_percent=0, to_verify_percent=0, potential_percent=0,
        ),
        items=items,
    )


def verdict(**counts):
    return build_decision(matching(**counts)).verdict


def test_lines_outside_catalog_do_not_count():
    # Ben Guerdane shape: few lines in catalog, hundreds outside.
    report = build_decision(matching(compliant=27, not_compliant=3, no_match=243))
    assert report.figures.in_catalog == 30
    assert report.figures.confirmed_percent == 90
    assert report.verdict == "recommended"


def test_recommended_needs_eighty_percent_confirmed():
    assert verdict(compliant=8, not_compliant=2) == "recommended"
    assert verdict(compliant=7, not_compliant=3) == "bid_after_checks"


def test_threshold_is_not_reached_by_rounding():
    # 79.6% must not pass an 80% threshold.
    report = build_decision(matching(compliant=199, not_compliant=51))
    assert report.figures.confirmed_percent == 79
    assert report.verdict == "bid_after_checks"


def test_any_line_to_verify_blocks_recommended():
    assert verdict(compliant=9, to_verify=1) == "bid_after_checks"


def test_bid_after_checks_needs_half_possible():
    assert verdict(compliant=2, to_verify=3, not_compliant=5) == "bid_after_checks"
    assert verdict(compliant=2, to_verify=2, not_compliant=6) == "not_recommended"


def test_no_product_in_catalog_is_not_recommended():
    report = build_decision(matching(no_match=12))
    assert report.verdict == "not_recommended"
    assert "None of the 12" in report.summary


def test_owner_override_is_reported_next_to_rule_verdict():
    owner = OwnerDecision(verdict="bid_after_checks", rule_verdict_at_override="recommended", note="Stock short")
    report = build_decision(matching(compliant=10), owner)
    assert report.rule_verdict == "recommended"
    assert report.verdict == "bid_after_checks"
    assert report.overridden
    assert not report.rules_changed_since_override


def test_flags_override_when_rules_changed_since():
    owner = OwnerDecision(verdict="recommended", rule_verdict_at_override="bid_after_checks")
    report = build_decision(matching(compliant=2, not_compliant=8), owner)
    assert report.rule_verdict == "not_recommended"
    assert report.verdict == "recommended"
    assert report.rules_changed_since_override
