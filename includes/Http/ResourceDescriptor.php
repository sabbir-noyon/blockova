<?php
/**
 * Signed public Resource Library query configuration.
 *
 * @package Blockova
 */

namespace Blockova\Http;

use Blockova\Content\PublicContent;
use Blockova\Content\QuerySpec;
use WP_Error;

/** Issues and verifies site-scoped public query configuration. */
final class ResourceDescriptor {

	public const MAX_LENGTH = 1024;

	/**
	 * Issue a descriptor from trusted server-side, public block configuration.
	 *
	 * @param array<string, mixed> $settings Public query configuration.
	 * @return string|WP_Error
	 */
	public static function issue( array $settings ): string|WP_Error {
		$claims = self::claims( $settings );
		if ( is_wp_error( $claims ) ) {
			return $claims;
		}

		$encoded = self::encode( $claims );
		return $encoded . '.' . self::sign( $encoded );
	}

	/**
	 * Verify a descriptor and revalidate its configuration against current site policy.
	 *
	 * @param string $token Public descriptor.
	 * @return array<string, mixed>|WP_Error
	 */
	public static function verify( string $token ): array|WP_Error {
		if ( strlen( $token ) > self::MAX_LENGTH || 1 !== preg_match( '/\A([a-zA-Z0-9_-]+)\.([a-f0-9]{64})\z/', $token, $matches ) ) {
			return self::invalid();
		}
		list( , $encoded, $signature ) = $matches;
		if ( ! hash_equals( self::sign( $encoded ), $signature ) ) {
			return self::invalid();
		}

		$json = base64_decode( strtr( $encoded, '-_', '+/' ), true ); // phpcs:ignore WordPress.PHP.DiscouragedPHPFunctions.obfuscation_base64_decode -- Decode verified URL transport data.
		if ( false === $json ) {
			return self::invalid();
		}
		$decoded = json_decode( $json, true, 6 );
		if ( ! is_array( $decoded ) || ! is_array( $decoded['query'] ?? null ) ) {
			return self::invalid();
		}

		$claims = self::claims( $decoded['query'] );
		if ( is_wp_error( $claims ) || self::encode( $claims ) !== $encoded ) {
			return self::invalid();
		}

		return $claims['query'];
	}

	/**
	 * Build a canonical claim set in fixed field order.
	 *
	 * @param array<string, mixed> $settings Public query configuration.
	 * @return array<string, mixed>|WP_Error
	 */
	private static function claims( array $settings ): array|WP_Error {
		$defaults           = array(
			'postType' => 'post',
			'taxonomy' => '',
			'termIds'  => array(),
			'perPage'  => QuerySpec::DEFAULT_PER_PAGE,
			'orderBy'  => 'date',
			'order'    => 'desc',
		);
		$has_excerpt_length = array_key_exists( 'excerptLength', $settings );
		if ( $has_excerpt_length ) {
			$defaults['excerptLength'] = QuerySpec::DEFAULT_EXCERPT;
		}
		if ( array_diff_key( $settings, $defaults ) ) {
			return self::invalid();
		}
		$query = array_replace( $defaults, $settings );
		if (
			! is_string( $query['postType'] )
			|| ! PublicContent::supports_type( $query['postType'] )
			|| ! is_string( $query['taxonomy'] )
			|| ! is_int( $query['perPage'] )
			|| $query['perPage'] < 1
			|| $query['perPage'] > QuerySpec::MAX_PER_PAGE
			|| ! in_array( $query['orderBy'], QuerySpec::ORDER_FIELDS, true )
			|| ! in_array( $query['order'], QuerySpec::DIRECTIONS, true )
			|| ( $has_excerpt_length && ( ! is_int( $query['excerptLength'] ) || $query['excerptLength'] < 0 || $query['excerptLength'] > QuerySpec::MAX_EXCERPT ) )
			|| ! is_array( $query['termIds'] )
			|| ! array_is_list( $query['termIds'] )
			|| count( $query['termIds'] ) > QuerySpec::MAX_PER_PAGE
		) {
			return self::invalid();
		}

		if ( '' === $query['taxonomy'] ) {
			if ( $query['termIds'] ) {
				return self::invalid();
			}
		} elseif (
			! PublicContent::supports_taxonomy( $query['postType'], $query['taxonomy'] )
			|| PublicContent::normalize_terms( $query['postType'], $query['taxonomy'], $query['termIds'] ) !== $query['termIds']
		) {
			return self::invalid();
		}
		sort( $query['termIds'], SORT_NUMERIC );

		return array(
			'version' => 1,
			'purpose' => 'resource-library',
			'site'    => get_current_blog_id(),
			'query'   => $query,
		);
	}

	/**
	 * Encode the canonical claims for URL transport.
	 *
	 * @param array<string, mixed> $claims Canonical claims.
	 * @return string
	 */
	private static function encode( array $claims ): string {
		return rtrim( strtr( base64_encode( (string) wp_json_encode( $claims ) ), '+/', '-_' ), '=' ); // phpcs:ignore WordPress.PHP.DiscouragedPHPFunctions.obfuscation_base64_encode -- Encode public JSON for URL transport.
	}

	/**
	 * Bind the descriptor to the release format and site's canonical home setting.
	 *
	 * @param string $encoded Encoded claims.
	 * @return string
	 */
	private static function sign( string $encoded ): string {
		$message = "blockova/resources/v1\n" . (string) get_option( 'home' ) . "\n" . $encoded;
		return hash_hmac( 'sha256', $message, wp_salt( 'auth' ) );
	}

	/**
	 * Describe a malformed, stale or unavailable configuration without echoing input.
	 *
	 * @return WP_Error
	 */
	private static function invalid(): WP_Error {
		return new WP_Error(
			'blockova_invalid_descriptor',
			__( 'This resource query is unavailable. Reload the page and try again.', 'blockova' ),
			array( 'status' => 400 )
		);
	}
}
