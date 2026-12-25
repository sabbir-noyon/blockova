<?php
/**
 * Query normalization tests independent of WordPress.
 *
 * @package Blockova
 */

namespace Blockova\Tests;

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
}
