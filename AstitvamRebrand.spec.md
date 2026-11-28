# Astitvam Rebrand

## Outcome
Present the web application and desktop distributions as Astitvam, with Sunil Kumar identified as the product owner.

## Acceptance checks
- The web title, login/register pages, sidebar wordmark, visible product copy, and owner metadata use Astitvam and Sunil Kumar — manual `#web-brand`
- CLI help, assistant identity prompts, API metadata, and generated OpenAPI/client contracts use Astitvam — code-changes `#runtime-identity`
- macOS and Windows desktop surfaces and generated release artifact names use Astitvam; existing user data remains available — unit `#desktop-brand`
- All shipped web locales remain in parity and the production web build succeeds — unit `#web-build`
- Desktop static checks and tests pass, and each target's configured name/artifact is Astitvam — unit `#desktop-build`
- Existing package/CLI/API route/environment identifiers, desktop data paths, bundle IDs, and upstream copyright/license attribution remain compatible — code-changes `#compatibility`

## Approach
Update product-facing labels and publisher metadata across the web UI, CLI, assistant prompts, API metadata/contracts, desktop shell, installers, and build/release configuration. Replace raster wordmarks with styled Astitvam text while retaining the existing abstract emblem and palette. Do not rename internal Python modules, package names, CLI commands, API routes, environment variables, desktop data paths, or stable OS identifiers; do not alter upstream copyright or license attribution.

## Decisions
- Treat Sunil Kumar as the application publisher/owner, not as the default account holder or the owner of upstream source copyrights.
- Preserve existing app IDs, data directories, and internal identifiers so existing installations and integrations continue to work.
- Retain the current abstract mark and palette; no new logo or visual identity was specified.

## Tasks
### Start
- [x] Inventory product labels, metadata, desktop targets, and existing staged work `#inventory`

### Build
- [x] Rebrand web product surfaces and owner metadata `#web-branding`
  - [x] Update browser metadata, auth pages, sidebar wordmark, and visible product copy `#web-surface`
  - [x] Update localized copy and web/API publisher metadata `#web-metadata`
  - [x] Update product documentation without changing upstream attribution `#web-docs`
- [x] Rebrand runtime-facing CLI and assistant identity while preserving compatibility identifiers `#runtime-identity`
  - [x] Update CLI help, API title, and assistant prompt identity `#runtime-copy`
  - [x] Regenerate OpenAPI schema and generated web client types `#runtime-contracts`
- [x] Rebrand desktop shell and packaged release surfaces `#desktop-branding`
  - [x] Update shell titles, dialogs, locale strings, and publisher metadata `#desktop-shell`
  - [x] Update macOS/Windows package names, installer labels, and release artifact names `#desktop-artifacts`
  - [x] Preserve stable app identifiers and existing data paths `#desktop-compatibility`

### Test
- [x] Run web localization, type, unit, lint, and production-build checks `#web-validation`
- [x] Run desktop static checks/tests and inspect all target labels `#desktop-validation`
- [x] Verify auth and sidebar branding in compact and expanded layouts `#visual-validation`
