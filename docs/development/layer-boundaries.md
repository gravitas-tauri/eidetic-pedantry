# Layer boundaries

[ESLint](../../eslint.config.js) checks these imports within [src](../../src). Dependencies enter features through interfaces wired in [providers](../../src/app/providers.ts).

| Layer | Responsibility | Allowed project imports |
| --- | --- | --- |
| core | Pure TypeScript models, event replay, selection, grammar and interfaces | core |
| infra | Browser APIs, storage, file formats and FSRS adapters | core, infra |
| shared | Reusable UI and error reporting | shared, core types |
| modules | Feature actions and components | core, shared, other modules through public index.ts files |
| app and entry points | Vue pages, routing, service wiring and PWA lifecycle | All layers |

Keep business rules in core and pass services into feature modules through interfaces. Keep storage and [scheduling](../specs/scheduling/implementation.md#scheduler-contract) behind core interfaces with adapters in `infra`. Inject clocks and ID generators so tests can reproduce event sequences. Test core rules independently before connecting the UI.

See the [spec index](../specs/README.md) for the modules and functions involved in each journey.
