<?php
/**
 * Native URL state for one rendered Resource Library.
 *
 * @package Blockova
 */

namespace Blockova\Content;

/** Allocate stable document keys and preserve bounded query state. */
final class ResourceRequest {

	private const KEY = 'blockova_rl_[a-f0-9]{16}_[1-9][0-9]{0,4}';

	/**
	 * Occurrences per public document configuration.
	 *
	 * @var array<string, int>
	 */
	private static array $occurrences = array();

	/**
	 * Initialize one validated URL scope.
	 *
	 * @param string               $prefix Instance query-key prefix.
	 * @param string               $action Canonical local form action without a query string.
	 * @param array<string,string> $preserved Native route and independent filter fields.
	 * @param array<string,string> $current This instance's submitted values.
	 */
	private function __construct(
		public readonly string $prefix,
		public readonly string $action,
		public readonly array $preserved,
		private readonly array $current
	) {}

	/**
	 * Include document templates and main content, excluding auxiliary rendering.
	 *
	 * @return bool
	 */
	public static function is_document(): bool {
		return did_action( 'template_redirect' ) && ! doing_action( 'template_redirect' )
			&& ! is_admin() && ! wp_is_serving_rest_request() && ! wp_is_json_request()
			&& ! is_feed() && ! is_embed() && ! is_preview()
			&& ! doing_filter( 'the_excerpt' ) && ! doing_filter( 'get_the_excerpt' )
			&& ! doing_action( 'wp_head' ) && ! doing_action( 'wp_footer' );
	}

	/**
	 * Allocate an occurrence for this configuration and the canonical route.
	 *
	 * @param array<string,mixed> $identity Fixed query and presentation settings.
	 * @return self
	 */
	public static function for_block( array $identity ): self {
		list( $action, $native ) = self::route();
		ksort( $native );
		$fingerprint                       = substr( hash( 'sha256', (string) wp_json_encode( array( $action, $native, $identity ) ) ), 0, 16 );
		self::$occurrences[ $fingerprint ] = ( self::$occurrences[ $fingerprint ] ?? 0 ) + 1;
		$prefix                            = 'blockova_rl_' . $fingerprint . '_' . self::$occurrences[ $fingerprint ];
		$preserved                         = $native;
		$current                           = array();
		$sibling_fields                    = 0;

		// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Public, read-only GET state, validated field by field below.
		foreach ( $_GET as $name => $value ) {
			if ( ! is_string( $value ) ) {
				continue;
			}
			$value = wp_unslash( $value );
			if ( in_array( $name, array( 'lang', 'utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term' ), true ) ) {
				if ( strlen( $value ) <= QuerySpec::MAX_SEARCH_BYTES ) {
					$preserved[ $name ] = self::search( $value );
				}
				continue;
			}
			if ( ! preg_match( '/\A(' . self::KEY . ')_(search|term|page)\z/', $name, $match ) ) {
				continue;
			}
			$field = self::field( $match[2], $value );
			if ( null === $field ) {
				continue;
			}
			if ( $prefix === $match[1] ) {
				$current[ $match[2] ] = $field;
			} elseif ( $sibling_fields < 96 ) {
				$preserved[ $name ] = $field;
				++$sibling_fields;
			}
		}
		return new self( $prefix, $action, $preserved, $current );
	}

	/**
	 * Read one already normalized field.
	 *
	 * @param string $name Field suffix.
	 * @return ?string
	 */
	public function get( string $name ): ?string {
		return $this->current[ $name ] ?? null;
	}

	/**
	 * Build a local URL from canonical route and bounded fields.
	 *
	 * @param array<string,string> $own This instance's normalized fields keyed by suffix.
	 * @return string
	 */
	public function url( array $own = array() ): string {
		$args = $this->preserved;
		foreach ( $own as $name => $value ) {
			$args[ $this->prefix . '_' . $name ] = $value;
		}
		return $args ? add_query_arg( array_map( 'rawurlencode', $args ), $this->action ) : $this->action;
	}

