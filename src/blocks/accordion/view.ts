const accordion = '.wp-block-blockova-accordion';
const nestedRoots = `${ accordion }, .wp-block-blockova-tabs`;
const enhanced = new WeakSet<HTMLElement>();
let sequence = 0;

function nextName(): string {
	let name: string;
	do {
		name = `blockova-accordion-${ ++sequence }`;
	} while ( document.getElementsByName( name ).length );
	return name;
}

function enhanceAccordions() {
	if ( typeof HTMLDetailsElement === 'undefined' ) {
		return;
	}
	for ( const root of Array.from( document.querySelectorAll<HTMLElement>( `${ accordion }[data-mode="exclusive"]` ) ) ) {
		if ( enhanced.has( root ) || root.parentElement?.closest( nestedRoots ) ) {
			continue;
		}
		const items = Array.from( root.children ).filter( ( item ): item is HTMLDetailsElement =>
			item instanceof HTMLDetailsElement && item.classList.contains( 'wp-block-blockova-accordion-item' ) && item.firstElementChild?.tagName === 'SUMMARY'
		);
		if ( items.length < 2 ) {
			continue;
		}

		enhanced.add( root );
		const firstOpen = items.find( ( item ) => item.open );
		for ( const item of items ) {
			if ( item.open && item !== firstOpen ) {
				item.open = false;
			}
		}

		if ( 'name' in HTMLDetailsElement.prototype ) {
			const group = nextName();
			for ( const item of items ) {
				item.setAttribute( 'name', group );
			}
		} else {
			// Native details still handles activation in browsers without disclosure groups.
			root.addEventListener( 'toggle', ( event ) => {
				const opened = event.target;
				if ( opened instanceof HTMLDetailsElement && opened.open && opened.parentElement === root && items.includes( opened ) ) {
					for ( const item of items ) {
						if ( item !== opened ) {
							item.open = false;
						}
					}
				}
			}, true );
		}
	}
}

if ( document.readyState === 'loading' ) {
	document.addEventListener( 'DOMContentLoaded', enhanceAccordions, { once: true } );
} else {
	enhanceAccordions();
}
