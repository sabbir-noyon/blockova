# Blockova

Blockova adds native editorial blocks to WordPress. Both blocks render in PHP and reflect current public content.

- **Query Grid** shows the latest, taxonomy-filtered, or related content from eligible WordPress post types. Related mode uses the current post’s terms and falls back to latest content when it cannot find a match. Editors can configure sorting, display fields, responsive columns and image ratio.
- **Content Collection** lets editors search for up to 12 public items, order them with explicit controls and choose a list or card layout. Unavailable items are omitted from published pages. Editors can remove missing selections and search for replacements.

## Requirements

WordPress 6.8.13 or later and PHP 8.3 or later. Source builds require Composer 2, Node.js 24.22.3 and npm 11.11.0. WordPress supplies the editor runtime, including React, block controls and internationalization.

## Build and install from source

```sh
composer install
npm ci --ignore-scripts
npm run build
```

Copy `blockova.php`, `includes/`, `build/`, `vendor/`, `LICENSE` and `THIRD-PARTY-NOTICES.md` into `wp-content/plugins/blockova/`. For a runtime-only copy, generate `vendor/` with `composer install --no-dev --prefer-dist` first. Activate Blockova in WordPress, then choose **Query Grid** or **Content Collection** from the **Blockova** inserter category.

`build/blocks-manifest.php` is generated from `block.json`; its collection base is `build/blocks/`. Commit source and lockfiles. Rebuild assets for deployment. Keep development dependencies and test fixtures out of installed copies.

## Verify changes

```sh
composer validate --strict
composer lint
composer test
npm run typecheck
npm run lint:js
npm run lint:css
npm run test:js
npm run build
```

The PHP integration and Playwright suites create disposable fixtures. Run them against a new WordPress test installation. The Windows runner provisions isolated core copies and loopback MySQL from explicitly supplied tools and caches. See [test environment instructions](docs/testing.md).

See [read-only REST contracts](docs/rest.md) for preview permissions and public resource query descriptors.

## License

Copyright © 2026 Sabbir Noyon. Blockova is distributed under the GNU General Public License, version 2 or later. See [LICENSE](LICENSE) and [third-party notices](THIRD-PARTY-NOTICES.md).
