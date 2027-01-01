OpsCore i18n

- Website UI: **23** locales (`SITE_SUPPORTED`).
- Contact Center: **100** locales (`SUPPORTED`).
- Single source of truth for the website switcher: `backend/web/i18n/site-locales.json` (23 locales, dir, nativeName).
- Translation provenance wording/value is NOT rendered or exposed in customer-facing UI/DOM metadata; a legacy cleanup marker is empty and hidden. Provenance is retained only in release documentation and visible-bundle metadata.

## Website visible-text coverage — explicit fallback boundary

The shared website visible-string map now includes the additional control-room source strings so they can be discovered and addressed consistently. **Mapping a source string is not a translation.** The 181 newly mapped strings do not yet have reviewed non-English entries in the visible translation bundles; when a selected website locale has no matching entry, the runtime retains the English source text. These strings must not be described as translated, native-reviewed, or production-qualified. Add translations only after linguistic review and update the locale bundles and fallback evidence together.

# Contact Center localization — current integrated scope

**Release:** OpsCore v0.11.62  
**Runtime:** `backend/web/contact-center.html` + `backend/web/contact-center.js` + `backend/web/i18n/i18n-loader.js`  
**Locale resources:** `backend/web/i18n/locales/` (100 locale JSON resources plus a manifest)

The locale selector is wired into the Contact Center runtime. The interface-language selector is separate from the conversation language. The loader runs before the Contact Center application script, applies text through safe text APIs, preserves placeholders, and handles RTL direction. No provenance placeholder or wording is shipped in the customer interface; the loader also clears legacy cached markers if encountered.

## One canonical coverage statement

- 100 locale codes are registered and selectable in the Contact Center.
- 89 source keys are present per locale (88 data keys plus the additional registered UI key, as tracked by the register).
- 99 locales contain machine-assisted draft translations (English is the source locale).
- No locale falls back to English; `din`, `nus`, `pau` and `ch` were removed per the PR #567 decision.
- English (`en`) is the source locale.
- Native-speaker linguistic review completed: **0/99 machine-draft translations**.
- Production-qualified locales: **0/100** until native-speaker/domain review and required voice/provider tests are independently completed.

A selectable locale is not a claim that its wording has been approved, that speech recognition/synthesis works, or that the entire OpsCore application is translated. This 100-locale scope applies to the Contact Center module and its registered strings, not every screen of the entire product.

Nine previously flagged locales (ms, sw, hy, uz, my, ml, es, sr, te) are withdrawn from the runtime catalogue and locale resource directory pending complete linguistic remediation and native-speaker review. Their source history remains in Git; they are not selectable by the runtime.

## Four forensic / structural audit rounds

The reproducible CI command `npm run contact-center:i18n:forensic` writes `backend/docs/verification/I18N_FORENSIC_AUDIT_RESULT.json`. It executes four distinct rounds:

1. Inventory, strict JSON parse, and duplicate-key scan for all 100 active locale files.
2. Exact key-set, non-empty value, and placeholder parity against the English source.
3. Locale-code parity across resource files, server catalogue, loader allow-list, manifest, and provenance register; reconcile the 1/99/0 coverage counts (source/drafts/English-fallback locales).
4. Runtime provenance-copy removal and safety: loader ordering, legacy notice target cleared/hidden, provenance DOM attribute removed, no provenance wording in the loader, no `innerHTML =` assignment, and required runtime test files.

The buyer should consider the four-round forensic/structural audit passed only when the generated report says `status: PASS` and `passedRounds: 4` for the exact delivered commit. The audit validates file integrity and integration safety; it does **not** validate the linguistic meaning of every translation.

## Provenance disclosure in release evidence

The interface does not display a translation-provenance notice. Release evidence and visible-bundle metadata retain the facts that non-English bundles are machine-assisted drafts and have not received native-speaker review. Do not describe them as human-reviewed, certified, or production-qualified.

## Reproducible checks

From `backend/`:

```bash
npm run contact-center:i18n
npm run contact-center:i18n:forensic
node --test test/contact_center_i18n.test.js test/contact_center_i18n_completion.test.js
```

The release pipeline runs these commands and retains the generated four-round report with the build artifacts.
