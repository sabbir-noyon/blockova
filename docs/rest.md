# Blockova REST API

All Blockova data routes are read-only under `blockova/v1`. They return cards with public content IDs, plain-text titles and excerpts, dates, public URLs, and responsive image data when available. Treat text fields as text and use context-appropriate escaping when rendering cards.

## Editor previews

These routes require a capability to edit posts, pages or site templates. The block editor supplies its WordPress REST nonce. Every preview applies the same public content policy used for published output.

| GET route | Purpose |
| --- | --- |
| `/query-grid-preview` | Resolve a bounded grid with `postType`, `taxonomy`, `termIds[]`, `queryMode`, `contextId`, `perPage`, `orderBy`, `order` and `excerptLength`. A related query uses verified public context and falls back to the latest content when necessary. |
| `/editor-options` | Return eligible post types and associated public taxonomies. Optional `taxonomy` and `search` supply up to 12 matching terms. Up to 12 explicitly selected valid `termIds[]` are also returned so that the inspector can display saved selections outside the current result set. |
| `/content-search` | Search one eligible `postType` or all eligible types using `search` and `page`. Each page contains at most 12 cards. |
| `/collection-preview` | Resolve up to 12 positive `selectedIds[]` in stored order. Unavailable IDs are omitted. The editor can recover selections from the IDs it already holds. |

## Signed public resource queries

The public `GET /resources` route is the data foundation for the Resource Library. The server can issue a descriptor with `Blockova\Http\ResourceDescriptor::issue()` using a public post type, optional associated taxonomy and term scope, page size from 1 to 12, and date or title ordering. The call returns a URL-safe descriptor or a `WP_Error`. There is no HTTP issuance route.

The descriptor's HMAC covers canonical query fields, a purpose, a schema version and the current site. It is replayable public configuration. The route revalidates its type, taxonomy and term policy, then reapplies visibility and public DTO projection on each request, including when the caller is authenticated. Signing material stays on the server.

Query parameters are the required `descriptor` and optional `page`, `search` and `term`. Page is an integer from 1 to 100. Search accepts up to 100 Unicode code points and 400 UTF-8 bytes. A term must belong to the signed taxonomy and fit the signed term scope when one was configured. Type, taxonomy, ordering, page size and template URLs are fixed by the server. Unexpected query fields and request bodies are rejected.

The response includes `items`, `page`, `total`, `totalPages` and `accessibleTotal`. The full public count is reported as `total`, with navigation limited to 100 pages. `accessibleTotal` is the number reachable within that cap. A valid but out-of-range page resolves to the last available page, and an empty result uses page 1 with zero total pages.

Blockova's queries suppress optional WordPress SQL clause filters so the editor, public page and REST requests use consistent query constraints. The normal WordPress query lifecycle, including `pre_get_posts`, still applies. Validate results and counts on sites that rely on multilingual, membership or custom search query filters. Blockova's public policy uses WordPress publication status, password protection and post type visibility. Plugins with separate access rules need their own integration before those records are used as resources.

Related Query Grid excludes only the current post and limits the number of cards. The single-ID SQL exclusion preserves ordering and fills the bounded window without issuing another query. Final records are checked again before they are rendered.

Resource responses use `Cache-Control: no-store`. The signed configuration may be embedded in a later cached server-rendered page. After salt rotation, a canonical site URL change or an incompatible descriptor revision, purge those cached pages so visitors receive regenerated descriptors. A malformed or stale descriptor returns HTTP 400 with reload guidance. A client should request a fresh rendered page and use its new descriptor. Any standalone server-rendered filter fallback must keep the same public policy.
