/**
 * # Sky/Source/Workbench/BrowserProxy/Services/Proxy.ts: empty placeholder for the BrowserProxy services proxy layer.
 *
 * ## Contract
 *
 * - Default-exports `{}`; loading the module installs no proxy and defines no global.
 * - The `try` body contains no statements and `catch` binds `error` without reading it, so the module cannot throw.
 *
 * ## Limits
 *
 * - Does not intercept `window.vscode` calls and does not forward anything to Mountain; no IPC is performed.
 */

try {
} catch (error: unknown) {}

export default {};
