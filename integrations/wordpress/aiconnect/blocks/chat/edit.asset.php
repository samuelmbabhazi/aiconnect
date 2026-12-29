<?php
/**
 * The editor script's dependencies, which WordPress loads before it, and the version WordPress writes in its
 * address, which changes with each release of the plugin.
 *
 * @package AIConnect
 */

return array(
	'dependencies' => array( 'wp-blocks', 'wp-element', 'wp-block-editor', 'wp-components', 'wp-i18n' ),
	'version'      => AICONNECT_SCRIPTS_VERSION,
);