	/**
	 * Request fresh rendering when recovering from a stale descriptor.
	 *
	 * @return void
	 */
	public static function prevent_cache(): void {
		// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- This optional public GET flag changes cache headers only.
		foreach ( $_GET as $name => $value ) {
			if ( '1' === $value && preg_match( '/\A' . self::KEY . '_refresh\z/', $name ) ) {
				nocache_headers();
				return;
			}
		}
	}

	/**
	 * Normalize an editable label or GET search as bounded single-line text.
	 *
	 * @param string $value Input text.
	 * @return string
	 */
	public static function search( string $value ): string {
		if ( strlen( $value ) > 4096 ) {
			return '';
		}
		return QuerySpec::normalize_search( sanitize_text_field( (string) preg_replace( '/\p{Cc}+/u', ' ', $value ) ) );
	}

	/**
	 * Normalize only supported visitor key types.
	 *
	 * @param string $name Field suffix.
	 * @param string $value Unslashed request value.
	 * @return ?string
	 */
	private static function field( string $name, string $value ): ?string {
		if ( 'search' === $name ) {
			return strlen( $value ) <= 4096 ? self::search( $value ) : null;
		}
		if ( ! preg_match( '/\A(?:0|[1-9][0-9]{0,18})\z/', $value ) ) {
			return null;
		}
		$number = filter_var( $value, FILTER_VALIDATE_INT );
		if ( false === $number ) {
			return null;
		}
		return 'page' === $name ? (string) max( 1, min( QuerySpec::MAX_PAGE, $number ) ) : (string) $number;
	}

	/**
	 * Derive the same-page action from WordPress, with an explicit route allowlist.
	 *
	 * @return array{string, array<string,string>}
	 */
	private static function route(): array {
		$home      = home_url( '/' );
		$canonical = is_singular() ? get_permalink( get_queried_object_id() ) : get_pagenum_link( max( 1, (int) get_query_var( 'paged' ) ), false );
		$canonical = is_string( $canonical ) && '' !== $canonical ? $canonical : $home;
		$parts     = wp_parse_url( $canonical );
		$origin    = wp_parse_url( $home );
		if (
			! is_array( $parts ) || ! is_array( $origin )
			|| ( $parts['host'] ?? '' ) !== ( $origin['host'] ?? '' )
			|| ( $parts['scheme'] ?? '' ) !== ( $origin['scheme'] ?? '' )
			|| ( $parts['port'] ?? 0 ) !== ( $origin['port'] ?? 0 )
			|| isset( $parts['user'] ) || isset( $parts['pass'] )
		) {
			return array( $home, array() );
		}
		$action  = preg_split( '/[?#]/', $canonical, 2 )[0];
		$raw     = array();
		$allowed = array();
		wp_parse_str( $parts['query'] ?? '', $raw );
		foreach ( array( 'p', 'page_id', 'cat', 'tag_id', 'author', 'm', 'year', 'monthnum', 'day', 'paged', 'page' ) as $name ) {
			if ( is_string( $raw[ $name ] ?? null ) && preg_match( '/\A[1-9][0-9]{0,9}\z/', $raw[ $name ] ) ) {
				$allowed[ $name ] = $raw[ $name ];
			}
		}
		foreach ( array( 'post_type', 'taxonomy', 'term', 'tag', 'author_name', 'name', 'pagename', 's' ) as $name ) {
			if ( is_string( $raw[ $name ] ?? null ) && strlen( $raw[ $name ] ) <= QuerySpec::MAX_SEARCH_BYTES ) {
				$allowed[ $name ] = self::search( $raw[ $name ] );
			}
		}
		if ( is_singular() && 1 < (int) get_query_var( 'page' ) ) {
			$allowed['page'] = (string) get_query_var( 'page' );
		}
		return array( $action, $allowed );
	}
}
