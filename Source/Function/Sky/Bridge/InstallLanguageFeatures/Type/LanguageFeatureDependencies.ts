/**
 * # Sky/Source/Function/Sky/Bridge/InstallLanguageFeatures/Type/LanguageFeatureDependencies.ts: install-time dependencies supplied by the Sky bridge installer.
 *
 * @module Bridge/InstallLanguageFeatures/Type/LanguageFeatureDependencies
 */

/** Install-time dependencies supplied by the Sky bridge installer. */
export default interface LanguageFeatureDependencies {
	GetServices: () => Record<string, unknown> | null;

	Invoke: (cmd: string, args?: Record<string, unknown>) => Promise<unknown>;

	RegisterCleanup?: (Cleanup: () => void) => void;
}
