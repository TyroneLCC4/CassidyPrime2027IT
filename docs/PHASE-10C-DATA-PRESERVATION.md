# Phase 10C — candidate data preservation and recovery
Status: preparation only. Phase 10B independent custody, hosted verification and security review remain mandatory release gates.

## Source inventory
The existing production main baseline 77fe41e24d73b10c781ce6900dc957693218376a opens tickets, clients, audit and ratelimit stores. Preserve tickets (including lifecycle, notes, CSAT and certificate source records), clients and audit byte-equivalent JSON content at migration. Existing store names remain unchanged; prefer in-place compatibility rather than copying or rewriting existing data. Exclude ratelimit from migration, subject to release review. Do not import any sandbox staff, sessions, AI credits, commercial records, orders, payments, credentials or secrets. New production staff and AI stores require separate authorized initialization.

## Initial implementation
Production-specific AES-256-GCM backup envelope binds independently confirmed source site ID and authenticates a per-store record count and digest manifest. Strict store allowlist, duplicate detection and bounded snapshot size. Offline memory restore verifies counts and hashes. These checks do not establish actual source provenance: only a separately verified production capture process can do so. Never feed sandbox records into a production capture; store names alone cannot distinguish identical legacy store names across sites. No live capture or restore authorized.

## Remaining work
Read-only source inventory and paginated capture design; stable capture under approved write quiescence; schema compatibility and relationship checks on synthetic legacy fixtures; encrypted offsite retention and independent key custody; recovery rehearsal against isolated storage; documented rollback triggers, measured recovery time and recovery point; actual owner-approved production snapshot and independently verified restore before cutover. Backup of future production staff/AI state requires a separate restricted policy; this initial legacy migration envelope intentionally excludes them. No production writes, DNS changes, deployments or new paid infrastructure.
