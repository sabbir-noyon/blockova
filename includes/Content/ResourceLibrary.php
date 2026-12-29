<?php
/**
 * Resource Library configuration and initial view state.
 *
 * @package Blockova
 */

namespace Blockova\Content;

use Blockova\Http\ResourceDescriptor;
use Blockova\Http\ResourceFeed;
use WP_Term;

/** Resolve one public Resource Library render without persisting visitor state. */
final class ResourceLibrary {

	public const STORE = 'blockova/resource-library';

	/**
	 * Normalize presentation and retain only display settings used by the view.
	 *
	 * @param array<string,mixed> $attributes Block attributes.
	 * @return array<string,bool>
	 */
	public static function display( array $attributes ): array {
		$display = array();
		foreach ( array( 'Search', 'Filters', 'Pagination', 'Image', 'Title', 'Date', 'Excerpt', 'Link' ) as $suffix ) {
			$key             = 'show' . $suffix;
			$display[ $key ] = false !== ( $attributes[ $key ] ?? true );
		}
		return $display;
	}

	/**
	 * Validate fixed scope before processing visitor input.
	 *
	 * @param array<string,mixed> $attributes Block attributes.
	 * @return ?array<string,mixed>
	 */
	public static function configuration( array $attributes ): ?array {
		$spec = QuerySpec::from_attributes( $attributes );
		if (
			! PublicContent::supports_type( $spec->post_type )
			|| ( '' !== $spec->taxonomy && ! PublicContent::supports_taxonomy( $spec->post_type, $spec->taxonomy ) )
		) {
			return null;
		}
		$terms = PublicContent::normalize_terms( $spec->post_type, $spec->taxonomy, $spec->term_ids );
		if ( ! empty( $attributes['termIds'] ) && ! $terms ) {
			return null;
		}
		sort( $terms, SORT_NUMERIC );
		$configuration = array(
			'postType' => $spec->post_type,
			'taxonomy' => $spec->taxonomy,
			'termIds'  => $terms,
			'perPage'  => $spec->per_page,
			'orderBy'  => $spec->order_by,
			'order'    => $spec->order,
		);
		if ( QuerySpec::DEFAULT_EXCERPT !== $spec->excerpt_length ) {
			$configuration['excerptLength'] = $spec->excerpt_length;
		}
		return $configuration;
	}

	/**
	 * Use the configured category only if it remains in the permitted scope.
	 *
	 * @param array<string,mixed> $configuration Fixed query.
	 * @param mixed               $value Saved term value.
	 * @return int
	 */
	public static function initial_term( array $configuration, mixed $value ): int {
		if ( ! is_int( $value ) || $value < 1 ) {
			return 0;
		}
		$terms = $configuration['termIds'];
		if ( $terms ) {
			return in_array( $value, $terms, true ) ? $value : 0;
		}
		return array( $value ) === PublicContent::normalize_terms( $configuration['postType'], $configuration['taxonomy'], array( $value ) ) ? $value : 0;
	}

	/**
	 * Get a bounded plain-text display label.
	 *
	 * @param mixed $value Saved custom text.
	 * @return string
	 */
	public static function label( mixed $value ): string {
		return is_string( $value ) ? ResourceRequest::search( $value ) : '';
	}

	/**
	 * Build editor-safe static card data for an auxiliary render.
	 *
	 * @param array<string,mixed> $configuration Fixed query.
	 * @param int                 $initial Initial term.
	 * @return list<array<string,mixed>>
	 */
	public static function cards( array $configuration, int $initial ): array {
		if ( 0 < $initial ) {
			$configuration['termIds'] = array( $initial );
		}
		return PublicContent::query( QuerySpec::from_attributes( $configuration ) );
	}

	/**
	 * Get bounded taxonomy options and keep current/initial choices visible.
	 *
	 * @param array<string,mixed> $configuration Fixed query.
	 * @param int                 $initial Configured default term.
	 * @param int                 $current Current visitor term.
	 * @return array<int,string>
	 */
	public static function terms( array $configuration, int $initial, int $current ): array {
		$taxonomy = $configuration['taxonomy'];
		if ( '' === $taxonomy ) {
			return array();
		}
		$args  = array(
			'taxonomy'     => $taxonomy,
			'hide_empty'   => false,
			'orderby'      => 'name',
			'number'       => QuerySpec::MAX_PER_PAGE,
			'hierarchical' => false,
		);
		$terms = get_terms( $args + array( 'include' => $configuration['termIds'] ) );
		if ( is_wp_error( $terms ) ) {
			return array();
		}
		$included = wp_list_pluck( $terms, 'term_id' );
		$missing  = array_diff( array_unique( array_filter( array( $initial, $current ) ) ), $included );
		if ( $missing ) {
			$selected = get_terms( $args + array( 'include' => $missing ) );
			if ( ! is_wp_error( $selected ) ) {
				$terms = array_merge( $selected, $terms );
			}
		}
		$options = array();
		foreach ( array_slice( $terms, 0, QuerySpec::MAX_PER_PAGE ) as $term ) {
			if ( $term instanceof WP_Term ) {
				$options[ $term->term_id ] = wp_specialchars_decode( wp_strip_all_tags( $term->name ), ENT_QUOTES );
			}
		}
		return $options;
	}

