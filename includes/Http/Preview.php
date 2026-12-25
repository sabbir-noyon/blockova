<?php
/**
 * Editor-only, read-only Query Grid preview.
 *
 * @package Blockova
 */

namespace Blockova\Http;

use Blockova\Content\PublicContent;
use Blockova\Content\QuerySpec;
use WP_REST_Request;
use WP_REST_Response;
use WP_REST_Server;

/** Register a strictly bounded preview of public content. */
final class Preview {

	/** Register on rest_api_init. */
	public static function register(): void {
		register_rest_route(
			'blockova/v1',
			'/query-grid-preview',
			array(
				'methods'             => WP_REST_Server::READABLE,
				'callback'            => self::get( ... ),
				'permission_callback' => self::can_preview( ... ),
				'args'                => array(
					'perPage' => array(
						'type'    => 'integer',
						'minimum' => 1,
						'maximum' => QuerySpec::MAX_PER_PAGE,
						'default' => QuerySpec::DEFAULT_PER_PAGE,
					),
					'orderBy' => array(
						'type'    => 'string',
						'enum'    => QuerySpec::ORDER_FIELDS,
						'default' => 'date',
					),
					'order'   => array(
						'type'    => 'string',
						'enum'    => QuerySpec::DIRECTIONS,
						'default' => 'desc',
					),
				),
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
	 * Supply only the public card DTO for the validated query settings.
	 *
	 * @param WP_REST_Request $request REST request with sanitized route arguments.
	 * @return WP_REST_Response
	 */
	public static function get( WP_REST_Request $request ): WP_REST_Response {
		$spec = QuerySpec::from_attributes(
			array(
				'perPage' => $request['perPage'],
				'orderBy' => $request['orderBy'],
				'order'   => $request['order'],
			)
		);

		$response = rest_ensure_response( array( 'items' => PublicContent::query( $spec ) ) );
		$response->header( 'Cache-Control', 'private, no-store' );
		return $response;
	}
}
