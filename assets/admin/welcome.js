( function () {
	const screen = document.getElementById( 'blockova-welcome' );
	if ( ! screen ) {
		return;
	}

	function getDestination( hash ) {
		const target = document.getElementById( hash.slice( 1 ) );
		return target?.hasAttribute( 'data-blockova-destination' ) && screen.contains( target )
			? target
			: null;
	}

	function showDestination( target ) {
		target.querySelector( '[data-blockova-destination-heading]' )?.focus( { preventScroll: true } );
		target.scrollIntoView( { block: 'start', behavior: 'instant' } );
	}

	function restoreDestination() {
		// Let the browser restore its own history state before aligning the section.
		window.requestAnimationFrame( () => {
			const target = getDestination( window.location.hash );
			if ( target ) {
				showDestination( target );
			}
		} );
	}

	screen.addEventListener( 'click', ( event ) => {
		if ( event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey ) {
			return;
		}

		const link = event.target instanceof Element ? event.target.closest( 'a[href^="#"]' ) : null;
		const target = link && getDestination( link.hash );
		if ( ! target ) {
			return;
		}

		event.preventDefault();
		if ( window.location.hash !== link.hash ) {
			window.history.pushState( null, '', link.hash );
		}
		showDestination( target );
	} );

	window.addEventListener( 'hashchange', restoreDestination );
	window.addEventListener( 'pageshow', restoreDestination );
}() );
