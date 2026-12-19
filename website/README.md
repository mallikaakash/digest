# Digest downloads

For a public release run `node scripts/build-website.mjs --github`. This validates the four installers and source ZIP against GitHub release metadata and points downloads directly to the published assets. For locally hosted downloads run `node scripts/build-website.mjs` from the repository root. The build reads the current version from package.json and stages matching archives and SHA-256 files from the repository's dist folder. It checks each checksum before copying. Ship the contents of website/dist to a static host. Use `--split` for hosts with a per-file limit under 65 MB. Split downloads require HTTPS or localhost and are verified in the browser before saving.

Use Digest-VERSION-TARGET with the extension in scripts/desktop-target.mjs. Mac builds use .pkg, Windows uses .exe, Linux uses .deb and source uses .zip. Only add packages that are ready for visitors. If a desktop package is missing the selector offers the source archive. Keep a source download available alongside every release. Update the version badge in index.html for the new release.

Preview with `python3 -m http.server 4328 --bind 127.0.0.1 --directory website/dist`. The walkthrough screenshots in assets come from an isolated Digest profile using an illustrated reading note and sample chat and quiz responses.

## Update Vercel

The production project is `digest-paper-reader` in `mallikaakashs-projects`. This is a manual static deployment. With the Vercel CLI signed in and the current release archives in dist, run these commands from the repository root.

```sh
node scripts/build-website.mjs --github
cd website/dist
vercel link --yes --project digest-paper-reader --scope mallikaakashs-projects
vercel deploy --prod --scope mallikaakashs-projects
```

Deploy only the generated directory. Check the public download links and compare their SHA-256 values to the release files before announcing a release.
