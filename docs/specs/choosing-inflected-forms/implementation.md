# Practising inflected forms — implementation

Status: current. [Behaviour](behaviour.md).

## Boundaries and design

For R1 the [viewer](../viewing-inflected-forms/implementation.md) renders the generator results. [Study](../study-session/implementation.md#start-session) owns selection and creation.

For R2–R4 compute applicable forms under the storage lock at start. Index stored [**cards**](../../glossary.md#card) by [**note**](../../glossary.md#note), [**lexeme**](../../glossary.md#lexeme), [**card type**](../../glossary.md#card-type) and [**feature key**](../../glossary.md#feature-key). Check spelling evidence for creation separately from reuse. If a refresh drops a plural spelling, retain supported stored cards for the active link in Preview and Study. Commit only missing entries as `cardAdded`. Accept historical `formChoiceChanged` records during replay. They have no effect on selection or scheduling.

For R5, `planForms` overlays available wording on matching **cards** in each selection snapshot. Keep the original payload for fallback and replay. Test refreshed alternatives on a reviewed **card**, unchanged history and an earlier snapshot.

## Cost and limits

After replay, planning scales with **cards** and candidate forms. A [**backup**](../../glossary.md#backup) merge cannot combine independent histories for the same logical **card**.

## Documentation and verification

Keep [event formats](../event-log/implementation.md) and [Study](../study-session/behaviour.md) aligned. Test read-only viewing, both directions of deck review, overlapping starts, rollback, conflicting grammar, relinking, alternatives, suspension and **backup** round trips.
