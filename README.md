# Blockova

**Advanced Editorial & Interactive Gutenberg Blocks**

Build a related reading grid, a searchable resource library, or an editor-curated collection using the native WordPress block editor. Blockova adds those editorial tools alongside rich-content Accordion and Tabs. Live content lists reflect published changes without requiring editors to update the pages that display them.

![Blockova's product page with the Discover, Compose and Curate editorial workflow](docs/images/product-home.webp)

## Five blocks for three editorial jobs

### Discover

- **Query Grid** displays the latest, taxonomy-filtered, or related public posts. Related queries use the current public post’s terms and fall back to latest content when needed. Configure responsive columns, images, metadata, excerpts and ordering.
- **Resource Library** gives visitors live search, taxonomy filters, result counts and numbered pagination. Labeled GET forms and ordinary links work with JavaScript disabled.

### Compose

- **Accordion** organizes instructions, questions, or supporting details in editable disclosures. Choose which items start open and whether opening one closes the others.
- **Tabs** groups rich content into named panels with a default selection. Horizontal keyboard navigation follows the document direction. Panel content stays readable before enhancement.

### Curate

- **Content Collection** lets editors choose and order up to 12 public items in a card grid or reading list. Unavailable items are omitted from the published collection.

Accordion Item and Tab Item are the two supporting block types. Editors add them inside their corresponding parent blocks, alongside ordinary WordPress content such as headings, images, lists and buttons.

Use Query Grid to suggest related reporting, Resource Library to organize manuals or research, Accordion or Tabs for step-by-step material, and Content Collection to assemble a course reading list or a themed editorial package.

## In WordPress

Welcome & Documentation provides setup and publishing guidance in WordPress administration.

![Blockova Welcome & Documentation canvas with its block library, getting started and publishing guidance navigation](docs/images/welcome.webp)

Insert a primary block from the **Blockova** category. Configure the block from its native toolbar and settings sidebar. Blockova respects theme typography, palette and spacing, and supported author settings take precedence.

![Native WordPress editor with Query Grid selected and desktop, tablet, mobile and image-ratio controls visible in the inspector](docs/images/native-editor.webp)

### Discover public content

![Published Query Grid with landscape, portrait and text-only sample cards](docs/images/query-grid.webp)

![Civic Places Review Resource Library with a category filter, search for street trees, and one matching resource](docs/images/resource-library.webp)

### Compose and curate

![Civic Places Review Accordion showing one open and one closed disclosure](docs/images/accordion.webp)

![Civic Places Review Tabs showing the selected panel and neighboring tabs](docs/images/tabs.webp)

![Published Content Collection with two selected articles in the editor's chosen order](docs/images/content-collection.webp)

Civic Places Review is an example editorial site. Installing the plugin leaves the active theme, templates, homepage and existing editorial content in place.

## Requirements and installation

| Component | Requirement or verified environment |
| --- | --- |
| WordPress minimum | 6.8.13 |
| PHP minimum | 8.3 |
| Integrated verification | WordPress 6.8.13 and 7.2 with PHP 8.3.37 and MySQL 8.4.0 |
| Browser verification | Chromium with representative block and classic themes and responsive layouts |
| Source build | Composer 2, Node.js 24.22.3 and npm 11.11.0 |

1. In WordPress, open **Plugins → Add New Plugin → Upload Plugin**.
2. Choose a complete Blockova plugin ZIP and activate it. A GitHub or GitLab source download requires the build steps below.
3. Open a post or page and add a block from the **Blockova** inserter category.
4. Choose an eligible content source or add nested content, then preview and publish. Find more guidance under **Blockova → Welcome & Documentation**.

### Build from source

From the repository root, install the locked dependencies and compile production assets.

```sh
composer install
npm ci --ignore-scripts
npm run build
```

For a runtime copy, produce the Composer autoloader with `composer install --no-dev --prefer-dist --optimize-autoloader` in a packaging checkout. Put `blockova.php`, `includes/`, `assets/`, `build/`, `vendor/`, `readme.txt`, `LICENSE` and `THIRD-PARTY-NOTICES.txt` in the `blockova/` directory under WordPress’s `wp-content/plugins/`. Activate it from the Plugins screen. The installation needs the generated assets and runtime autoloader, and WordPress supplies the editor runtime.

## Architecture

- **Native blocks.** PHP registers the API v3 block metadata collection generated under `build/`. TypeScript and React extend the core editor using WordPress-provided packages.
- **Live editorial lists.** PHP renders the Query Grid, Resource Library and Content Collection against public WordPress content. Editor REST previews apply the same public-content eligibility policy.
- **Public search.** The Resource Library enhances server-rendered results with the WordPress Interactivity API. A read-only REST route validates the public query descriptor and keeps searches scoped to the individual library.
- **Saved nested content.** Accordion and Tabs preserve ordinary editable child content. Frontend enhancement adds interaction behavior while leaving the underlying content readable. Assets load in the contexts that use them.

Draft, private and password-protected posts are excluded from public listings and previews. Editorial output uses bounded queries, explicit post type and taxonomy checks, and context-appropriate escaping.

## Development checks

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

The PHP integration and Playwright suites run against real disposable WordPress fixtures. They cover editor save and reopen, published rendering, repeated block instances, public-content visibility, separate capability checks for Welcome and editor previews, keyboard interaction and fallback without JavaScript. See [Testing WordPress integrations](docs/testing.md) for the runner and browser prerequisites.

## Documentation and limitations

- [Resource Library setup, browser fallback and cache behavior](docs/resource-library.md)
- [Accordion and Tabs editing, keyboard controls and saved content](docs/nested-blocks.md)
- [Styling, responsive settings and theme adaptation](docs/styling.md)
- [Read-only REST contracts](docs/rest.md)

The Site Editor requires a block theme. The nested families are designed for ordinary rich content within their corresponding parent and item blocks. Resource Library displays pages within its 100-page limit. Sites with separate access control, multilingual query customization, or aggressive page caching should verify their integration and cache behavior before relying on public content listings. When the site URL or WordPress salts change, refresh cached pages that embed Resource Library descriptors.

## License

Copyright © 2026 Sabbir Noyon. Blockova is distributed under GPL-2.0-or-later. See the [license](LICENSE) and [third-party notices](THIRD-PARTY-NOTICES.txt).