	/**
	 * Produce hydrated context and real server-rendered results from one query.
	 *
	 * @param ResourceRequest     $request Scoped native request state.
	 * @param array<string,mixed> $configuration Fixed query.
	 * @param array<string,bool>  $display Visible controls and card fields.
	 * @param int                 $initial Valid initial term.
	 * @param string              $descriptor Server-issued public descriptor.
	 * @return array<string,mixed>
	 */
	public static function context( ResourceRequest $request, array $configuration, array $display, int $initial, string $descriptor ): array {
		$search = $display['showSearch'] ? ( $request->get( 'search' ) ?? '' ) : '';
		$term   = $display['showFilters'] && '' !== $configuration['taxonomy'] ? (int) ( $request->get( 'term' ) ?? $initial ) : $initial;
		$page   = $display['showPagination'] ? (int) ( $request->get( 'page' ) ?? 1 ) : 1;
		$result = ResourceFeed::page( $configuration, $term, $search, $page );
		if ( is_wp_error( $result ) ) {
			$term   = $initial;
			$result = ResourceFeed::page( $configuration, $term, $search, 1 );
		}
		if ( is_wp_error( $result ) ) {
			$result = array(
				'items'           => array(),
				'page'            => 1,
				'total'           => 0,
				'totalPages'      => 0,
				'accessibleTotal' => 0,
			);
		}
		if ( ! $display['showPagination'] ) {
			$result['accessibleTotal'] = min( $result['total'], $configuration['perPage'] );
			$result['totalPages']      = min( 1, $result['totalPages'] );
		}
		$messages = array(
			/* translators: %s: Number of resources matching the search and filters. */
			'count'  => __( 'Matching resources: %s', 'blockova' ),
			/* translators: %s: Number of resources accessible within the pagination limit. */
			'capped' => __( 'Accessible resources: %s', 'blockova' ),
			/* translators: %s: Page number. */
			'page'   => __( 'Page %s', 'blockova' ),
		);
		$state    = array(
			'search' => $search,
			'term'   => (string) $term,
		);
		$pages    = $display['showPagination'] ? self::pages( $request, $state, $result['page'], $result['totalPages'], $messages['page'] ) : array();
		return $result + $display + $state + array(
			'endpoint'      => sanitize_url( rest_url( 'blockova/v1/resources' ), array( 'http', 'https' ) ),
			'descriptor'    => $descriptor,
			'appliedSearch' => $search,
			'initialTerm'   => (string) $initial,
			'perPage'       => $configuration['perPage'],
			'pages'         => $pages,
			'hasPages'      => ! empty( $pages ),
			'empty'         => ! $result['items'],
			'countText'     => sprintf( $messages['count'], number_format_i18n( $result['total'] ) ),
			'cappedText'    => $result['accessibleTotal'] < $result['total']
				? sprintf( $messages['capped'], number_format_i18n( $result['accessibleTotal'] ) ) : '',
			'messages'      => $messages,
			'loading'       => false,
			'error'         => false,
			'stale'         => false,
			'ready'         => false,
			'canRetry'      => false,
			'nameSearch'    => $request->prefix . '_search',
			'nameTerm'      => $request->prefix . '_term',
			'namePage'      => $request->prefix . '_page',
			'nameRefresh'   => $request->prefix . '_refresh',
			'fallbackUrl'   => $request->url(),
			'resetUrl'      => $request->url(),
			'recoveryUrl'   => $request->url(
				$state + array(
					'page'    => (string) $result['page'],
					'refresh' => '1',
				)
			),
		);
	}

	/**
	 * Allocate links only for the first/last and five nearest page numbers.
	 *
	 * @param ResourceRequest      $request Scoped public query names.
	 * @param array<string,string> $state The active resource search and term.
	 * @param int                  $current Effective result page.
	 * @param int                  $total Available page count.
	 * @param string               $label Translated page label pattern.
	 * @return list<array<string,mixed>>
	 */
	private static function pages( ResourceRequest $request, array $state, int $current, int $total, string $label ): array {
		if ( $total < 2 ) {
			return array();
		}
		$numbers = array_unique( array_merge( array( 1, $total ), range( max( 1, $current - 2 ), min( $total, $current + 2 ) ) ) );
		sort( $numbers, SORT_NUMERIC );
		$pages = array();
		foreach ( $numbers as $number ) {
			$display = number_format_i18n( $number );
			$pages[] = array(
				'number'      => $number,
				'label'       => $display,
				'ariaLabel'   => sprintf( $label, $display ),
				'ariaCurrent' => $number === $current ? 'page' : null,
				'current'     => $number === $current,
				'url'         => $request->url( $state + array( 'page' => (string) $number ) ),
			);
		}
		return $pages;
	}

	/**
	 * Return a public descriptor for this already normalized source.
	 *
	 * @param array<string,mixed> $configuration Fixed query.
	 * @return ?string
	 */
	public static function descriptor( array $configuration ): ?string {
		$descriptor = ResourceDescriptor::issue( $configuration );
		return is_string( $descriptor ) ? $descriptor : null;
	}
}
