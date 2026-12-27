<?php
/**
 * Public read-only endpoint for signed Resource Library queries.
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

/** Resolve one public page within a server-issued query configuration. */
final class ResourceFeed {

	/** Register on rest_api_init. */
	public static function register(): void {
		register_rest_route(
			'blockova/v1',
			'/resources',
			array(
				'methods'             => WP_REST_Server::READABLE,
				'callback'            => self::get_page( ... ),
				'permission_callback' => '__return_true',
				'args'                => array(
					'descriptor' => array(
						'type'      => 'string',
						'maxLength' => ResourceDescriptor::MAX_LENGTH,
						'required'  => true,
					),
					'search'     => RouteInput::search(),
					'term'       => RouteInput::integer( 1, PHP_INT_MAX ),
					'page'       => RouteInput::integer( 1, QuerySpec::MAX_PAGE ) + array( 'default' => 1 ),
				),
			)
		);
	}

	/**
	 * Validate the descriptor and allow only its declared visitor parameters.
	 *
	 * @param WP_REST_Request $request Validated REST input.
	 * @return WP_REST_Response|WP_Error
	 */
	public static function get_page( WP_REST_Request $request ): WP_REST_Response|WP_Error {
		$allowed = array( 'descriptor', 'search', 'term', 'page', 'rest_route', '_locale' );
		if ( '' !== (string) $request->get_body() || array_diff( array_keys( $request->get_query_params() ), $allowed ) ) {
			return self::invalid_filter();
		}

		$configuration = ResourceDescriptor::verify( $request['descriptor'] );
		if ( is_wp_error( $configuration ) ) {
			return $configuration;
		}

		$term = $request['term'];
		if ( null !== $term ) {
			$type     = $configuration['postType'];
			$taxonomy = $configuration['taxonomy'];
			$terms    = $configuration['termIds'];
			if (
				( $terms && ! in_array( $term, $terms, true ) )
				|| array( $term ) !== PublicContent::normalize_terms( $type, $taxonomy, array( $term ) )
			) {
				return self::invalid_filter();
			}
			$configuration['termIds'] = array( $term );
		}

		$configuration['search'] = $request['search'];
		$spec                    = QuerySpec::from_attributes( $configuration, $request['page'] );
		$response                = new WP_REST_Response( PublicContent::page( $spec ) );
		$response->header( 'Cache-Control', 'no-store' );
		return $response;
	}

	/**
	 * Report invalid visitor filters without echoing the submitted data.
	 *
	 * @return WP_Error
	 */
	private static function invalid_filter(): WP_Error {
		return new WP_Error(
			'blockova_invalid_resource_filter',
			__( 'One or more resource filters are unavailable.', 'blockova' ),
			array( 'status' => 400 )
		);
	}
}
