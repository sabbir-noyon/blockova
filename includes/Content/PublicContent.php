<?php
/**
 * Query and project publicly viewable WordPress content.
 *
 * @package Blockova
 */

namespace Blockova\Content;

use WP_Post;
use WP_Query;

/** Public-content policy shared by server rendering and editor previews. */
final class PublicContent {

	/**
	 * Check the public source policy for a registered post type.
	 *
	 * @param string $name Registered post type name.
	 * @return bool
	 */
	public static function supports_type( string $name ): bool {
		$type = get_post_type_object( $name );
		return 'attachment' !== $name && $type && $type->public && $type->publicly_queryable && $type->show_in_rest
			&& ( ! $type->_builtin || in_array( $name, array( 'post', 'page' ), true ) );
	}

	/**
	 * Return names of eligible registered content types.
	 *
	 * @return list<string>
	 */
	public static function types(): array {
		return array_values( array_filter( get_post_types( array( 'public' => true ) ), self::supports_type( ... ) ) );
	}

	/**
	 * Check that a public taxonomy is associated with an eligible content source.
	 *
	 * @param string $type Content type name.
	 * @param string $taxonomy Registered taxonomy name.
	 * @return bool
	 */
	public static function supports_taxonomy( string $type, string $taxonomy ): bool {
		$definition = get_taxonomy( $taxonomy );
		return self::supports_type( $type ) && $definition && $definition->public && is_object_in_taxonomy( $type, $taxonomy );
	}

	/**
	 * Validate and normalize terms for a public taxonomy associated with a source.
	 *
	 * @param string       $type Registered post type name.
	 * @param string       $taxonomy Registered taxonomy name.
	 * @param array<mixed> $term_ids Untrusted term identifiers.
	 * @return list<int>
	 */
	public static function normalize_terms( string $type, string $taxonomy, array $term_ids ): array {
		if ( ! self::supports_taxonomy( $type, $taxonomy ) ) {
			return array();
		}

		$ids = QuerySpec::normalize_ids( $term_ids );
		if ( ! $ids ) {
			return array();
		}

		$existing = get_terms(
			array(
				'taxonomy'   => $taxonomy,
				'include'    => $ids,
				'fields'     => 'ids',
				'hide_empty' => false,
			)
		);
		if ( is_wp_error( $existing ) ) {
			return array();
		}

		return array_values( array_intersect( $ids, $existing ) );
	}

	/**
	 * Query public content, with a deterministic contextual fallback.
	 *
	 * @param QuerySpec $spec Normalized query input.
	 * @param ?string   $type Explicit source override, otherwise the spec's source.
	 * @param int       $context_id Actual current post, if the caller has one.
	 * @return list<array<string, mixed>>
	 */
	public static function query( QuerySpec $spec, ?string $type = null, int $context_id = 0 ): array {
		$type = $type ?? $spec->post_type;
		if ( ! self::supports_type( $type ) ) {
			return array();
		}

		$types = array( $type );
		$args  = self::query_args( $spec, $types );
		if ( 'related' !== $spec->query_mode ) {
			$args = self::filter_args( $spec, $type, $args );
			return null !== $args ? self::cards( new WP_Query( $args ), $types, $spec ) : array();
		}

		if ( $context_id > 0 ) {
			// A single contextual exclusion keeps the requested result count without an offset or a refill query.
			$args['post__not_in'] = array( $context_id );
		}

		$taxonomy = '' !== $spec->taxonomy ? $spec->taxonomy : 'category';
		$terms    = self::related_terms( $type, $taxonomy, $spec->term_ids, $context_id );
		if ( $terms ) {
			$related = $args;
			// phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_tax_query -- One validated taxonomy and at most twelve direct terms.
			$related['tax_query'] = array( self::taxonomy_clause( $taxonomy, $terms ) );
			$items                = self::cards( new WP_Query( $related ), $types, $spec, $context_id );
			if ( $items ) {
				return $items;
			}
		}

		$args['orderby'] = array(
			'date' => 'DESC',
			'ID'   => 'DESC',
		);
		unset( $args['s'] );
		return self::cards( new WP_Query( $args ), $types, $spec, $context_id );
	}

