# eidetic-pedantry
Remember stuff.  With exacting detail.

## Documentation

- [Specifications and code map](docs/specs/README.md)
- [Development guides](docs/development/README.md)
- [Glossary](docs/glossary.md)

## Deployment

The configured GitHub Pages URL is https://gravitas-tauri.github.io/eidetic-pedantry/. Vite's base path and the PWA manifest's start URL and scope must all remain `/eidetic-pedantry/`. Pages uses the GitHub Actions source and deploys from `main`.

The app shell is available offline after an initial successful load. PWA updates require the user to reload; the update flow has been verified on iPhone. A future domain change may require reinstalling the app and updating any configured OAuth origins.

## Development

Use Node.js 22.12+, 24 or 26+ and npm.

```sh
npm install
npm run dev
```

Development launches load a synthetic demo library into a separate browser database. Reloading resets it, discarding demo edits and reviews; opening another development window also resets the shared demo database and invalidates the first window. Ordinary app data is not changed. Set `VITE_DEMO_DATA=0` when a development or browser-test session needs the ordinary storage behaviour instead.

Run `npm run build`, `npm run lint`, and `npm test` for the production build, lint checks, and tests. Use `npm run preview` to test the built PWA at `/eidetic-pedantry/`; service worker support requires localhost or HTTPS. After the first successful load, the app shell is available offline. Returning to an open app checks for updates. Save your work before choosing “Reload to update”. Other windows stay open. See the [PWA spec](docs/specs/prototype-pwa/behaviour.md).

To try sync with synthetic data, build the separate test app as described in [Google Drive setup](docs/development/google-drive-setup.md#build-the-test-app).

For portrait layout review, install Playwright Chromium (`npx playwright install chromium`), then run `npm run screen:overview` and open `test-results/screen-overview-iphone.html` (iPhone, 390 × 844) or `test-results/screen-overview-ipad.html` (iPad, 820 × 1180). Each screen links to the matching view in the other file. Regenerate after UI changes. The screenshots use synthetic data in isolated Chromium sessions and approximate viewport sizes only. Check Safari on real devices separately. Record concerns and suggestions in the [screen review log](docs/design/screen-review-log.md).
