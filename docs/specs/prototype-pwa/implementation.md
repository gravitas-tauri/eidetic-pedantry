# Installing and updating the PWA

Status: current. [Behaviour](behaviour.md) · [Layer boundaries](../../development/layer-boundaries.md)

## Hosting and build

GitHub Actions deploys the static production build from main to GitHub Pages. Keep Vite base, manifest scope and start URL at /eidetic-pedantry/ with hash routing. The [sync test configuration](../syncing-data/implementation.md#test-configuration) is a separate app at /eidetic-pedantry-sync-test/ and is never deployed with this one. HTTPS or localhost is required. The standalone manifest uses Eidetic Pedantry (Eidetic), teal #006B63 and off-white #FAF8F3. Serve 192 and 512 px PNGs, a maskable 512 px PNG and the 180 px Apple touch icon linked in index.html. Keep the Bootstrap Icons licence with the artwork.

vite-plugin-pwa generates a precache of the shell, route chunks, styles, manifest and icons. Cache cost scales with build size. Keep deployment instructions in the [README](../../../README.md).

## App shell

main.ts registers once for the page lifetime. app/pwa.ts owns prompt mode, visibility checks and activation. Skip overlapping checks and checks while an update is offered. A successful activation request alone cannot confirm takeover. Wait for a controller change and bound the wait to 15 seconds. App.vue renders the status and retry action. No domain, storage or schema changes.

## Verification

- **Offline launch and registration failure:** inspect the production manifest and precache, install in Safari on iPhone, close and reopen in airplane mode. Simulate registration failure in `tests/pwa.test.ts`.
- **Update notice and independent windows:** serve two successive builds on the same origin. Return to the first, check keyboard focus and the notice at mobile and desktop widths, accept in one window and compare build timestamps. Verify another window retains its draft.
- **Failed checks and activation:** simulate failed checks, rejected updates and activation timeout with deterministic tests.
