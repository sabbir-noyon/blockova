const tabsSelector = '.wp-block-blockova-tabs';
const panelSelector = 'section.wp-block-blockova-tab-item';
const nestedSelector = `${ tabsSelector }, .wp-block-blockova-accordion`;
let nextId = 0;

interface TabPanel {
	element: HTMLElement;
	label: string;
}

function readPanels( root: HTMLElement ): TabPanel[] {
	const panels: TabPanel[] = [];
	for ( const element of Array.from( root.children ) ) {
		if ( ! ( element instanceof HTMLElement ) || ! element.matches( panelSelector ) ) {
			return [];
		}
		const heading = element.querySelector( ':scope > .blockova-tab-item__label' );
		const content = element.querySelector( ':scope > .blockova-tab-item__content' );
		const label = heading?.textContent?.trim();
		if ( ! label || ! content || /[\t\n\f\r ]/.test( element.id ) ) {
			return [];
		}
		panels.push( { element, label } );
	}
	return panels;
}

function uniqueId( prefix: string, owner: Document ): string {
	let id: string;
	do {
		id = `${ prefix }-${ ++nextId }`;
	} while ( owner.getElementById( id ) );
	return id;
}

function enhanceTabs( root: HTMLElement ) {
	if ( root.dataset.blockovaEnhanced || root.parentElement?.closest( nestedSelector ) ) {
		return;
	}
	const panels = readPanels( root );
	if ( ! panels.length ) {
		return;
	}

	const owner = root.ownerDocument;
	const defaultIndex = Number( root.dataset.defaultIndex );
	let selected = Number.isSafeInteger( defaultIndex )
		? Math.min( Math.max( defaultIndex, 0 ), panels.length - 1 )
		: 0;
	const list = owner.createElement( 'div' );
	list.className = 'blockova-tabs__list';
	list.setAttribute( 'role', 'tablist' );
	list.setAttribute( 'aria-orientation', 'horizontal' );
	list.setAttribute( 'aria-label', root.dataset.tablistLabel?.trim() || panels[ 0 ].label );

	const buttons = panels.map( ( { element, label } ) => {
		const button = owner.createElement( 'button' );
		button.className = 'blockova-tabs__tab';
		button.type = 'button';
		button.textContent = label;
		button.id = uniqueId( 'blockova-tab', owner );
		button.setAttribute( 'role', 'tab' );

		// Keep the first existing anchor when repeated content contains the same ID.
		if ( ! element.id || owner.getElementById( element.id ) !== element ) {
			element.id = uniqueId( 'blockova-tab-panel', owner );
		}
		button.setAttribute( 'aria-controls', element.id );
		element.setAttribute( 'role', 'tabpanel' );
		element.setAttribute( 'aria-labelledby', button.id );
		element.tabIndex = 0;
		list.append( button );
		return button;
	} );

	function setTabStop( index: number ) {
		buttons.forEach( ( button, i ) => {
			button.tabIndex = i === index ? 0 : -1;
		} );
	}

	function activate( index: number ) {
		selected = index;
		setTabStop( index );
		buttons.forEach( ( button, i ) => {
			const isActive = i === index;
			button.setAttribute( 'aria-selected', isActive ? 'true' : 'false' );
			panels[ i ].element.hidden = ! isActive;
		} );
	}

	list.addEventListener( 'click', ( event ) => {
		const index = buttons.findIndex( ( button ) => button === event.target );
		if ( index >= 0 ) {
			activate( index );
			buttons[ index ].focus();
		}
	} );
	list.addEventListener( 'keydown', ( event ) => {
		const index = buttons.findIndex( ( button ) => button === event.target );
		if ( index === -1 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ) {
			return;
		}
		let next: number;
		if ( event.key === 'Home' ) {
			next = 0;
		} else if ( event.key === 'End' ) {
			next = buttons.length - 1;
		} else if ( event.key === 'ArrowLeft' || event.key === 'ArrowRight' ) {
			const rtl = owner.defaultView?.getComputedStyle( list ).direction === 'rtl';
			const step = ( event.key === 'ArrowRight' ) !== rtl ? 1 : -1;
			next = ( index + step + buttons.length ) % buttons.length;
		} else {
			return;
		}
		event.preventDefault();
		setTabStop( next );
		buttons[ next ].focus();
	} );
	list.addEventListener( 'focusout', ( event ) => {
		if ( ! ( event.relatedTarget instanceof Node ) || ! list.contains( event.relatedTarget ) ) {
			setTabStop( selected );
		}
	} );

	root.prepend( list );
	root.dataset.blockovaEnhanced = 'true';
	activate( selected );
}

function initializeTabs() {
	document.querySelectorAll< HTMLElement >( tabsSelector ).forEach( enhanceTabs );
}

if ( document.readyState === 'loading' ) {
	document.addEventListener( 'DOMContentLoaded', initializeTabs, { once: true } );
} else {
	initializeTabs();
}
