# Phone screen overview: implementation

Status: current. [Behaviour](behaviour.md).

## Boundaries

The overview is development tooling, separate from the installed application. It runs the existing application and its development demo data in a temporary Playwright browser context. It does not add a route or dependency to the application.

## Design

`scripts/screen-overview.mjs` starts a local Vite server, opens the routes at 390 × 844, captures full-page screenshots and embeds them in a single HTML file under `test-results/`. Stable identifiers in the script identify routes independently of their order in the router; the script checks the inventory against the router. It also captures the study prompt and revealed answer. A marker on each image indicates the first viewport's lower edge. The browser context and server are closed after generation.

The [review log](../../design/screen-review-log.md) keeps concerns, suggestions and outcomes separate from generated output. Regenerate after interface changes; the page is not a live rendering and does not claim to represent every transient state.

## Cost and limits

The command requires the installed Playwright Chromium browser. Screenshots reflect Chromium's phone-sized viewport, not iPhone Safari or device safe-area insets. Only synthetic content and the states selected by the generator are represented.

## Documents to update

Keep the screen inventory and review log in step with routes and review decisions. Document the command in the development README.

## Verification

Run the overview command and inspect its output: every routed screen has the expected heading, unique reference and image; long images show the viewport boundary. Check that the generated page opens independently and the process cleans up its server. Run lint and build for changed tooling and application configuration.