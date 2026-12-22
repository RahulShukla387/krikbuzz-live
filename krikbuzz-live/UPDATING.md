# Update with Windows File Explorer

## V1 to V2

Stop every V1 worker first. Take a complete copy and database backup. Preserve the outer Git directory if your checkout contains an extra directory level. Merge the contents of the ZIP's krikbuzz-live directory into the directory containing package.json. V2 has no required source deletions. An unrelated empty package-lock.json outside the app root is unnecessary. Never remove it if another project uses it.

Review admin settings before boot. Each worker must specify the same admin or no admin. Other V1 admins are demoted to fans and sessions revoked. Existing passwords still work. The database creates indexes and executes migration 2.0.0-void-unplayed once. It marks pending picks from closed innings void without deleting them. Back up and restore code and database together for rollback. Do not mix V1 writers with V2. Install Playwright Chromium once for UI tests. The V2 service worker replaces the previous shell.


Keep **one working folder** named `krikbuzz-live` and one fresh competition repository. The ZIP file carries the version number. The folder inside stays the same across releases.

## First installation

1. Extract the ZIP to a temporary location and open `krikbuzz-live`.
2. If a fresh Round 2 repository is already cloned, copy the **contents** of the extracted folder into its root. You should see `package.json` directly beside `README.md`. Avoid a nested `krikbuzz-live\krikbuzz-live`.
3. If there is no repository yet, the extracted folder can become your fresh repository when you have reviewed the work. Keep the project in the build window. A pre-competition repository or old project history does not satisfy the fresh-repository rule.
4. Run `Configure-AI.cmd` once to edit your private settings. Start the app with `Start.cmd`.

## Every later version

1. Stop the running app with Ctrl+C. Commit your own reviewed changes. Back up the whole stopped project, including hidden files, outside the repository. A private backup is important because replacement can overwrite local edits to source files.
2. Extract the new ZIP somewhere separate. Read the new release notes for any migration or obsolete file instructions. This V1 release has no earlier schema to migrate.
3. In File Explorer, select the **contents inside** the new `krikbuzz-live` folder. Copy them into your existing working repository. Choose **Replace the files in the destination** for release files. Keep the destination folder.
4. Check the protected items below. Do not paste the old source over the new version. Do not delete or replace the entire destination folder. File Explorer merges do not remove files that were retired, so follow any future removal list explicitly.
5. Double-click `Test.cmd` and then `Start.cmd`. They compare the package lock to the installed copy and refresh dependencies when required. Leave the console running while using the site.
6. Review the changed files in your Git client and commit only your reviewed project changes. A local copy does not push or deploy anything. Keep the original GitHub repository and live URL.

| Keep in the destination | Reason |
| --- | --- |
| `.git/` | Genuine commit history and remote |
| `.env` | Your local provider key and environment settings |
| `.local/` | Local MongoDB data, binaries, admin password and signing keys |
| Private notes and any work you changed | Use a separate backup or Git to resolve code conflicts |

Release ZIPs exclude those first three items and `node_modules/`. They include `.gitignore` and `.env.example`. If you maintain extra ignore rules, merge them after copying. Confirm that `git check-ignore .env .local/keys.json` lists both generated files before the first push. Never upload the whole working folder through a browser that may include ignored files.

## Recovery

If a release fails, stop the app, keep a copy of the failing folder and restore the earlier backup to a separate folder. Use the prior data with its matching code. Never run two processes against the same local MongoDB files. If using Atlas, take a database backup before any future schema migration. Copying source files cannot roll back a remote database.

