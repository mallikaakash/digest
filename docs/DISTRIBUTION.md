# Desktop releases

Digest runs locally and uses the default browser for its interface. The static website only serves downloads. Never upload a data folder, secrets file, environment file or raw Next.js build directory.

## Build and check

Use a clean checkout on the target operating system with Node 22.13+ and pnpm 9.15.4. The macOS build needs Xcode Command Line Tools. The Node distribution must include its license or the build must be able to fetch the matching license.

```sh
pnpm install --frozen-lockfile
pnpm lint
./scripts/verify.sh
pnpm package:desktop
node scripts/smoke-desktop.mjs
```

The smoke check extracts the archive and launches its bundled runtime with a disposable profile. It checks offline PDF indexing, search and a second start. Also check the graphical launcher on a clean machine. Build and test each target on its own OS. The desktop workflow creates candidate artifacts on manual runs and version tags. It does not publish them.

| Target | Launcher | User data |
| --- | --- | --- |
| macOS Apple silicon | Extract the ZIP and open Digest.app | `~/Library/Application Support/Digest` |
| Windows x64 | Extract the ZIP and open Start Digest.cmd | `%LOCALAPPDATA%\Digest` |
| Linux x64 | Extract the tarball and run Start Digest.sh with xdg-open available | `$XDG_DATA_HOME/Digest` or `~/.local/share/Digest` |

Quit the Mac app or stop the launcher terminal to shut down the server. The browser tab alone does not stop the process. Keep the extracted folder intact. To upgrade, quit Digest, back up the data folder and replace the application. The library is separate from the installation. Credentials in secrets.json are plaintext, with owner-only file permissions requested on Unix. Protect the user profile and backups.

## Before public distribution

The Apple silicon archive is a local preview with an ad hoc signature. macOS can block downloaded builds. For public release, sign nested executables and libraries and the app with Developer ID, enable the hardened runtime with the entitlements required by the bundled runtime, notarize, staple, then rearchive and test on a different Mac. Use Authenticode for the Windows distribution. Validate licenses and notices for the exact shipped dependencies. Confirm CI and manual launch on each advertised platform. Windows and Linux are build targets pending platform verification.

After signing and testing, regenerate checksums and the JSON metadata for the final bytes. Upload only the versioned archive, its .sha256 file and its .json metadata from dist. Link the archive from the static site using a relative download URL, for example:

```html
<a href="./downloads/Digest-0.1.0-darwin-arm64.zip" download>Download for Mac with Apple silicon</a>
```

The JSON includes version, target, filename, bytes and sha256. Keep prior releases available for rollback. Publish source for each corresponding version under Apache 2.0.
