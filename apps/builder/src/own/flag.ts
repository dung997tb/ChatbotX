import "server-only"

/**
 * Returns whether clean-room own features are enabled in this runtime.
 * Reads `OWN_FEATURES_ENABLED` directly on the server; defaults to `false`.
 */
export function isOwnFeaturesEnabled(): boolean {
  return process.env.OWN_FEATURES_ENABLED === "true"
}
