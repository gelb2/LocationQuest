# LocationQuest Self-Critique

[안내](../CANONICAL.md#문서-등급) · [PRD](../PRD.md) · English translation · [한국어 원문](../LUBYANKA-SELF-CRITIQUE.md)

[Guide](CANONICAL.en.md#document-tiers) · [PRD document authority and change order](PRD.en.md#document-authority-and-change-order) · [Lubyanka run procedure](LUBYANKA-ORACLE.en.md)

Follow the requirements and change order in the [PRD](PRD.en.md). Check whether explanations and checks that previously passed can still be disproved on the current candidate.

## Work and verification

1. Read the user's original request and the relevant PRD sections. If a product decision or the scope changes, update the PRD first.
2. In the relevant lower-level canonical spec in the [document map](CANONICAL.en.md), identify which rules to change and which to keep. If you find a conflict, fix the higher-level spec first, then align the lower-level documents and code with it.
3. Before changing the code, define an input that will fail on the existing candidate, the expected result, and where to observe it. If there is no implementation yet, prepare the inputs and checks for the first user flow.
4. Run normal, failure, and boundary cases on the updated candidate. For operations that affect persisted data, permissions, or costs, query the resulting state directly.
5. If a test fails, reread the relevant PRD sections and lower-level canonical spec, and preserve the failure evidence. Rerun the updated candidate through the same path. Link the verdict and any unverified scope to the [follow-up record](AUDIT-FOLLOWUP.en.md). [Expected run results](../lubyanka-oracle.json) · [Lubyanka run procedure](LUBYANKA-ORACLE.en.md)

## Conditions we missed

| Finding | What to recheck |
| --- | --- |
| We linked the individual design documents and left the PRD's role as the top-level contract undefined. An old proposal still presented per-course duplication and AI suggestions as current requirements. | Check that all documents reference the PRD directly and that the PRD is the top-level contract in the Git candidate. Compare the issuance scope with the dates when the historical records applied. |
| The package's default Git hook blocked even a valid `develop → main` release. | Connect the existing branch policy to the official validator. In a temporary Git repository, test valid integrations and releases, missing links, links in comments, and prohibited merges. |
| A mission can recur in another round of the same program even if the composite schema for each round passes validation. | Use the same PostgreSQL issuance entry point to check other rounds, pre-merge IDs, separate programs, and request key collisions. [Full audit](records/REPOSITORY-AUDIT-20261203.en.md#2-product-code-data-and-infrastructure) |
