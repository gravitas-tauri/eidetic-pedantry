# Google Drive setup

[Sync](../specs/syncing-data/behaviour.md) needs a Google OAuth client. Nothing in the app uses one yet. These settings are for connecting the main app once sync is wired in. Use a disposable Google account and synthetic data until the identity check below passes.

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
| `npm run preview` | `http://localhost:4173` |

Every Pages site on that hostname shares the origin.

## Supply the client ID

Pass the client ID to `createGoogleAccess` in [googleAccess.ts](../../src/infra/drive/googleAccess.ts). No build setting supplies it yet. The ID is public. Never commit or publish a client secret, which this flow does not use, or an access token.

## Check account identity

The app identifies an account by `user.permissionId` from Drive's [about.get](https://developers.google.com/workspace/drive/api/reference/rest/v3/about/get). Google documents that request as available with `drive.appdata` alone. Tests use simulated responses, so confirm it with real accounts before transferring learning data.

1. Connect a disposable account from the registered HTTPS origin and note whether an ID is returned.
2. Repeat after relaunch and on a second device. The ID must be the same.
3. Connect a second disposable account. The ID must differ.

Record only whether each check passed. Keep IDs, addresses and tokens out of the record. If any check fails, keep transfers disabled. A broader permission needs separate agreement.

## Check reads

Tests simulate Drive's [file listing](https://developers.google.com/workspace/drive/api/reference/rest/v3/files/list) and contents. Once the app can publish copies, confirm these with a disposable account and synthetic data.

1. List the app folder and note whether each copy returns its `appProperties` and `version`.
2. Read an unchanged copy several times. Its `version` should stay the same, or exchanges will repeat reads and can end unconfirmed.
3. Replace its contents from a second device. The next read must return the new contents and a higher `version`.

## Check writes

Tests simulate Drive's [resumable uploads](https://developers.google.com/workspace/drive/api/guides/manage-uploads#resumable). The concurrency experiment used a different upload type, so confirm these in the browser and on an installed iPhone with a disposable account and synthetic data.

1. Publish a first copy. The browser must be able to read the `Location` header of the first response, or every write is reported as unavailable.
2. Note whether the final response returns `id`, `name`, `version` and `appProperties`. If any is missing, every exchange that publishes ends unconfirmed, and the next one has to recover it.
3. Replace the copy, then publish contents larger than 5 MB. Read both back.
4. Go offline during an upload. The next exchange must recover without losing or repeating work.
