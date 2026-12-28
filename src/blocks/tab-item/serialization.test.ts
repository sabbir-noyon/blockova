import { expect, it, jest } from '@jest/globals';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

jest.mock( '@wordpress/block-editor', () => {
	const react = jest.requireActual< typeof import( 'react' ) >( 'react' );
	return {
		useBlockProps: { save: () => ( { className: 'wp-block-blockova-tab-item' } ) },
		InnerBlocks: { Content: () => react.createElement( 'p', null, 'Preserved nested content' ) },
	};
} );

// The TypeScript Jest transform does not hoist mocks above imports.
const { default: parentSave } = require( '../tabs/save' ) as typeof import( '../tabs/save' );
const { default: deprecated } = require( './deprecated' ) as typeof import( './deprecated' );
const { default: save } = require( './save' ) as typeof import( './save' );

it( 'saves escaped labels and nested content with no initial hiding or runtime identifiers', () => {
	const attributes = { label: ' <img src=x onerror=alert(1)> & detail ' };
	const markup = renderToStaticMarkup( createElement( save, { attributes } ) );
	expect( markup ).toBe( renderToStaticMarkup( createElement( save, { attributes } ) ) );
	expect( markup ).toContain( '<h3 class="blockova-tab-item__label">&lt;img src=x onerror=alert(1)&gt; &amp; detail</h3>' );
	expect( markup ).toContain( '<div class="blockova-tab-item__content"><p>Preserved nested content</p></div>' );
	expect( markup ).not.toMatch( /<img|\s(?:id|hidden|aria-hidden)=/ );

	const parent = renderToStaticMarkup( createElement( parentSave, { attributes: { defaultIndex: 99_999, tabListLabel: '<Reading>' } } ) );
	expect( parent ).toContain( 'data-default-index="999" data-tablist-label="&lt;Reading&gt;"' );
	expect( parent ).toContain( '<p>Preserved nested content</p>' );
	expect( parent ).not.toMatch( /\s(?:id|hidden|aria-hidden)=/ );
} );

it( 'matches the synthetic legacy heading and migrates its label and complete nested block list', () => {
	const fixture = readFileSync( resolve( __dirname, '../../../tests/fixtures/tabs-pre-release.html' ), 'utf8' );
	const legacy = deprecated[ 0 ];
	const attributes = { title: 'Historical overview' };
	const earlierMarkup = renderToStaticMarkup( createElement( legacy.save, { attributes } ) );
	expect( fixture ).toContain( earlierMarkup.split( '<div class="blockova-tab-item__content">' )[ 0 ] );
	const nested = [ { name: 'core/paragraph', attributes: { content: 'Original emphasis' } }, { name: 'core/paragraph', attributes: { content: 'Second paragraph' } } ];
	const [ migrated, inner ] = legacy.migrate( attributes, nested );
	expect( migrated ).toEqual( { label: 'Historical overview' } );
	expect( inner ).toBe( nested );
	expect( renderToStaticMarkup( createElement( save, { attributes: migrated } ) ) ).toContain( '<h3 class="blockova-tab-item__label">Historical overview</h3>' );
} );