	/**
	 * Get a bounded page and accurate counts for an eligible query.
	 *
	 * @param QuerySpec $spec Normalized query input. An empty source searches across eligible types.
	 * @param ?string   $type Explicit source override, otherwise the spec's source.
	 * @return array{items: list<array<string,mixed>>, page: int, total: int, totalPages: int, accessibleTotal: int}
	 */
	public static function page( QuerySpec $spec, ?string $type = null ): array {
		$type   = $type ?? $spec->post_type;
		$types  = '' === $type ? self::types() : array_values( array_filter( array( $type ), self::supports_type( ... ) ) );
		$result = array(
			'items'           => array(),
			'page'            => 1,
			'total'           => 0,
			'totalPages'      => 0,
			'accessibleTotal' => 0,
		);
		if ( ! $types ) {
			return $result;
		}
		$args = self::filter_args( $spec, $type, self::query_args( $spec, $types ) );
		if ( null === $args ) {
			return $result;
		}

		$args['no_found_rows'] = false;
		$actual_page           = $spec->page;
		$query                 = new WP_Query( $args );

		// Core skips its total calculation for empty offset windows. The first page supplies the actual count.
		if ( 1 < $actual_page && ! $query->posts ) {
			$args['paged'] = 1;
			$query         = new WP_Query( $args );
			$actual_page   = 1;
		}

		$total       = max( 0, (int) $query->found_posts );
		$total_pages = $total ? min( QuerySpec::MAX_PAGE, 1 + intdiv( $total - 1, $spec->per_page ) ) : 0;
		$wanted_page = max( 1, min( $spec->page, $total_pages ) );

		if ( $wanted_page !== $actual_page ) {
			$args['paged']         = $wanted_page;
			$args['no_found_rows'] = true;
			$query                 = new WP_Query( $args );
		}

		return array(
			'items'           => self::cards( $query, $types, $spec ),
			'page'            => $wanted_page,
			'total'           => $total,
			'totalPages'      => $total_pages,
			'accessibleTotal' => min( $total, $spec->per_page * QuerySpec::MAX_PAGE ),
		);
	}

	/**
	 * Revalidate and bulk-resolve saved IDs in the editor's chosen order.
	 *
	 * @param array<mixed> $ids Saved positive content IDs.
	 * @param int          $excerpt_length Maximum excerpt word count.
	 * @return list<array<string, mixed>>
	 */
	public static function collection( array $ids, int $excerpt_length = QuerySpec::DEFAULT_EXCERPT ): array {
		$ids   = QuerySpec::normalize_ids( $ids );
		$types = self::types();
		if ( ! $ids || ! $types ) {
			return array();
		}

		$spec             = QuerySpec::from_attributes(
			array(
				'perPage'       => count( $ids ),
				'excerptLength' => $excerpt_length,
			)
		);
		$args             = self::query_args( $spec, $types );
		$args['post__in'] = $ids;
		$args['orderby']  = 'post__in';
		$items            = self::cards( new WP_Query( $args ), $types, $spec );
		$indexed          = array_column( $items, null, 'id' );
		$ordered          = array();
		foreach ( $ids as $id ) {
			if ( isset( $indexed[ $id ] ) ) {
				$ordered[] = $indexed[ $id ];
			}
		}
		return $ordered;
	}

