# Motion

Keep the 21-joint motion data compatible between Rust, JavaScript and Studio.
Run npm ci, npm run build, npm test, npm run test:parity, cargo test --locked
and cargo test --locked --features raylib after changing the SDKs. The default
Rust dependency must build without raylib. Commit generated public files in
docs/ along with source changes. Keep personal artwork, offline reference packs
and local filesystem paths out of public files.

Use scripts/dev.sh for the Gizlet builds and package tests. Check handheld
layouts at 640×480 and 1024×768, and test the browser target both standalone
and inside the sandboxed player. Use gizlet/device-input for native and hosted
controls. Store per-profile state under GIZLET_SAVE_DIR or the guest storage
adapter. Keep package metadata and README in sync with the controls.

Pages serves docs/ from main. The GitHub Store workflow builds the five
targets in gizlet.toml. A push to main publishes a development release. Tag
v<version> on the tested main commit to publish a stable release. Raise the
plain version in gizlet.toml after each stable release. Pull requests only
test and package. npm and crates.io publication remain separate operations.
