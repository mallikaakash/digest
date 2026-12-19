# Installer trust and release checks

Digest 0.3.0 ships preview installers. The release workflow checks artifact provenance and SHA-256. The native jobs exercise startup, SQLite, PDF indexing, study guides, offline search and restart. On macOS the smoke test expands the PKG and checks the app signature. On Linux it extracts the DEB. On Windows it runs the silent installer. These checks do not establish publisher trust or exercise a browser download with quarantine.

## Why macOS blocks the PKG

In `scripts/package-desktop.mjs`, `codesign --force --sign -` applies an ad hoc signature to the app. The subsequent `pkgbuild` invocation omits an installer identity. No Apple notarization ticket is requested. Gatekeeper evaluates the downloaded PKG before the launcher or PDF reader runs.

Check a downloaded package with the following commands, substituting the correct filename.

```sh
pkgutil --check-signature Digest-0.3.0-darwin-arm64.pkg
spctl --assess --type install --verbose=4 Digest-0.3.0-darwin-arm64.pkg
```

If the origin or integrity is uncertain, stop. Keep Gatekeeper enabled. See [Apple’s guidance for downloaded apps](https://support.apple.com/en-us/102445).

## Release changes for a trusted Mac build

1. The Apple Developer Program account holder creates **Developer ID Application** and **Developer ID Installer** identities with their private keys. Arrange access to the notary service using an App Store Connect API key or a stored notary profile. Keep credentials out of source, artifacts and logs.
2. Run signing in a protected release environment. Import the identities into a temporary keychain and remove it after the job. Restrict credentials to reviewed release commits.
3. Before packaging each architecture, inventory all Mach-O files inside the app. Sign native modules, dylibs, the embedded Node executable and the Swift launcher from the inside out with Developer ID Application, a secure timestamp and hardened runtime. Test Node JIT and SQLite extension loading under hardened runtime. Apply only necessary entitlements to the relevant executable. Sign the outer app last, replacing the ad hoc step. Check with `codesign --verify --deep --strict --verbose=4 Digest.app`.
4. Add `--sign "$INSTALLER_IDENTITY" --timestamp` to the existing pkgbuild arguments. Submit the final PKG, wait for **Accepted**, then staple and assess it. Reject the release on any failure.

```sh
xcrun notarytool submit "$PKG" --keychain-profile "$NOTARY_PROFILE" --wait
xcrun stapler staple "$PKG"
xcrun stapler validate "$PKG"
pkgutil --check-signature "$PKG"
spctl --assess --type install --verbose=4 "$PKG"
```

5. Compute checksums **after** stapling. Repeat smoke tests and check a fresh browser download on clean Intel and Apple silicon Macs. Publish under a new version, keeping prior checksums intact.

[Apple Developer ID certificates](https://developer.apple.com/help/account/certificates/create-developer-id-certificates/) · [Apple notarization guide](https://developer.apple.com/documentation/security/notarizing-macos-software-before-distribution)

## Windows and Linux

For Windows, configure a trusted Authenticode signing service or certificate. Configure Inno Setup to sign the uninstaller and final EXE with SHA-256 and a trusted timestamp before hashing. Verify with `signtool verify /pa /v` and test a browser download on a clean Windows machine. [SmartScreen reputation](https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/smartscreen-reputation) can still cause warnings for new releases.

For Linux, distribute the DEB through a signed APT repository for package-manager trust. The standalone download has a SHA-256 file for integrity checks.
