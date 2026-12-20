# Counterparty Core Legacy integration

Counterparty 11.6.0:0, StartOS 0.4.1, x86_64. This build deliberately declares only Bitcoin Legacy 29.3.1:0 as compatible. See instructions.md for user setup.

## Integration

- Uses Legacy's supported `config` action exported by the StartOS compatibility adapter, not modern `autoconfig`.
- A critical input-matching task checks `rpc.enable`, `txindex`, `zmq-enabled`, and `advanced.pruning.selection = disabled` (the adapter's union representation). Empty `set` avoids prefilling pruning/indexing changes. Only a user can save the existing Bitcoin form.
- Update migration clears the retired `bitcoind:autoconfig` replay key.
- Resolves published `rpc` host, internal port 8332 through `sdk.host.getBridgeAddress`; no raw-IP discovery or `.startos` DNS assumption.
- Declares Legacy health IDs `rpc` and `synced`.
- Mounts only Bitcoin `main/start9` as a read-only directory. SDK 4.0.0 dependency mounts support directories only. This holds RPC configuration (including old configuration backups), not wallet/chain files. The runtime reads `config.yaml` with safe YAML parsing. No credential values are exposed through StartOS action output, health output, argv or environment.
- `assets/legacy_backend.py` uses only getblockchaininfo, getindexinfo and getzmqnotifications for readiness; verifies mainnet, unpruned, initial sync finished, txindex synced, required ZMQ types and shared transaction endpoint, then checks TCP 28332/28333. Startup remains blocked until ready. It writes only a public status under Counterparty's own data directory, plus a mode-0600 temporary config removed on clean exit. It never writes Bitcoin settings or calls a mutating Bitcoin RPC.
- Rechecks readiness while running; drift stops Counterparty with a public message. Restart Counterparty after resolving settings/credential rotation.
- Counterparty 11.5 discovers ZMQ ports via getzmqnotifications and substitutes BACKEND_CONNECT for the advertised wildcard host. No nonexistent backend-ZMQ CLI flags are added.

## Upstream runtime compatibility patch

Dockerfile derives from the locally available official image pinned by digest. Counterparty 11.5 `lib/parser/follow.py` rejects any notification set other than exactly four types; Legacy publishes those four plus `pubhashblock`. The image changes only that equality to a required-set inclusion test, preserving the shared rawtx/hashtx/sequence-address validation. It changes no protocol/consensus behavior. Docker build asserts the original line occurs exactly once, so drift fails the build. This patch is needed even after fixing the setup task.

The runtime invokes the official entrypoint with a private config file, retaining its commit metadata setup. Confirmed config keys: backend-connect, backend-port, backend-user, backend-password, backend-cookie-file, data-dir, cache-dir, api-host, api-port, rpc-host, no-telemetry, no-log-files, catch-up. Cookie path is deliberately nonexistent because Legacy uses password auth. Normal startup uses catch-up=normal (no implicit snapshot replacement). Snapshot bootstrap remains an explicit user action.

## Validation

Local TypeScript, JavaScript build, isolated Docker runtime fixtures, exact CLI parser, ZMQ discovery and package inspection are recorded under validation/legacy-1108. No real StartOS server was accessed. Installation/update migration, Legacy bridge routing and mount permissions must still be verified on the owner's StartOS; a build passing is not proof of a successful live install.

## Sources

- https://docs.start9.com/packaging/recipe-enforce-dependency.html
- https://docs.start9.com/packaging/tasks.html (retiring replay keys)
- https://docs.start9.com/packaging/recipe-mount-dependency.html
- https://github.com/Start9Labs/bitcoin-core-startos/tree/59ab669e7c302cbb4811c56f773d9f203407d576
- StartOS compatibility adapter: SystemForEmbassy/index.ts (exports config action and interface hosts); transformConfigSpec.ts (union selection/value)
