# Counterparty Core with Bitcoin 29.5:2

This build targets **exact** Bitcoin Core 29.5:2 on StartOS 0.4.1+, x86_64. It does not claim compatibility with Bitcoin 31.x or Legacy 29.3.1. It does not upgrade Bitcoin or alter its configuration or data.

## Before starting

Open Bitcoin's **Other Settings** and review Pruning (0 MiB / archival), Transaction Index, and ZeroMQ Enabled. Counterparty needs prune=0, a completed transaction index, ZeroMQ enabled, mainnet fully synced, and readable historical blocks.

**Stop before saving pruning or indexing changes if their consequences have not been approved.** Changing an existing pruned node into an archival node can require a full blockchain resync and substantial storage. Indexing can also take considerable time. Do not delete data or select Reindex to resolve a package task.

The configuration task opens Bitcoin's autoconfig surface without prefilling or saving any changes. Leave unrelated settings unchanged. Never share a password, cookie, or seed phrase with support.

## Startup

The service authenticates with Bitcoin's private `.cookie` file from a read-only mount of Bitcoin's main volume. Credentials are never requested in chat, never placed in command arguments or environment variables, and never written to health output.

Counterparty checks archival mode (`pruned=false`), completed Bitcoin sync, completed transaction index, reachable ZeroMQ notifications, and actual readability of historical block 278270 before starting. If those checks fail, Health shows a waiting message. No resync or reindex is initiated. After reviewing Bitcoin settings, restart Counterparty if needed.

The API is available on port 4000 at the addresses you enable in StartOS. Bitcoin's cookie is not an API credential. Keep the API private unless you intentionally choose otherwise. This package does not sign or send transactions.

## Optional Counterparty snapshot

“Bootstrap from snapshot” replaces the Counterparty database only, on its next start. Use it only if you want to trust and download the official snapshot. It does not replace Bitcoin data. Normal startup does not automatically bootstrap.

## Update from 11.5.0:1 (Legacy)

Sideload this package as an Update of the existing Counterparty service (same id). Counterparty data volume is preserved. Prior Legacy Bitcoin config tasks are cleared. Bitcoin itself is not modified by this update.

## Update to 11.6.0:0

Sideload this package as an Update of the existing Counterparty service (same id). The data volume is kept. On its first start Counterparty 11.6.0 rolls back to block 973,417 and re-parses the blocks since (about 30 minutes; the API is unavailable meanwhile).
