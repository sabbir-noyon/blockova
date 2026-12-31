=== Blockova ===
Tags: blocks, gutenberg, editorial, search, publishing
Requires at least: 6.8.13
Tested up to: 7.2
Requires PHP: 8.3
Stable tag: 0.1.0
License: GPL-2.0-or-later
License URI: https://www.gnu.org/licenses/old-licenses/gpl-2.0.html

Native editorial blocks for live content discovery, searchable resources, rich nested content, and curated reading lists.

== Description ==

Blockova gives editors five blocks for discovering, composing and curating content in WordPress.

* **Query Grid** shows the latest, taxonomy-filtered, or related public content. Set responsive columns, image proportions, sorting and the displayed fields.
* **Resource Library** gives readers live search, taxonomy filters, result counts and pagination. Its form and links work with JavaScript disabled.
* **Accordion** groups rich nested content in disclosures with optional exclusive opening.
* **Tabs** presents editable panels with keyboard navigation and readable saved content before enhancement.
* **Content Collection** lets editors select and order up to twelve public items in a list or a card grid.

Accordion Item and Tab Item are available within their corresponding parent blocks. The Blockova administration page provides setup and publishing guidance.

== Installation ==

1. In WordPress, open Plugins > Add New Plugin > Upload Plugin.
2. Upload the complete Blockova plugin ZIP, install it, and activate Blockova.
3. Open a post or page, select a block in the Blockova inserter category, and configure it in the block settings sidebar.

When building from source, follow the repository README first. The plugin needs its compiled block assets and the Composer runtime autoloader.

== Frequently Asked Questions ==

= Which posts can appear in a listing? =

Listings use eligible, published public content. Drafts, private posts, and password-protected posts are excluded. Custom post types must be public, publicly queryable and REST-enabled.

= Will activation change my homepage or theme? =

Blockova adds blocks and a documentation screen. Your homepage, theme, templates and existing content are retained.

= What happens if JavaScript is disabled? =

Resource Library uses standard forms and pagination links. Accordion disclosures keep their native browser interaction, and the content of tab panels remains readable in document order.

= What happens if a site uses page caching? =

Let search and filter requests vary by the Resource Library query fields or bypass caching for them. Refresh cached pages after changing the site URL or WordPress salts so embedded search descriptors match the current site.

== Changelog ==

= 0.1.0 =

* Added Query Grid, Resource Library, Accordion, Tabs, and Content Collection with their two supporting nested item types.
* Added native editor controls, public-content query rules, responsive styling and the Welcome & Documentation screen.
