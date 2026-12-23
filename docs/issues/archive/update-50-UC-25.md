---
update: #50
base: a3218eb1f52c98fb83c4bca54beac7885ae31bdc244aa81f25ffd2fe569a30be
title: Undo the last grade
labels: study, usecase
phase: 2
depends-on: #47, #12
---

Reverse the most recent grade during a session. Recorded as a `ReviewUndone` event that points at the review it cancels, never by deleting the original event. Applies to the latest grade only.

