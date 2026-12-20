# eidetic-pedantry
Remember stuff.  With exacting detail.

## Documentation

- [Rough product spec](docs/Language%20Flashcard%20App%20Rough%20Spec.md) (draft)
- [Project structure](docs/PROJECT_STRUCTURE.md) (draft)
- [Glossary](docs/glossary.md)
- [GitHub branching guide](docs/branching.md)

## Deployment

The configured GitHub Pages URL is https://gravitas-tauri.github.io/eidetic-pedantry/. Vite's base path and the PWA manifest's start URL and scope must all remain `/eidetic-pedantry/`. Pages uses the GitHub Actions source and deploys from `main`.

The app shell is available offline after an initial successful load. PWA updates require the user to reload; the update flow has been verified on iPhone. A future domain change may require reinstalling the app and updating any configured OAuth origins.

## Development

Use Node.js 22.12+, 24 or 26+ and npm.

```sh
npm install
npm run dev
```

Run `npm run build`, `npm run lint`, and `npm test` for the production build, lint checks, and tests. Use `npm run preview` to test the built PWA at `/eidetic-pedantry/`; service worker support requires localhost or HTTPS. After the first successful load, the app shell is available offline. Returning to an open app checks for updates. Save your work before choosing “Reload to update”. Other windows stay open. See the [PWA spec](docs/specs/prototype-pwa/behaviour.md).
