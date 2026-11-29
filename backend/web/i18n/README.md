# Contact Center localization — current integrated scope

**Release:** OpsCore v0.11.62  
**Runtime:** `backend/web/contact-center.html` + `backend/web/contact-center.js` + `backend/web/i18n/i18n-loader.js`  
**Locale resources:** `backend/web/i18n/locales/` (101 locale JSON resources plus a manifest)

The locale selector is wired into the Contact Center runtime. The interface-language selector is separate from the conversation language. The loader runs before the Contact Center application script, applies text through safe text APIs, preserves placeholders, handles RTL direction, and shows a persistent machine-translation notice.

## One canonical coverage statement

- 101 locale codes are registered and selectable in the Contact Center.
- 89 source keys are present per locale (88 data keys plus the additional registered UI key, as tracked by the register).
- 100 non-English locales contain machine-assisted draft translations.
- English (`en`) is the only source locale; no English-fallback locales remain.
- Language identifiers are aligned to language-level ISO/CLDR entries. The Tamazight pack uses `zgh` (Standard Moroccan Tamazight), not `ber`, which denotes the broader Berber language collection. The Simplified Chinese pack uses the BCP 47 script-qualified tag `zh-Hans`; Traditional Chinese tags are not silently routed to it.
- Native-speaker linguistic review completed: **0/100 machine-drafted locales**.
- Production-qualified locales: **0/101** until native-speaker/domain review and required voice/provider tests are independently completed.

A selectable locale is not a claim that its wording has been approved, that speech recognition/synthesis works, or that the entire OpsCore application is translated. This 101-locale scope applies to the Contact Center module and its registered strings, not every screen of the entire product.

Nine previously flagged locales (ms, sw, hy, uz, my, ml, es, sr, te) are withdrawn from the runtime catalogue and locale resource directory pending complete linguistic remediation and native-speaker review. Their source history remains in Git; they are not selectable by the runtime.

## Four forensic / structural audit rounds

The reproducible CI command `npm run contact-center:i18n:forensic` writes `backend/docs/verification/I18N_FORENSIC_AUDIT_RESULT.json`. It executes four distinct rounds:

1. Inventory, strict JSON parse, and duplicate-key scan for all 101 locale files.
2. Exact key-set, non-empty value, and placeholder parity against the English source.
3. Locale-code parity across resource files, server catalogue, loader allow-list, manifest, and provenance register; reconcile the 1/100/0 coverage counts.
4. Runtime notice wiring and safety: loader ordering, visible notice selector, `textContent` rendering, no `innerHTML =` assignment in the locale loader, and required runtime test files.

The buyer should consider the four-round forensic/structural audit passed only when the generated report says `status: PASS` and `passedRounds: 4` for the exact delivered commit. The audit validates file integrity and integration safety; it does **not** validate the linguistic meaning of every translation.

## Prominent translation notice

The interface notice identifies the English source locale and labels every non-English pack as a machine-generated draft that has passed structural/integrity checks but still needs native-speaker linguistic review. The notice must not be rewritten as “human-reviewed,” “certified translations,” or “101 production-qualified languages.”

## Reproducible checks

From `backend/`:

```bash
npm run contact-center:i18n
npm run contact-center:i18n:forensic
node --test test/contact_center_i18n.test.js test/contact_center_i18n_completion.test.js
```

The release pipeline runs these commands and retains the generated four-round report with the build artifacts.
