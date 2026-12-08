# Install and alpha compatibility with OpenChamber 2.x

Type: research
Status: open
Blocked by: —

## Question

Will the extension install and run on the OpenChamber the user actually has (a
2.x alpha)? Check, from `node_modules/@openchamber/sdk` docs and the installed
OpenChamber, and report facts:

1. Does `engines.openchamber: ">=2.0.0"` accept an alpha/prerelease host version
   (semver prerelease `2.0.0-alpha.N` is *lower* than `2.0.0`)? What does the SDK
   say about the accepted forms, and what is the installed host's version string?
2. Does the host's Node (24.x) expose `node:sqlite` `DatabaseSync` with
   `readOnly`, without a flag, for the service runtime? Is the `ExperimentalWarning`
   harmful?
3. Is `contributes.statusSection` with `height` and `setHeight` supported as used?
   Is `permissions.exec` for a service honoured/displayed as documented?
4. What is the service's environment (PATH, HOME, `XDG_DATA_HOME`)? Does
   `kiro-cli` resolve on that PATH when the user installed it to `~/.local/bin`?

Answer with the facts and a recommendation (e.g. lower the engines floor), not a
patch.
