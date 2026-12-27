<?php
/**
 * Bounded REST route parameter schemas.
 *
 * @package Blockova
 */

namespace Blockova\Http;

use Blockova\Content\QuerySpec;

/** Define the request formats shared by the read-only routes. */
final class RouteInput {

	/**
	 * Decimal integer request argument.
	 *
	 * @param int $minimum Minimum value.
	 * @param int $maximum Maximum value.
	 * @return array<string, mixed>
	 */
	public static function integer( int $minimum, int $maximum ): array {
		return array(
			'type'              => 'integer',
			'minimum'           => $minimum,
			'maximum'           => $maximum,
			'validate_callback' => static function ( mixed $value ) use ( $minimum, $maximum ): bool {
				return self::valid_integer( $value, $minimum, $maximum );
			},
		);
	}

	/**
	 * Validate canonical integers without accepting scientific notation or overflowing.
	 *
	 * @param mixed $value Proposed request value.
	 * @param int   $minimum Minimum value.
	 * @param int   $maximum Maximum value.
	 * @return bool
	 */
	private static function valid_integer( mixed $value, int $minimum, int $maximum ): bool {
		if ( is_int( $value ) ) {
			return $value >= $minimum && $value <= $maximum;
		}
		return is_string( $value )
			&& strlen( $value ) <= strlen( (string) $maximum )
			&& 1 === preg_match( '/\A(?:0|[1-9][0-9]*)\z/', $value )
			&& false !== filter_var(
				$value,
				FILTER_VALIDATE_INT,
				array(
					'options' => array(
						'min_range' => $minimum,
						'max_range' => $maximum,
					),
				)
			);
	}

	/**
	 * A bounded list of positive record or term IDs.
	 *
	 * @return array<string, mixed>
	 */
	public static function ids(): array {
		return array(
			'type'              => 'array',
			'items'             => array( 'type' => 'integer' ),
			'maxItems'          => QuerySpec::MAX_PER_PAGE,
			'default'           => array(),
			'validate_callback' => static function ( mixed $value ): bool {
				if ( ! is_array( $value ) || ! array_is_list( $value ) || count( $value ) > QuerySpec::MAX_PER_PAGE ) {
					return false;
				}
				foreach ( $value as $id ) {
					if ( ! self::valid_integer( $id, 1, PHP_INT_MAX ) ) {
						return false;
					}
				}
				return true;
			},
		);
	}

	/**
	 * Optional search text with explicit Unicode and byte bounds.
	 *
	 * @return array<string, mixed>
	 */
	public static function search(): array {
		return array(
			'type'              => 'string',
			'default'           => '',
			'validate_callback' => static function ( mixed $value ): bool {
				return is_string( $value )
					&& strlen( $value ) <= QuerySpec::MAX_SEARCH_BYTES
					&& 1 === preg_match( '/\A[^\p{Cc}]{0,' . QuerySpec::MAX_SEARCH . '}\z/u', $value );
			},
		);
	}

	/**
	 * A lower-case WordPress object name.
	 *
	 * @param string $initial Default name.
	 * @return array<string, mixed>
	 */
	public static function slug( string $initial = '' ): array {
		return array(
			'type'      => 'string',
			'maxLength' => 32,
			'pattern'   => '\A[a-z0-9_-]*\z',
			'default'   => $initial,
		);
	}

	/**
	 * A route enum with a default.
	 *
	 * @param array<string> $choices Allowed values.
	 * @param string        $initial Default value.
	 * @return array<string, mixed>
	 */
	public static function choice( array $choices, string $initial ): array {
		return array(
			'type'    => 'string',
			'enum'    => $choices,
			'default' => $initial,
		);
	}
}
