<?php
/**
 * Bounded query settings for public content.
 *
 * @package Blockova
 */

namespace Blockova\Content;

/** Normalized settings shared by the editor preview and frontend. */
final class QuerySpec {

	public const DEFAULT_PER_PAGE = 6;
	public const MAX_PER_PAGE     = 12;
	public const MAX_PAGE         = 100;
	public const ORDER_FIELDS     = array( 'date', 'title' );
	public const DIRECTIONS       = array( 'asc', 'desc' );

	/**
	 * Initialize a normalized specification.
	 *
	 * @param int    $per_page Result limit.
	 * @param string $order_by Supported primary sort field.
	 * @param string $order Supported sort direction.
	 * @param int    $page Result page.
	 */
	private function __construct(
		public readonly int $per_page,
		public readonly string $order_by,
		public readonly string $order,
		public readonly int $page
	) {}

	/**
	 * Normalize untrusted block attributes.
	 *
	 * @param array<string, mixed> $attributes Serialized settings or validated REST values.
	 * @param int                  $page Internally supplied page; the preview always uses page one.
	 * @return self
	 */
	public static function from_attributes( array $attributes, int $page = 1 ): self {
		$per_page = $attributes['perPage'] ?? self::DEFAULT_PER_PAGE;
		$order_by = $attributes['orderBy'] ?? 'date';
		$order    = $attributes['order'] ?? 'desc';

		return new self(
			is_int( $per_page ) ? min( self::MAX_PER_PAGE, max( 1, $per_page ) ) : self::DEFAULT_PER_PAGE,
			in_array( $order_by, self::ORDER_FIELDS, true ) ? $order_by : 'date',
			in_array( $order, self::DIRECTIONS, true ) ? $order : 'desc',
			min( self::MAX_PAGE, max( 1, $page ) )
		);
	}

	/**
	 * Keep up to twelve distinct positive integer IDs in their original order.
	 *
	 * @param array<mixed> $ids IDs from settings after any transport sanitization.
	 * @return list<int>
	 */
	public static function normalize_ids( array $ids ): array {
		$normalized = array();

		foreach ( $ids as $id ) {
			if ( is_int( $id ) && $id > 0 ) {
				$normalized[ $id ] = $id;
				if ( self::MAX_PER_PAGE === count( $normalized ) ) {
					break;
				}
			}
		}

		return array_values( $normalized );
	}
}
