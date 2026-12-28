/** Keep saved labels bounded and deterministic regardless of editor locale. */
export function accordionLabel( value: unknown ): string {
	if ( typeof value !== 'string' ) {
		return 'Accordion item';
	}

	return Array.from( value.trim() ).slice( 0, 160 ).join( '' ) || 'Accordion item';
}
