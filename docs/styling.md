# Styling Blockova

Blockova inherits the active theme’s typography, text color and available WordPress spacing presets. The blocks add their own layout, image framing, separators and interactive states. The Welcome & Documentation colors are scoped to its administration screen.

Use native block styles and the controls in the block sidebar to make changes to an individual block. Configured desktop, tablet and mobile column counts take precedence at their respective breakpoints. Query Grid uses a wider lead column on desktop by default and evenly sized columns when you set a desktop count. Content Collection uses a single row per item in its list layout. Resource Library and Query Grid retain the original image proportions if you choose **Original**.

In the editor, Query Grid and Resource Library may show fewer columns when placed inside a narrow group or when the settings sidebar is open. The preview keeps the cards readable and preserves the column settings that visitors see on the published page.

Use your theme’s `theme.json` for site-wide typography and palette changes. If a page uses a dark or tinted section, set a readable foreground color along with its background. Preview published pages after changing the active theme, color scheme or column settings, including at narrow widths.

Accordion and Tabs keep saved content readable with JavaScript disabled. The Resource Library falls back to GET forms and pagination links. If a live search fails after a successful request, the block labels any retained results and offers a retry while keeping successful zero-result searches distinct.
