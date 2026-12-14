# Branch 227 — fix/codeql-sarif-upload-20261211

- Batch: 012 part 1 · Main baseline: `7124c7992e77a95e8ee3d20df51f1be61e7bd766`
- Branch head: `e5e798bd48fe5bb3956f0121416fbe78f327bb80` (inventory prefix matched live head)
- Ahead / Behind: **1 / 170**
- Last commit date: not exposed in the fetched commit metadata response; exact head SHA recorded.
- Classification: **MAIN_STRONGER**

## Changed paths
.github/workflows/codeql.yml

## Comparison with main
الفرع يزيل شرط vars.CODEQL_ADVANCED_SETUP == 'true' من خطوة upload-sarif، فيجعل الرفع unconditional. main يحتفظ بالشرط حتى لا يُفرض SARIF upload عند عدم تفعيل Advanced Setup؛ هذا أكثر أمانًا وتوافقًا مع إعداد المستودع.

## Tests and CI
لا workflow run مرتبط بالرأس عُثر عليه في الفحص. No local tests were executed in this harvest pass. CI success is not treated as production/runtime acceptance.

## Feature-only conclusion
main أقوى في حراسة upload؛ لا ميزة مفقودة.

No changes were made to main, product code, deployment, PR state, or the closure ledger. This report is documentation-only.
