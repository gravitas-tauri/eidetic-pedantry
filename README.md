# eidetic-pedantry
Remember stuff.  With exacting detail.

## Development

Use Node.js 22.12+, 24 or 26+ and npm.

```sh
npm install
npm run dev
```

Run `npm run build`, `npm run lint`, and `npm test` for the production build, lint checks, and tests. Use `npm run preview` to test the built PWA at `/eidetic-pedantry/`; service worker support requires localhost or HTTPS. After the first successful load, the app shell is available offline. Updates are installed when the user chooses to reload.
