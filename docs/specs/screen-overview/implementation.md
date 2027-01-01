# iPhone and iPad screen overviews: implementation

Status: current. [Behaviour](behaviour.md).

## Boundaries

The overview is development tooling, separate from the installed application. It runs the existing application and its development demo data in separate temporary Playwright browser contexts. It does not add a route or dependency to the application.

## Design

`scripts/screen-overview.mjs` starts a local Vite server, captures full-page screenshots concurrently for iPhone (390 × 844) and iPad (820 × 1180) and embeds them in `test-results/screen-overview-iphone.html` and `test-results/screen-overview-ipad.html` respectively. Relative links use matching screen IDs (R1). Separate contexts isolate sample data (R2). Stable identifiers in the script identify routes independently of their order in the router; the script checks the inventory against the router, except for the Sync dialog, which the demo configuration does not include. It also captures the study prompt, revealed answer and inline grammar choices. Settings dialogs share the Settings heading and have distinct accessible names. Wait for the Add form and the saved link on Edit before capture. A marker on each image indicates the first viewport's lower edge. The browser contexts and server are closed after generation.

The [review log](../../design/screen-review-log.md) keeps concerns, suggestions and outcomes separate from generated output. Regenerate after interface changes; the page is not a live rendering and does not claim to represent every transient state.

## Cost and limits

The command requires the installed Playwright Chromium browser. Screenshots reflect Chromium's portrait viewports and cannot reproduce Safari or device safe-area insets. Only synthetic content and the states selected by the generator are represented.

## Documents to update

Keep the screen inventory and review log in step with routes and review decisions. Document the command in the development README.

## Verification

Run the overview command and inspect its output: every routed screen has the expected heading, unique reference and image; long images show the viewport boundary. Check that both pages open independently and links match across devices and the process cleans up its server. Run lint and build for changed tooling and application configuration.