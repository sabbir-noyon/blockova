# Accordion and Tabs

Insert **Accordion** or **Tabs** from the Blockova category. Each starts with two items. Select an item to edit its title or label. Use the block appender, toolbar and WordPress List View to add, move, duplicate or remove items. Each item has an editable nested content area for ordinary core blocks such as paragraphs, lists, headings, images, buttons and groups.

An Accordion item may start open. Enable **Exclusive opening** on its parent to keep one item open at a time after enhancement. Ordinary Accordions use native disclosure behavior, where each item can open independently. The browser's disclosure control supports pointer and keyboard activation. With JavaScript disabled, exclusive Accordions also allow independently open items.

Choose **Default active tab** on the Tabs parent and optionally give the tab list an accessible name. The editor tracks the chosen item when its siblings move. If it is removed, the selection moves to an available position. All panel content can be selected and edited in the editor.

## Published Tabs keyboard behavior

- Left Arrow and Right Arrow move focus between tabs and wrap at each end. The direction follows the document in RTL layouts.
- Home and End move focus to the first and last tabs.
- Enter and Space activate the focused tab. Pointer and touch activation show the selected panel.
- Tab moves forward to the currently visible panel or onward through page content.

Each enhanced Tabs instance has independent controls. The frontend creates fresh identifiers and avoids collisions with IDs already present on the page. Headings and sections stay readable when enhancement is unavailable, disabled, or skipped for an unexpected nested structure. The supported layout is a horizontal tab list. Accordion and Tabs parents accept their corresponding item type, and panels support ordinary core content. Recursive combinations are outside the supported editor workflow. Content pasted inside a group is preserved.

## Saved content and deactivation

Both nested families save their real child blocks and core block markup. The saved markup contains the initial disclosure state and default tab index. Enhanced controls, tab IDs, and hidden-panel state are created in the browser. A Gutenberg deprecation fixture under `tests/fixtures/` represents a synthetic pre-release label variant and checks migration of saved settings and content.

When Blockova is inactive, saved Accordion markup continues to work as native disclosures and saved tab sections remain readable in order. Reactivating Blockova restores the editor and enhancements. Query Grid and Content Collection are dynamic and need the active plugin for their live listings.

The [verification runner](testing.md) covers the native post editor, Site Editor fixtures, browser behavior, and disposable deactivation and reactivation.
