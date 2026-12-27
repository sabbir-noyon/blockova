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
	public const MAX_SEARCH       = 100;
	public const MAX_SEARCH_BYTES = 400;
	public const DEFAULT_EXCERPT  = 24;
	public const MAX_EXCERPT      = 60;
	public const ORDER_FIELDS     = array( 'date', 'title' );
	public const DIRECTIONS       = array( 'asc', 'desc' );
	public const MODES            = array( 'latest', 'related' );

	/**
	 * Initialize a normalized specification.
	 *
	 * @param int        $per_page Result limit.
	 * @param string     $order_by Supported primary sort field.
	 * @param string     $order Supported sort direction.
	 * @param int        $page Result page.
	 * @param string     $post_type Registered source, or empty for mixed editor search.
	 * @param string     $taxonomy Associated taxonomy, if selected.
	 * @param array<int> $term_ids Term identifiers.
	 * @param string     $query_mode Explicit or contextual query.
	 * @param string     $search Compact plain-text search.
	 * @param int        $excerpt_length Maximum excerpt word count.
	 */
	private function __construct(
		public readonly int $per_page,
		public readonly string $order_by,
		public readonly string $order,
		public readonly int $page,
		public readonly string $post_type,
		public readonly string $taxonomy,
		public readonly array $term_ids,
		public readonly string $query_mode,
		public readonly string $search,
		public readonly int $excerpt_length
	) {}

	/**
	 * Normalize untrusted block attributes.
	 *
	 * @param array<string, mixed> $attributes Serialized settings or validated REST values.
	 * @param int                  $page Page requested by the caller.
	 * @return self
	 */
	public static function from_attributes( array $attributes, int $page = 1 ): self {
		$per_page       = $attributes['perPage'] ?? self::DEFAULT_PER_PAGE;
		$order_by       = $attributes['orderBy'] ?? 'date';
		$order          = $attributes['order'] ?? 'desc';
		$query_mode     = $attributes['queryMode'] ?? 'latest';
		$post_type      = $attributes['postType'] ?? 'post';
		$taxonomy       = $attributes['taxonomy'] ?? '';
		$terms          = $attributes['termIds'] ?? array();
		$search         = $attributes['search'] ?? '';
		$excerpt_length = $attributes['excerptLength'] ?? self::DEFAULT_EXCERPT;

		return new self(
			is_int( $per_page ) ? min( self::MAX_PER_PAGE, max( 1, $per_page ) ) : self::DEFAULT_PER_PAGE,
			in_array( $order_by, self::ORDER_FIELDS, true ) ? $order_by : 'date',
			in_array( $order, self::DIRECTIONS, true ) ? $order : 'desc',
			min( self::MAX_PAGE, max( 1, $page ) ),
			is_string( $post_type ) && preg_match( '/\A[a-z0-9_-]{0,20}\z/', $post_type ) ? $post_type : '!',
			is_string( $taxonomy ) && preg_match( '/\A[a-z0-9_-]{0,32}\z/', $taxonomy ) ? $taxonomy : '!',
			is_array( $terms ) ? self::normalize_ids( $terms ) : array(),
			in_array( $query_mode, self::MODES, true ) ? $query_mode : 'latest',
			is_string( $search ) ? self::normalize_search( $search ) : '',
			is_int( $excerpt_length ) ? min( self::MAX_EXCERPT, max( 0, $excerpt_length ) ) : self::DEFAULT_EXCERPT
		);
	}

	/**
	 * Bound well-formed text by Unicode code points without requiring mbstring.
	 *
	 * @param string $value Query text.
	 * @return string
	 */
	public static function normalize_search( string $value ): string {
		if ( ! preg_match( '/\A.{0,' . self::MAX_SEARCH . '}/us', $value, $match ) ) {
			return '';
		}
		return trim( (string) preg_replace( '/[\x00-\x20\x7f]+/', ' ', $match[0] ) );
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
