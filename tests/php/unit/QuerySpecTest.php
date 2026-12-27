<?php
/**
 * Query normalization tests independent of WordPress.
 *
 * @package Blockova
 */

namespace Blockova\Tests;

use Blockova\Content\GridPresentation;
use Blockova\Content\QuerySpec;
use PHPUnit\Framework\TestCase;

/** Verify bounds and allowlists at the serialized attribute boundary. */
final class QuerySpecTest extends TestCase {

	/** Malformed input uses deterministic defaults. */
	public function test_malformed_attributes_use_defaults(): void {
		$spec = QuerySpec::from_attributes(
			array(
				'perPage' => '12',
				'orderBy' => array( 'title' ),
				'order'   => 'ASC',
			)
		);

		self::assertSame( 6, $spec->per_page );
		self::assertSame( 'date', $spec->order_by );
		self::assertSame( 'desc', $spec->order );
		self::assertSame( 1, $spec->page );
	}

	/** Valid options keep their meaning and numeric limits clamp. */
	public function test_valid_settings_and_bounded_pagination(): void {
		$spec = QuerySpec::from_attributes(
			array(
				'perPage' => PHP_INT_MAX,
				'orderBy' => 'title',
				'order'   => 'asc',
			),
			PHP_INT_MAX
		);

		self::assertSame( 12, $spec->per_page );
		self::assertSame( 'title', $spec->order_by );
		self::assertSame( 'asc', $spec->order );
		self::assertSame( 100, $spec->page );
		self::assertSame( 1, QuerySpec::from_attributes( array( 'perPage' => -10 ) )->per_page );
		self::assertSame( 1, QuerySpec::from_attributes( array(), -2 )->page );
	}

	/** IDs stay ordered, positive, unique and capped. */
	public function test_ids_are_strict_and_bounded(): void {
		self::assertSame( array( 3, 1, 2 ), QuerySpec::normalize_ids( array( 3, '9', -2, 1, 3, 0, true, array(), 2, 3.5 ) ) );
		self::assertSame( range( 1, 12 ), QuerySpec::normalize_ids( range( 1, 50 ) ) );
	}

	/** Context, terms, search and summaries have explicit neutral defaults and bounds. */
	public function test_normalizes_contextual_query_and_unicode_search(): void {
		$spec = QuerySpec::from_attributes(
			array(
				'postType'      => 'blockova_story',
				'taxonomy'      => 'blockova_topic',
				'termIds'       => array( 2, '3', 2, 1 ),
				'queryMode'     => 'related',
				'search'        => str_repeat( '😀', 101 ),
				'excerptLength' => 90,
			)
		);

		self::assertSame( 'blockova_story', $spec->post_type );
		self::assertSame( 'blockova_topic', $spec->taxonomy );
		self::assertSame( array( 2, 1 ), $spec->term_ids );
		self::assertSame( 'related', $spec->query_mode );
		self::assertSame( str_repeat( '😀', 100 ), $spec->search );
		self::assertSame( 400, strlen( $spec->search ) );
		self::assertSame( 60, $spec->excerpt_length );
		self::assertSame( '', QuerySpec::normalize_search( "\xff" ) );
		self::assertSame( 'two words', QuerySpec::normalize_search( "  two\t\nwords  " ) );
		self::assertSame( 'post', QuerySpec::from_attributes( array() )->post_type );
	}

	/** Only typed, bounded presentation values can reach inline CSS. */
	public function test_layout_values_are_bounded_and_escaped_by_construction(): void {
		self::assertSame(
			'--blockova-columns-desktop:repeat(6, minmax(0, 1fr)); --blockova-columns-mobile:repeat(2, minmax(0, 1fr)); --blockova-grid-gap:64px; --blockova-image-ratio:3 / 2;',
			GridPresentation::style(
				array(
					'columnsDesktop' => 100,
					'columnsTablet'  => '2; color:red',
					'columnsMobile'  => 2,
					'gridGap'        => 200,
					'imageRatio'     => 'landscape',
				)
			)
		);
		self::assertSame( '', GridPresentation::style( array( 'imageRatio' => 'square; color:red' ) ) );
	}
}
