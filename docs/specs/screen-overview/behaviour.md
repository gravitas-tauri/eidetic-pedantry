# Phone screen overview

Status: current. [Implementation](implementation.md).

## Purpose

People reviewing the interface need a common, reproducible reference for discussing phone layouts and navigation without using real learner data.

## R1 — Generate an overview

The reviewer runs the overview command against the current source and opens the generated single HTML page. It shows the app's routed screens at a 390 × 844 phone viewport, each with a stable reference and descriptive name. The reference identifies the same screen across regenerations.

Screenshots extend to include content below the first viewport. A marker indicates the bottom of the initial phone viewport. The overview identifies the viewport size and explains that images must be regenerated to reflect code changes.

## R2 — Use isolated sample data

The overview uses synthetic data in a temporary browser session, not a learner's existing browser profile or data. It does not change application data. A screen that needs a specific item uses a sample item.

## R3 — Record review discussion

A separate review log records reported concerns, suggestions and agreed improvements using screen references where known. Unconfirmed suggestions remain distinct from implemented improvements.

## Decisions

Screenshots rather than interactive application frames avoid exposing a real library to destructive actions. Regeneration is explicit; the overview is not a live preview. Routed screens do not cover every interaction, empty, error or confirmation state.

## Acceptance examples

| Rules | Given | Expected |
| --- | --- | --- |
| R1 | A reviewer generates the overview | One page shows each of the 13 routed screens with stable references, phone-width screenshots and initial viewport markers. |
| R1 | A screen extends beyond 844 pixels | Its screenshot includes the lower content and marks the initial viewport boundary. |
| R2 | A learner has existing browser data | Generation uses synthetic data in a separate temporary session and leaves that data untouched. |
| R3 | A concern is reported before its screen is identified | The log records it as unconfirmed and leaves its screen reference open. |