	/**
	 * Build shared core query arguments with explicit access and ordering bounds.
	 *
	 * @param QuerySpec     $spec Normalized query input.
	 * @param array<string> $types Eligible query sources.
	 * @return array<string,mixed>
	 */
	private static function query_args( QuerySpec $spec, array $types ): array {
		$direction = strtoupper( $spec->order );
		return array(
			'post_type'              => $types,
			'post_status'            => 'publish',
			'has_password'           => false,
			'posts_per_page'         => $spec->per_page,
			'paged'                  => $spec->page,
			's'                      => sanitize_text_field( $spec->search ),
			'orderby'                => array(
				$spec->order_by => $direction,
				'ID'            => $direction,
			),
			'ignore_sticky_posts'    => true,
			'no_found_rows'          => true,
			// Keep the same SQL clause policy across editor, frontend and public resource requests.
			'suppress_filters'       => true,
			// Prime terms together so category-based permalinks do not query per card.
			'update_post_term_cache' => true,
		);
	}

	/**
	 * Apply the configured term scope. A removed or unrelated selection cannot widen the query.
	 *
	 * @param QuerySpec           $spec Query configuration.
	 * @param string              $type Content source name.
	 * @param array<string,mixed> $args Core query arguments.
	 * @return array<string,mixed>|null
	 */
	private static function filter_args( QuerySpec $spec, string $type, array $args ): ?array {
		if ( ! $spec->term_ids ) {
			return $args;
		}
		$terms = self::normalize_terms( $type, $spec->taxonomy, $spec->term_ids );
		if ( ! $terms ) {
			return null;
		}
		// phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_tax_query -- One validated taxonomy and at most twelve direct terms.
		$args['tax_query'] = array( self::taxonomy_clause( $spec->taxonomy, $terms ) );
		return $args;
	}

	/**
	 * Resolve shared direct terms without repurposing hidden post relationships.
	 *
	 * @param string     $type Target source name.
	 * @param string     $taxonomy Taxonomy name.
	 * @param array<int> $selected Configured term scope, if any.
	 * @param int        $context_id Current post ID.
	 * @return list<int>
	 */
	private static function related_terms( string $type, string $taxonomy, array $selected, int $context_id ): array {
		if ( $context_id < 1 || ! self::supports_taxonomy( $type, $taxonomy ) ) {
			return array();
		}
		$context = get_post( $context_id );
		if ( ! $context || ! self::is_public_post( $context ) || ! self::supports_taxonomy( $context->post_type, $taxonomy ) ) {
			return array();
		}
		$terms = wp_get_object_terms(
			$context_id,
			$taxonomy,
			array(
				'fields'       => 'ids',
				'orderby'      => 'term_id',
				'order'        => 'ASC',
				'number'       => 12,
				'include'      => $selected,
				'hierarchical' => false,
			)
		);
		return is_wp_error( $terms ) ? array() : QuerySpec::normalize_ids( $terms );
	}

	/**
	 * Build a native direct-term query from validated IDs.
	 *
	 * @param string     $taxonomy Associated taxonomy.
	 * @param array<int> $terms Eligible term IDs.
	 * @return array<string,mixed>
	 */
	private static function taxonomy_clause( string $taxonomy, array $terms ): array {
		return array(
			'taxonomy'         => $taxonomy,
			'field'            => 'term_id',
			'terms'            => $terms,
			'include_children' => false,
		);
	}

	/**
	 * Revalidate final records before projecting public fields and prime their image dependencies in bulk.
	 *
	 * @param WP_Query      $query Bounded WordPress results.
	 * @param array<string> $types Eligible sources of this query.
	 * @param QuerySpec     $spec Query size and public presentation settings.
	 * @param int           $excluded_id Current contextual post that cannot be included.
	 * @return list<array<string,mixed>>
	 */
	private static function cards( WP_Query $query, array $types, QuerySpec $spec, int $excluded_id = 0 ): array {
		$posts = array();
		foreach ( $query->posts as $post ) {
			if ( $post instanceof WP_Post && (int) $post->ID !== $excluded_id && in_array( $post->post_type, $types, true ) && self::is_public_post( $post ) ) {
				$posts[] = $post;
				if ( count( $posts ) === $spec->per_page ) {
					break;
				}
			}
		}

		update_post_thumbnail_cache( $query );
		$parents = array();
		foreach ( $posts as $post ) {
			$id    = get_post_thumbnail_id( $post );
			$image = $id ? get_post( $id ) : null;
			if ( $image && $image->post_parent && $image->post_parent !== $post->ID ) {
				$parents[] = $image->post_parent;
			}
		}
		if ( $parents ) {
			_prime_post_caches( array_unique( $parents ), false, false );
		}

		return array_map( static fn( WP_Post $post ): array => self::card( $post, $spec->excerpt_length ), $posts );
	}

