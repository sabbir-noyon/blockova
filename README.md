# Blockova

Blockova adds native editorial blocks to WordPress. Query Grid displays a responsive list of public posts and excludes drafts, private posts and password-protected posts. Editors can set the item count and sort order, and choose whether to display featured images, dates and excerpts. The published grid renders in PHP and reflects changes to the source posts.

## Requirements

WordPress 6.8.13 or later and PHP 8.3 or later. Source builds require Composer 2, Node.js 24.22.3 and npm 11.11.0. WordPress supplies the editor runtime, including React, block controls and internationalization.

## Build and install from source

```sh
composer install
npm ci --ignore-scripts
npm run build
```

Copy `blockova.php`, `includes/`, `build/`, `vendor/`, `LICENSE` and `THIRD-PARTY-NOTICES.md` into `wp-content/plugins/blockova/`. For a runtime-only copy, generate `vendor/` with `composer install --no-dev --prefer-dist` first. Activate Blockova in WordPress, then choose **Query Grid** from the **Blockova** inserter category. Publish the page to see the current list of public posts.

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

## License

Copyright © 2026 Sabbir Noyon. Blockova is distributed under the GNU General Public License, version 2 or later. See [LICENSE](LICENSE) and [third-party notices](THIRD-PARTY-NOTICES.md).
