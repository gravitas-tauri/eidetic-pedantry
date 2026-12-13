Checklist for step 2 of the suggested build order in [PROJECT_STRUCTURE.md](../../PROJECT_STRUCTURE.md). App and deployment changes were combined in PR #1.

**A. Decide first**

- [x] Choose the final URL form: GitHub Pages project site at the `/eidetic-pedantry/` subpath. Configure the base path consistently.
- [x] Decide the app's display name and short name: `Eidetic Pedantry` and `Eidetic`.
- [x] Choose colours: warm off-white background `#FAF8F3`, dark teal theme and primary actions `#006B63`, main text `#243330`, and white surfaces `#FFFFFF`. Use teal for the manifest `theme_color` and off-white for `background_color`.
- [x] Confirm router mode is hash-based when routing is implemented.

**B. Prepare the app (branch 1)**

- [x] Add the PWA plugin as a dev dependency.
- [x] Configure the manifest: name, short name, `start_url`, `scope`, `display: standalone`, colours, icon entries.
- [x] Set the Vite `base` path to match your URL decision, and make sure `start_url` and `scope` agree with it.
- [x] Set the service worker to prompt-on-update rather than update silently.
- [x] Add the service worker registration and a "new version available, reload" toast in `app/pwa.ts`.
- [x] Make the placeholder page display something visible plus a build timestamp, so you can tell which version your phone is running.
- [x] Create placeholder icons: 192px, 512px, a maskable version, and a 180px Apple touch icon.
- [x] Add the iOS-specific tags to `index.html` (Apple touch icon, mobile web app capable, status bar style, viewport).
- [x] Check the manifest and service worker in browser dev tools. Lint, tests, production build and HTTP preview checks pass locally.

**C. Deployment workflow (branch 2)**

- [x] Add the GitHub Actions workflow that builds the app and deploys to Pages on pushes to `main` (plus a manual trigger).
- [x] Check the current major versions of the actions against GitHub's Pages documentation before committing.
- [x] Make sure the workflow's permissions are the minimum needed.
- [x] Optionally run lint and tests in CI before the build.

**D. Repo settings (browser, one-off)**

- [x] Settings → Pages → Source: **GitHub Actions**.
- [x] Restrict the `github-pages` environment to deploy from `main` only.
- [x] If you made CI checks required in your ruleset, confirm the check names match the workflow's job names so merges aren't blocked. No checks are currently required.

**E. Ship it**

- [x] Merge the app and deployment changes. Both were combined in PR #1.
- [x] Watch the Actions tab for the deploy and fix any failure (base path and Pages source are the usual causes). The build and deploy jobs succeeded.
- [x] Open the live URL on your computer and confirm the page loads, the manifest is found and the service worker registers.

**F. Verify on the iPhone**

- [x] Open the URL in Safari and Add to Home Screen. Check the icon and name look right.
- [x] Launch from the Home Screen: it should open full-screen without the Safari address bar.
- [x] Turn on airplane mode, fully close the app, reopen it: it should still load.
- [x] Back online, merge a trivial change (e.g. new build text), reopen the app: the update prompt should appear and the new version should load after reload.
- [x] Note anything odd (layout under the notch or home bar, status bar colour, blank screen on cold start).

**G. Wrap up**

- [x] Record the configured URL and deployment considerations in the README.
- [x] Use the GitHub Pages project subpath rather than a custom domain, as decided in section A.
- [x] Mark step 2 done in [PROJECT_STRUCTURE.md](../../PROJECT_STRUCTURE.md); step 3 (core model and events) is next.

