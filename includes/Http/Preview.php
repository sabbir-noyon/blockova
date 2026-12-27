<?php
/**
 * Read-only editorial routes for Query Grid and Content Collection.
 *
 * @package Blockova
 */

namespace Blockova\Http;

use Blockova\Content\PublicContent;
use Blockova\Content\QuerySpec;
use WP_Error;
use WP_REST_Request;
use WP_REST_Response;
use WP_REST_Server;

/** Supply editors with bounded options and the public card DTO. */
final class Preview {

	/** Register on rest_api_init. */
	public static function register(): void {
		self::register_route(
			'/query-grid-preview',
			self::get_grid( ... ),
			array(
				'perPage'       => RouteInput::integer( 1, QuerySpec::MAX_PER_PAGE ) + array( 'default' => QuerySpec::DEFAULT_PER_PAGE ),
				'orderBy'       => RouteInput::choice( QuerySpec::ORDER_FIELDS, 'date' ),
				'order'         => RouteInput::choice( QuerySpec::DIRECTIONS, 'desc' ),
				'postType'      => RouteInput::slug( 'post' ),
				'taxonomy'      => RouteInput::slug(),
				'termIds'       => RouteInput::ids(),
				'queryMode'     => RouteInput::choice( array( 'latest', 'related' ), 'latest' ),
				'contextId'     => RouteInput::integer( 0, PHP_INT_MAX ) + array( 'default' => 0 ),
				'excerptLength' => RouteInput::integer( 0, QuerySpec::MAX_EXCERPT ) + array( 'default' => 24 ),
			)
		);
		self::register_route(
			'/editor-options',
			self::get_options( ... ),
			array(
				'postType' => RouteInput::slug( 'post' ),
				'taxonomy' => RouteInput::slug(),
				'termIds'  => RouteInput::ids(),
				'search'   => RouteInput::search(),
			)
		);
		self::register_route(
			'/content-search',
			self::search( ... ),
			array(
				'postType' => RouteInput::slug(),
				'search'   => RouteInput::search(),
				'page'     => RouteInput::integer( 1, QuerySpec::MAX_PAGE ) + array( 'default' => 1 ),
			)
		);
		self::register_route( '/collection-preview', self::get_selection( ... ), array( 'selectedIds' => RouteInput::ids() ) );
		ResourceFeed::register();
	}

	/**
	 * All editor routes share one permission boundary.
	 *
	 * @param string               $route Route path.
	 * @param callable             $callback Read handler.
	 * @param array<string, mixed> $args Runtime validation schema.
	 */
	private static function register_route( string $route, callable $callback, array $args ): void {
		register_rest_route(
			'blockova/v1',
			$route,
			array(
				'methods'             => WP_REST_Server::READABLE,
				'callback'            => $callback,
				'permission_callback' => self::can_preview( ... ),
				'args'                => $args,
			)
		);
	}

	/**
	 * Allow users who can edit a post, page or site template.
	 *
	 * @return bool
	 */
	public static function can_preview(): bool {
		return current_user_can( 'edit_posts' ) || current_user_can( 'edit_pages' ) || current_user_can( 'edit_theme_options' );
	}

	/**
	 * Preview the grid using the same public policy as server rendering.
	 *
	 * @param WP_REST_Request $request Validated editor request.
	 * @return WP_REST_Response|WP_Error
	 */
	public static function get_grid( WP_REST_Request $request ): WP_REST_Response|WP_Error {
		$type     = $request['postType'];
		$taxonomy = $request['taxonomy'];
		$terms    = QuerySpec::normalize_ids( $request['termIds'] );
		if (
			! PublicContent::supports_type( $type )
			|| ( '' !== $taxonomy && ! PublicContent::supports_taxonomy( $type, $taxonomy ) )
			|| ( $terms && PublicContent::normalize_terms( $type, $taxonomy, $terms ) !== $terms )
		) {
			return self::invalid_source();
		}

		$settings = array(
			'perPage'       => $request['perPage'],
			'orderBy'       => $request['orderBy'],
			'order'         => $request['order'],
			'postType'      => $type,
			'taxonomy'      => $taxonomy,
			'termIds'       => $terms,
			'queryMode'     => $request['queryMode'],
			'excerptLength' => $request['excerptLength'],
		);
		$spec     = QuerySpec::from_attributes( $settings );
		return self::response( array( 'items' => PublicContent::query( $spec, null, $request['contextId'] ) ) );
	}

