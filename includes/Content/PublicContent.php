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
		return 'attachment' !== $name && $type && $type->public && $type->publicly_queryable && $type->show_in_rest;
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
		$definition = get_taxonomy( $taxonomy );
		if ( ! self::supports_type( $type ) || ! $definition || ! $definition->public || ! is_object_in_taxonomy( $type, $taxonomy ) ) {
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
	 * Get bounded public cards for a vetted source.
	 *
	 * @param QuerySpec $spec Normalized query input.
	 * @param string    $type Trusted source selected by the caller. Query Grid uses posts.
	 * @return list<array<string, mixed>>
	 */
	public static function query( QuerySpec $spec, string $type = 'post' ): array {
		if ( ! self::supports_type( $type ) ) {
			return array();
		}

		$direction = strtoupper( $spec->order );
		$query     = new WP_Query(
			array(
				'post_type'              => $type,
				'post_status'            => 'publish',
				'has_password'           => false,
				'posts_per_page'         => $spec->per_page,
				'paged'                  => $spec->page,
				'orderby'                => array(
					$spec->order_by => $direction,
					'ID'            => $direction,
				),
				'ignore_sticky_posts'    => true,
				'no_found_rows'          => true,
				'update_post_term_cache' => false,
			)
		);
		$posts     = array();
		foreach ( $query->posts as $post ) {
			// Reapply the policy to final objects even if another extension altered the query.
			if ( $post instanceof WP_Post && $type === $post->post_type && self::is_public_post( $post ) ) {
				$posts[] = $post;
				if ( count( $posts ) === $spec->per_page ) {
					break;
				}
			}
		}

		update_post_thumbnail_cache( $query );
		return array_map( self::card( ... ), $posts );
	}

	/**
	 * Check stored visibility independently of the current user and password cookies.
	 *
	 * @param WP_Post $post Candidate record.
	 * @return bool
	 */
	private static function is_public_post( WP_Post $post ): bool {
		return 'publish' === $post->post_status && '' === $post->post_password && self::supports_type( $post->post_type );
	}

	/**
	 * Project only card fields suitable for editor and public frontend output.
	 *
	 * @param WP_Post $post Public post.
	 * @return array<string, mixed>
	 */
	private static function card( WP_Post $post ): array {
		$title   = self::plain_text( $post->post_title );
		$summary = '' !== $post->post_excerpt ? $post->post_excerpt : $post->post_content;
		$time    = get_post_datetime( $post );

		return array(
			'id'       => (int) $post->ID,
			'title'    => '' !== $title ? $title : __( 'Untitled', 'blockova' ),
			'url'      => sanitize_url( (string) get_permalink( $post ), array( 'http', 'https' ) ),
			'excerpt'  => wp_trim_words( self::plain_text( strip_shortcodes( $summary ) ), 24, '…' ),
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
