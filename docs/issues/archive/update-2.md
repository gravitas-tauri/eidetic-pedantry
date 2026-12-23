---
update: #2
base: b7e2d92d1b6b44bb27ad45aebe77c9165b2b9ea47463fb4dc7aea648d3de662a
title: Offline loading is not tested
labels: 
phase: 
depends-on: 
---

`tests/pwa.test.ts` replaces `virtual:pwa-register` with a mock, so these tests would pass even if the generated worker failed to cache the page or its JavaScript. Add a browser test that serves the production build at `/eidetic-pedantry/`, waits for the worker to finish installing, goes offline, and reloads. This would catch failures that the callback tests cannot.