	/**
	 * Return eligible content sources, associated taxonomies and one term result set.
	 *
	 * @param WP_REST_Request $request Validated editor request.
	 * @return WP_REST_Response|WP_Error
	 */
	public static function get_options( WP_REST_Request $request ): WP_REST_Response|WP_Error {
		$type     = $request['postType'];
		$taxonomy = $request['taxonomy'];
		if ( ! PublicContent::supports_type( $type ) || ( '' !== $taxonomy && ! PublicContent::supports_taxonomy( $type, $taxonomy ) ) ) {
			return self::invalid_source();
		}
		$options = array(
			'postTypes'  => array(),
			'taxonomies' => array(),
			'terms'      => array(),
		);
		foreach ( get_post_types( array( 'public' => true ), 'objects' ) as $source ) {
			if ( PublicContent::supports_type( $source->name ) ) {
				$options['postTypes'][] = self::option( $source->name, $source->label );
			}
		}
		foreach ( get_object_taxonomies( $type, 'objects' ) as $definition ) {
			if ( PublicContent::supports_taxonomy( $type, $definition->name ) ) {
				$options['taxonomies'][] = self::option( $definition->name, $definition->label );
			}
		}
		if ( '' !== $taxonomy ) {
			$terms = self::term_options( $taxonomy, $request['search'], $request['termIds'] );
			if ( is_wp_error( $terms ) ) {
				return $terms;
			}
			$options['terms'] = $terms;
		}

		return self::response( $options );
	}

	/**
	 * Search at most one page of public content across eligible sources.
	 *
	 * @param WP_REST_Request $request Validated editor request.
	 * @return WP_REST_Response|WP_Error
	 */
	public static function search( WP_REST_Request $request ): WP_REST_Response|WP_Error {
		$type = $request['postType'];
		if ( '' !== $type && ! PublicContent::supports_type( $type ) ) {
			return self::invalid_source();
		}

		$spec = QuerySpec::from_attributes(
			array(
				'postType' => $type,
				'search'   => $request['search'],
				'perPage'  => QuerySpec::MAX_PER_PAGE,
			),
			$request['page']
		);
		return self::response( PublicContent::page( $spec ) );
	}

	/**
	 * Resolve saved selection IDs in order without supplying unavailable records.
	 *
	 * @param WP_REST_Request $request Validated editor request.
	 * @return WP_REST_Response
	 */
	public static function get_selection( WP_REST_Request $request ): WP_REST_Response {
		return self::response( array( 'items' => PublicContent::collection( $request['selectedIds'] ) ) );
	}

	/**
	 * Supply bounded term results and any still valid selected terms.
	 *
	 * @param string     $taxonomy Supported taxonomy.
	 * @param string     $search Bounded search text.
	 * @param array<int> $ids Selected term IDs.
	 * @return list<array<string, string>>|WP_Error
	 */
	private static function term_options( string $taxonomy, string $search, array $ids ): array|WP_Error {
		$args  = array(
			'taxonomy'   => $taxonomy,
			'number'     => QuerySpec::MAX_PER_PAGE,
			'hide_empty' => false,
			'orderby'    => 'name',
		);
		$terms = get_terms( $args + array( 'search' => sanitize_text_field( $search ) ) );
		$picks = $ids ? get_terms( $args + array( 'include' => $ids ) ) : array();
		if ( is_wp_error( $terms ) || is_wp_error( $picks ) ) {
			return new WP_Error(
				'blockova_terms_unavailable',
				__( 'Terms could not be loaded. Try again.', 'blockova' ),
				array( 'status' => 503 )
			);
		}
		$options = array();
		foreach ( array_merge( $terms, $picks ) as $term ) {
			$options[ $term->term_id ] = self::option( (string) $term->term_id, $term->name );
		}
		return array_values( $options );
	}

	/**
	 * Project a plain option label.
	 *
	 * @param string $value Identifier.
	 * @param string $label Display name.
	 * @return array{value: string, label: string}
	 */
	private static function option( string $value, string $label ): array {
		return array(
			'value' => $value,
			'label' => wp_specialchars_decode( wp_strip_all_tags( $label ), ENT_QUOTES ),
		);
	}

	/**
	 * Return editor data without a reusable HTTP cache entry.
	 *
	 * @param array<string, mixed> $data Public response data.
	 * @return WP_REST_Response
	 */
	private static function response( array $data ): WP_REST_Response {
		$response = new WP_REST_Response( $data );
		$response->header( 'Cache-Control', 'private, no-store' );
		return $response;
	}

	/**
	 * Reject unsupported sources without exposing internal objects.
	 *
	 * @return WP_Error
	 */
	private static function invalid_source(): WP_Error {
		return new WP_Error(
			'blockova_invalid_source',
			__( 'One or more content sources or terms are unavailable.', 'blockova' ),
			array( 'status' => 400 )
		);
	}
}
