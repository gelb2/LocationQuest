# ADR-001 Run Development and Verification on the Mac mini

[안내](../CANONICAL.md#문서-등급) · [PRD](../PRD.md) · English translation · [한국어 원문](../ADR-001-MACOS-NATIVE.md)

[Canonical spec](CANONICAL.en.md#document-tiers) · Adopted 2026-12-04 · [PRD Work and Releases](PRD.en.md#work-and-releases) · [Infrastructure Canonical Spec](INFRASTRUCTURE-MIGRATION-CANON.en.md)

Run LocationQuest’s local development, builds, Git candidate checks, Lubyanka, and visual review in Safari directly on macOS on the Mac mini. Use the Node.js packages specified in the lockfile and the tools installed on the Mac mini, including Node.js, Python 3, PostgreSQL (major version 18, the same as production Neon, installed via Homebrew as `postgresql@18`), and macOS tools. [Local PostgreSQL Version](INFRASTRUCTURE-MIGRATION-CANON.en.md#local-postgresql-version)

Moving local verification to Docker, Ubuntu, or a Linux host, virtual machine, or container violates this ADR. Installing and using a separate runtime such as Ruby also violates it. If a required tool or compatible version is unavailable, record the failure and state why the check must run and what it requires. A check run in a prohibited environment cannot count as a pass.

Run Git candidate SQL against native PostgreSQL in the candidate’s disposable verification directory. The database listens only on the Unix socket in that directory. Restrict file writes to the disposable directory and verify that the check cannot access personal data, production settings, or external networks. Do not use the repository’s data directory or the service database for this process. [Lubyanka Run Procedure](LUBYANKA-ORACLE.en.md)

Cloudflare, Neon, and GCP are the managed production targets specified in the PRD. Evaluate local candidates and perform visual review in Safari on the Mac mini. When verification connects to a managed service, record the production target and version.
