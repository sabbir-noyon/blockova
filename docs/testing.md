# Test environments

Run PHP integration and browser tests only on disposable WordPress installations. The tests publish and edit synthetic posts and pages. Run unit tests without WordPress using the source verification commands in the README.

## Windows WordPress and browser checks

Use PowerShell 7, PHP 8.3 with `mysqli` and `mbstring`, MySQL 8.4, the pinned Node.js and npm versions, and installed Chrome. Build the product and install Composer dependencies first. Put the official WordPress 6.8.13 and 7.2 archives (`wordpress-6.8.13.zip`, `wordpress-7.2.zip`) and `wp-cli-2.12.0.phar` in an evidence directory outside the plugin tree. The runner checks both core archive digests and starts its own loopback services.

```powershell
pwsh -File scripts/verify-wordpress.ps1 `
  -EvidenceDirectory <directory-outside-source> `
  -Php <path-to-php.exe> `
  -MySqlBin <directory-containing-mysqld.exe> `
  -Node <path-to-node.exe> `
  -Chrome <path-to-chrome.exe>
```

The runner activates Blockova, runs the PHP query, REST and nested registration tests, and opens the post editor, Site Editor and published pages in Playwright. The Welcome page checks exercise native navigation, scoped assets, keyboard focus and disposable WordPress roles. The nested suite covers keyboard interaction, static no-JavaScript content, and a historical-format migration fixture. The runner deactivates and reactivates the plugin in the disposable environment and checks saved-content integrity and editor reopening. Test-only content types and a classic fixture theme exercise editing, public markup and conditional assets. The runner stops its own services and removes the disposable runtime. Inspect the retained command logs and browser evidence in the specified directory.

## PHP integration on an existing disposable site

Activate the built plugin on an empty test site and run the test file with WP-CLI. Set `BLOCKOVA_TEST_ALLOW_FIXTURES=1` only for the disposable test process. The file checks the public query policy, preview permissions and invalid inputs, stable ordering, escaping and responsive media.

```sh
BLOCKOVA_TEST_ALLOW_FIXTURES=1 wp eval-file /absolute/path/to/blockova/tests/php/integration.php
BLOCKOVA_TEST_ALLOW_FIXTURES=1 wp eval-file /absolute/path/to/blockova/tests/php/g2-rest.php
BLOCKOVA_TEST_ALLOW_FIXTURES=1 wp eval-file /absolute/path/to/blockova/tests/php/nested-integration.php
BLOCKOVA_TEST_ALLOW_FIXTURES=1 wp eval-file /absolute/path/to/blockova/tests/php/resource-integration.php
```

GitHub Actions defines lockfile builds, static checks and isolated PHP/WordPress integration jobs. The workflow matrix is a qualification target. Individual combinations require run evidence before making support claims.

The browser runner exercises actual Resource Library insertion, native GET fallback, isolated synced and template instances, live filtering, pagination, and failure recovery. The disposable fixture can simulate a signing-salt change to verify recovery from a cached page. The fixture is excluded from plugin installations.
