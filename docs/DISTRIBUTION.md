# Desktop releases

Digest runs locally and uses the default browser for its interface. The static website only serves downloads. Never upload a data folder, secrets file, environment file or raw Next.js build directory.

## Build and check

Use a clean checkout on the target operating system with Node 22.13+ and pnpm 9.15.4. The macOS builds need Xcode Command Line Tools. Windows needs Inno Setup 6 in Program Files (x86). Linux needs dpkg-deb. The Node distribution must include its license or the build must be able to fetch the matching license.

```sh
pnpm install --frozen-lockfile --config.node-linker=hoisted
pnpm lint
./scripts/verify.sh
pnpm package:desktop
node scripts/smoke-desktop.mjs
```

The smoke check installs the Windows EXE silently or extracts the PKG or DEB and launches its bundled runtime with a disposable profile. It checks the bundled drawing fonts, canvas storage, offline PDF indexing, search and a second start. Use the hoisted dependency layout above for packaging so Next.js standalone output contains no dangling pnpm links. Also check the graphical launcher on a clean machine. Build and test each target on its own OS. The desktop workflow creates candidate artifacts on manual runs and version tags. Publication is a separate manual workflow.

| Target | Launcher | User data |
| --- | --- | --- |
| macOS Apple silicon or Intel | Install the matching PKG and open Digest.app | `~/Library/Application Support/Digest` |
| Windows x64 | Run the EXE and choose Digest from Start | `%LOCALAPPDATA%\Digest` |
| Linux x64 | Install the DEB on Ubuntu 22.04+ or Debian 12+ and open Digest from Applications | `$XDG_DATA_HOME/Digest` or `~/.local/share/Digest` |

Quit the Mac app or stop the launcher terminal to shut down the server. The browser tab alone does not stop the process. To upgrade, quit Digest, back up the data folder and replace the application. The library is separate from the installation. Credentials in secrets.json are plaintext, with owner-only file permissions requested on Unix. Protect the user profile and backups.

## Before public distribution

The Mac apps have ad hoc signatures and the installer packages are unsigned. macOS can block downloaded builds. For public release, sign nested executables and libraries and the app with Developer ID, enable the hardened runtime with the entitlements required by the bundled runtime, notarize, staple, then rearchive and test on a different Mac. Use Authenticode for the Windows distribution. Validate licenses and notices for the exact shipped dependencies. Confirm CI and manual launch on each advertised platform.

After signing and testing, regenerate checksums and the JSON metadata for the final bytes. Upload only the versioned archive, its .sha256 file and its .json metadata from dist. Link the archive from the static site using a relative download URL, for example:

```html
<a href="./downloads/Digest-0.1.0-darwin-arm64.pkg" download>Download for Mac with Apple silicon</a>
```

The JSON includes version, target, filename, bytes and sha256. Keep prior releases available for rollback. Publish source for each corresponding version under Apache 2.0.

## Publish a verified tag

Push the version tag with the same version as package.json. Wait for all four jobs in the desktop workflow to pass. Add the release notes to `docs/releases/v<version>.md` on main. Run **Publish verified desktop release** on main with the numeric ID of that successful tag run. It checks the tag, native smoke tests, installer metadata and SHA-256 files, then assembles a GitHub release including the tagged source ZIP. Select **Keep verified files in a draft for testing** to leave the current public downloads unchanged. After testing, publish that existing draft from GitHub Releases. Running the assembly workflow again for the same draft will fail because the tag already has a release.

Run `node scripts/build-website.mjs --github` to build the public site with direct release links. This checks GitHub’s asset digests against the matching checksum files and requires all five downloads. Deploy only `website/dist`. Omit the flag for self-contained hosting with local installer files.
