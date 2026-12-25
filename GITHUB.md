# Publishing the Menton card

The intended target is [Mezcup-tech/Test](https://github.com/Mezcup-tech/Test). The website and its assets will be visible to anyone who can open your Pages URL. Keep private files out of `dist/`.

1. In the repository, open **Settings → Pages** and choose **GitHub Actions** as the source.
2. Commit `dist/`, `.github/workflows/pages.yml`, `tools/publish.mjs` and this guide at the repository root. Push to `main`. If Pages was enabled afterward, run **Actions → Publish Menton → Run workflow** on `main`.
3. Open the HTTPS address in the successful deployment. Create personal links from this address so they point to the published card.

Every push to `main` publishes `dist/` directly. GitHub Actions replaces `local-menton-01` in the deployed HTML with the commit ID. Keep the marker in the source so open cards can detect updates.

## Optional automatic pushes from your computer

Use Git with permission to push to `main` and Node.js 20 or newer. From a clean checkout after the first push, run the following command.

```sh
node tools/publish.mjs Mezcup-tech/Test
```

Leave it running while editing. After roughly three seconds without changes it commits and pushes edits, additions and deletions under `dist/`. Use **Ctrl+C** to stop. Changes outside that directory stay local. The watcher requires a matching GitHub `origin` and stops on a conflict or failed push. Inspect `git status` and reconcile any unpushed commit before restarting. No force pushes are used.
Each open page checks for updates once a minute and when it returns to the foreground. An update preserves the recipient fragment and waits for active text entry or dragging to end.
