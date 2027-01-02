/**
 * # Sky/Source/Function/Sky/Bridge/Function/InstallSkyBridge/Function/Replay/IncompleteSummary.ts: summarises the failed channels and installers for replay diagnostics.
 *
 * @module Bridge/Function/InstallSkyBridge/Function/Replay/IncompleteSummary
 */

import type SkyBridgeInstallSession from "../../Type/SkyBridgeInstallSession.js";

/** Summarises the failed channels and installers for replay diagnostics. */
const IncompleteSummary = (Session: SkyBridgeInstallSession): string =>
	`channels: ${Session.FailedChannels.join(", ") || "none"}; installers: ${Session.FailedInstallers.join(", ") || "none"}`;

export default IncompleteSummary;
