# Connect GitHub to Digest

Digest can save a paper or a comparison to the signed-in user's chosen personal repository. A maintainer registers the app once. Readers authorize it in the browser. The library remains local and a save always requires a preview and confirmation.

## One-time setup for a maintainer

1. Open [New GitHub App](https://github.com/settings/apps/new). Choose a unique app name and enter the project's homepage. For a build distributed to other users, allow installation on **Any account**. For a personal test, restrict installation to your account.
2. Enable **Device Flow** and keep expiring user tokens enabled. Disable webhooks. Digest needs no callback server, webhook, GitHub private key or client secret.
3. In repository permissions set **Contents** to **Read and write**. GitHub includes read access to metadata. Leave all other permissions unset, including Administration. Save the registration.
4. Copy the public **Client ID** and the slug from `https://github.com/apps/<slug>`. The numeric App ID is a different value. Put the following in the repository root's `.env.local`, replacing both placeholders.

```dotenv
NEXT_PUBLIC_DIGEST_GITHUB_CLIENT_ID=your-public-client-id
NEXT_PUBLIC_DIGEST_GITHUB_APP_SLUG=your-app-slug
```

5. Run `pnpm install --frozen-lockfile` and `pnpm dev` with Node 22.13 or later. Restart after changing the values. For desktop releases, add both as repository variables under **Settings → Secrets and variables → Actions → Variables** before running the desktop workflow. Local packagers can run `pnpm package:desktop` with these values set. Next.js embeds both public values at build time. Existing installers need a rebuild.

See [registration](https://docs.github.com/en/apps/creating-github-apps/registering-a-github-app/registering-a-github-app), [device authorization](https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/generating-a-user-access-token-for-a-github-app) and [installation access](https://docs.github.com/en/rest/apps/installations).

## First save for a reader

1. Open **Add to GitHub** in the reader. Follow the link to [create digest-papers](https://github.com/new?name=digest-papers) on your own account. Choose **Private** for unpublished notes or copyrighted material and enable **Add a README** to initialize the default branch. You can also use an existing initialized repository with any name.
2. Follow **Install the GitHub App**. Choose your personal account and **Only select repositories**, then select just your chosen archive. GitHub handles creation so Digest needs no repository administration rights.
3. Choose **Connect GitHub**. Enter the displayed code at [github.com/login/device](https://github.com/login/device), verify the app and account, then authorize. Keep the Digest dialog open. Only enter a code you requested yourself.
4. Add an optional takeaway and choose **Preview**. Review the account, visibility, branch, source links and files. **Save snapshot** writes to a private repo. **Publish publicly** makes the files readable by anyone. Confirm that you have permission to share each PDF.
5. To end the local session, open the dialog and click **Disconnect**. To revoke the GitHub grant or remove the installation, use [GitHub Applications](https://github.com/settings/applications).

## Boundaries and troubleshooting

- The app must have one visible installation with only the personal archive selected. Digest checks the installation, repository name, owner and stable repository ID before preview and again before saving. Reconnect after changing permissions. A branch rule that requires pull requests can block direct saves.
- The local process keeps the token in memory for at most eight hours or the token's shorter lifetime. The tab holds a temporary session handle. Treat that handle as sensitive. Restarting Digest or switching tabs can require reconnecting. Disconnect removes local access. It does not revoke the GitHub grant.
- A build without both public values shows the manual token form. Prefer a fine-grained token restricted to the existing archive with Contents read and write. The legacy private creation option requires wider Administration access. Enter the repository name. Digest checks the owner against GitHub’s authenticated account. Closing the dialog clears the form.
- Single papers use `papers/<paper-id>/`. Comparisons use `sessions/<session-id>/session.json` for the conversation, citations, sources and reflection, plus a folder per paper with its index, README, study data and optional originals. The per-paper study data includes saved annotations, drawings, guide, goals, quizzes and reading page. It can include work from earlier visits. Comparison saves exclude separate single-paper chats. Unsaved drafts, the shared canvas, settings and credentials stay out.
- The save is a snapshot. Later saves replace the listed files and retain Git history. Deleting a file from the latest commit leaves earlier versions accessible.

## Restore a paper index

Each paper folder contains `revisions/<hash>/`. Read `guide.md` and `review.md` on GitHub. Download `manifest.json`, `blocks.jsonl` and `claims.json` from one revision and select them together in **Library → Add paper → Restore index**. Digest checks file hashes, block IDs, coverage and quoted evidence, then builds local search in one transaction. Only restore archives you trust. The hashes detect file mix-ups and corruption. They do not authenticate the author.

Restoration covers source text and paper analysis. Original PDFs, drawings, study history and chat stay separate. Reusing a paper ID already in your library is blocked. A snapshot includes the full text even when you leave originals unchecked. Review sharing rights for that text and remove sensitive material before saving. Unchecking originals on a later save leaves previously committed files in the repository.

## Verify a registered build

Use a disposable private archive and a shareable test PDF. Confirm that authorization and preview create no commits. Save once and inspect the default branch and the PDF. Add a second repository to the installation and confirm preview is blocked. Restrict it again, reconnect, try a comparison, then disconnect. Automated tests simulate GitHub responses, so this live check is needed before shipping a newly registered app.
