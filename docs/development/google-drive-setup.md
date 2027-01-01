# Google Drive setup

[Sync](../specs/syncing-data/behaviour.md) needs a Google OAuth client. Only the [sync test build](#build-the-test-app) uses one. The ordinary app contains no sync code. Use a disposable Google account and synthetic data until every check below passes.

## Create the project

Use a new Google Cloud project, separate from the prototype's. Drive keeps one hidden app folder per project and person, so a shared project would mix the prototype's samples with learning data.

1. Enable the **Google Drive API**.
2. In [Google Auth Platform](https://console.cloud.google.com/auth/overview), set the app name and contact addresses under **Branding**.
3. Under **Audience** choose **External**, keep **Testing** and add each participating account as a test user. Keep addresses out of Git.
4. Under **Data Access** add only `https://www.googleapis.com/auth/drive.appdata`.
5. Under **Clients** create a **Web application** with these JavaScript origins. Omit paths and trailing slashes. Leave redirect URIs empty.

| Environment | Origin |
| --- | --- |
| GitHub Pages | `https://gravitas-tauri.github.io` |
| `npm run dev` | `http://localhost:5173` |
| `npm run preview` or `npm run preview:sync-test` | `http://localhost:4173` |

Every Pages site on that hostname shares the origin.

## Build the test app

The test app is installed separately as **Eidetic Pedantry Sync Test**. It has its own path, local database and marker for Drive copies, so it never reads or changes the ordinary app's data. See the [test configuration](../specs/syncing-data/implementation.md#test-configuration).

1. Put the client ID in `.env.sync-test.local` in the repository root. Git ignores this file.

   ```
   VITE_GOOGLE_CLIENT_ID=<client ID>
   ```

   The ID is public and ends up in the build. Never commit or publish a client secret, which this flow does not use, or an access token.
2. Run `npm run build:sync-test`. The result is in `dist-sync-test`. The build stops if the client ID is missing.
3. Run `npm run preview:sync-test` and open `http://localhost:4173/eidetic-pedantry-sync-test/`. Use `localhost`, because the client does not accept `127.0.0.1`.

`npm run test:browser` makes its own build and simulates Google and Drive. It needs no client ID or account.

The app has no sync controls yet. Use `eideticSyncTest` in the browser console:

| Call | Effect |
| --- | --- |
| `await eideticSyncTest.prepare()` | Loads Google's script. Run it first after each launch |
| `await eideticSyncTest.connect()` | Opens Google, then connects or renews access and starts an exchange |
| `await eideticSyncTest.confirmJoin()` | Adds the account's existing history after the outcome `joinUnconfirmed` |
| `await eideticSyncTest.declineJoin()` | Disconnects instead |
| `await eideticSyncTest.exchangeNow()` | Exchanges now and returns the outcome |
| `eideticSyncTest.state` | Shows the connection and latest outcome. It includes the account ID, so leave it out of records |

The browser can block Google's window when `connect()` runs from the console. Allow pop-ups for the site on a computer.

## Check account identity

The app identifies an account by `user.permissionId` from Drive's [about.get](https://developers.google.com/workspace/drive/api/reference/rest/v3/about/get). Google documents that request as available with `drive.appdata` alone. Tests use simulated responses, so confirm it with real accounts before transferring learning data.

1. Connect a disposable account from the registered HTTPS origin and note whether an ID is returned.
2. Repeat after relaunch and on a second device. The ID must be the same.
3. Connect a second disposable account. The ID must differ.

Record only whether each check passed. Keep IDs, addresses and tokens out of the record. If any check fails, keep transfers disabled. A broader permission needs separate agreement.

## Check reads

Tests simulate Drive's [file listing](https://developers.google.com/workspace/drive/api/reference/rest/v3/files/list) and contents. Confirm these with a disposable account and synthetic data.

1. List the app folder and note whether each copy returns its `appProperties` and `version`.
2. Read an unchanged copy several times. Its `version` should stay the same, or exchanges will repeat reads and can end unconfirmed.
3. Replace its contents from a second device. The next read must return the new contents and a higher `version`.

## Check writes

Tests simulate Drive's [resumable uploads](https://developers.google.com/workspace/drive/api/guides/manage-uploads#resumable). The concurrency experiment used a different upload type, so confirm these in the browser and on an installed iPhone with a disposable account and synthetic data.

1. Publish a first copy. The browser must be able to read the `Location` header of the first response, or every write is reported as unavailable.
2. Note whether the final response returns `id`, `name`, `version` and `appProperties`. If any is missing, every exchange that publishes ends unconfirmed, and the next one has to recover it.
3. Replace the copy, then publish contents larger than 5 MB. Read both back.
4. Go offline during an upload. The next exchange must recover without losing or repeating work.

## Check installed devices

Simulations cannot show how an installed iPhone or iPad handles Google's window or suspends the app. Run these checks before sync is released.

They need two things that are not in place yet:

- **Sync controls in the app.** An installed app only opens Google's window from a tap.
- **An HTTPS address for the test app.** Serve `dist-sync-test` at the path `/eidetic-pedantry-sync-test/` and register its origin with the client. A separate GitHub Pages site named `eidetic-pedantry-sync-test` under the same owner would use the origin already registered. Never copy the test build into the ordinary app's site. Anyone with the address can open the test app, but only test users can connect.

Prepare each device:

1. Open the address in Safari and add the app to the Home Screen. Check that it is named **Sync Test**.
2. Open it from the Home Screen. On the first device only, add a few invented notes and study some of them. Never restore a real backup here.

Do not use the [sample history](../../data/backups/README.md) for these checks. It holds two conflicting edits of one note, “le bateau”, so the first exchange stops with a conflict and publishes nothing.

Then check each row in order on an iPhone and an iPad. The conflict near the end blocks the second device until its local data is removed:

| Check | Expected |
| --- | --- |
| Open and study before connecting, then offline | Everything works and nothing asks for Google |
| Connect the first device, then an empty second one | The second asks before adding the history, then shows the same notes |
| Connect two devices that each have different notes | Both end with all the notes |
| Edit a different note on each device offline, then reconnect | Both changes reach both devices |
| End a session after a few reviews | The reviews reach the other device |
| Leave the app for longer than an hour, then return | Sync pauses without opening a window. Study still works |
| Reconnect, cancel, then reconnect again | Cancelling keeps the changes. Reconnecting sends them |
| Refuse permission, and later remove the app's access in the Google account | Sync stops and local work stays |
| Reconnect with a different account | Nothing is transferred to it |
| Edit the same note differently on each device offline, then reconnect one after the other | The first sends its edit. The second stops with a conflict and writes nothing. Each keeps its own version |
| On that second device, remove local data, then connect again | It asks before adding the history, then shows the first device's version |

Record the date, device, OS version, whether the app was installed or in Safari, and each result. Leave out addresses, account IDs, tokens and console output. Keep these results separate from simulated ones. To finish, purge local data in the test app and remove it. Drive copies stay in the account's hidden app data until you delete them from Drive's **Manage apps** settings.
