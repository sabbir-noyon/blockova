# Resource Library

Insert **Resource Library** from the Blockova category. It shows public articles, guides, or other eligible WordPress content. The block stores configuration and looks up current content whenever WordPress renders the page.

## Set up the library

- Choose a public, publicly queryable and REST-enabled post type. Choose one associated public taxonomy to offer visitor filters.
- Select up to twelve included terms to restrict the library. An empty selection leaves the source unrestricted. Choose an initial filter term if the library should open with that selection.
- Set one to twelve results per page and order by title or publication date in either direction. Equal titles or dates use the same-direction post ID tie-break.
- Choose which search, filter, pagination and card controls appear. Search labels and placeholders can be customized. Configure columns and card display in the block sidebar.

The preview uses published public content. Drafts, private items and password-protected items are excluded from both visitor and editor results. Search covers matching records across pages. Up to 100 pages are available. When more records match, the displayed accessible count explains the limit.

## Visitor interactions and fallback

The initial page is rendered by PHP with real results, a labeled GET form and ordinary pagination links. WordPress’s native Interactivity API updates each visible library independently. Search is debounced, filters return to page one, and the latest request wins if responses arrive out of order. A request failure offers recovery and labels any results retained from the last successful search. A successful search with no matches has its own empty message. Keyboard pagination moves focus to the results heading. Filtering and live search keep control focus.

With JavaScript disabled, submit the form to apply filters. Pagination and reset remain ordinary same-page links. Each block gets its own URL fields derived from the canonical route, normalized configuration and occurrence in the rendered document. GET navigation carries bounded states for other instances and a small allowlist of safe route and campaign fields. An unchanged document keeps its keys across reloads. Moving or replacing identical occurrences can change which instance an older URL addresses. An RSS feed, editor preview, or other auxiliary rendering can show static cards.

## Data and cache behavior

The read-only WordPress endpoint accepts a signed descriptor embedded by the server. It contains public configuration and constrains the source and allowable visitor parameters. It grants no access to private content. The frontend does not make requests to external services.

After changing the site URL, signing configuration or relevant content-source settings, refresh cached page output. If an old page loses access to the endpoint, use **Load a fresh page**. The link carries the relevant GET state and asks WordPress to serve a fresh response. Configure a page cache to vary on the Resource Library search, term and page query fields or bypass caching for those requests. Bypass caching for recovery URLs with a Resource Library refresh field. If an intermediary already served a stale entry, purge it after updating the cache policy. Ordinary GET forms and links remain useful without the endpoint.

The [verification runner](testing.md) exercises the block on real WordPress pages with and without JavaScript.