	/**
	 * Check stored visibility independently of the current user and password cookies.
	 *
	 * @param WP_Post $post Candidate record.
	 * @return bool
	 */
	public static function is_public_post( WP_Post $post ): bool {
		return 'publish' === $post->post_status && '' === $post->post_password && self::supports_type( $post->post_type );
	}

	/**
	 * Project only card fields suitable for editor and public frontend output.
	 *
	 * @param WP_Post $post Public post.
	 * @param int     $excerpt_length Maximum excerpt word count.
	 * @return array<string, mixed>
	 */
	private static function card( WP_Post $post, int $excerpt_length ): array {
		$title   = self::plain_text( $post->post_title );
		$summary = '' !== $post->post_excerpt ? $post->post_excerpt : $post->post_content;
		$time    = get_post_datetime( $post );

		return array(
			'id'       => (int) $post->ID,
			'title'    => '' !== $title ? $title : __( 'Untitled', 'blockova' ),
			'url'      => sanitize_url( (string) get_permalink( $post ), array( 'http', 'https' ) ),
			'excerpt'  => $excerpt_length ? wp_trim_words( self::plain_text( strip_shortcodes( $summary ) ), $excerpt_length, '…' ) : '',
			'date'     => $time ? (string) wp_date( get_option( 'date_format' ), $time->getTimestamp() ) : '',
			'dateTime' => $time ? $time->format( DATE_W3C ) : '',
			'image'    => self::image( $post ),
		);
	}

	/**
	 * Flatten stored markup and decode entities for plain text destinations.
	 *
	 * @param string $value Stored text or markup.
	 * @return string
	 */
	private static function plain_text( string $value ): string {
		return trim( wp_specialchars_decode( wp_strip_all_tags( $value, true ), ENT_QUOTES ) );
	}

	/**
	 * Build display image data without disclosing a non-public attachment record.
	 *
	 * @param WP_Post $post Public post.
	 * @return array<string, mixed>|null
	 */
	private static function image( WP_Post $post ): ?array {
		$id = get_post_thumbnail_id( $post );
		if ( ! $id ) {
			return null;
		}

		$attachment = get_post( $id );
		if ( ! $attachment || 'attachment' !== $attachment->post_type || '' !== $attachment->post_password || 'publish' !== get_post_status( $attachment ) ) {
			return null;
		}

		if ( $attachment->post_parent && $post->ID !== $attachment->post_parent ) {
			$parent = get_post( $attachment->post_parent );
			if ( ! $parent || 'publish' !== $parent->post_status || '' !== $parent->post_password || ! is_post_type_viewable( $parent->post_type ) ) {
				return null;
			}
		}

		$size   = 'medium_large';
		$source = wp_get_attachment_image_src( $id, $size );
		$url    = $source ? sanitize_url( $source[0], array( 'http', 'https' ) ) : '';
		if ( ! $url ) {
			return null;
		}

		return array(
			'src'    => $url,
			'srcSet' => (string) wp_get_attachment_image_srcset( $id, $size ),
			'sizes'  => (string) wp_get_attachment_image_sizes( $id, $size ),
			'width'  => (int) $source[1],
			'height' => (int) $source[2],
			'alt'    => self::plain_text( (string) get_post_meta( $id, '_wp_attachment_image_alt', true ) ),
		);
	}
}
