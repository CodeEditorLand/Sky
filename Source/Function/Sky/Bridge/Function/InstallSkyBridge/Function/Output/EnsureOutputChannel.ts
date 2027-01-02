/**
 * # Sky/Source/Function/Sky/Bridge/Function/InstallSkyBridge/Function/Output/EnsureOutputChannel.ts: registers an output channel descriptor and materialises its live channel.
 *
 * @module Bridge/Function/InstallSkyBridge/Function/Output/EnsureOutputChannel
 */

import {
	CelServiceKey,
	ReadCelService,
} from "../../../../Services.Registry.js";
import SkyBridgeState from "../../Value/SkyBridgeState.js";
import GetServices from "../GetServices.js";

/**
 * Register `<ID>` with `IOutputChannelRegistry` (when exposed) so
 * `IOutputService.getChannel(<ID>)` materialises the live channel that
 * `sky://output/append` writes to. A missing registry leaves the in-memory
 * buffer as the only sink; the next call retries registration.
 */
const EnsureOutputChannel = (ID: string, Name?: string): void => {
	if (!ID) return;

	const Services = GetServices();

	const Registry = ReadCelService<any>(
		CelServiceKey.OutputChannelRegistry,
		Services,
	);

	if (
		Registry?.registerChannel &&
		!SkyBridgeState.RegisteredOutputChannels.has(ID)
	) {
		try {
			Registry.registerChannel({
				id: ID,

				label: Name ?? ID,

				log: false,
			});

			SkyBridgeState.RegisteredOutputChannels.add(ID);
		} catch {
			/* duplicate registration or a torn-down registry */
		}
	}

	try {
		ReadCelService<any>(CelServiceKey.Output, Services)?.getChannel?.(ID);
	} catch {
		/* output service may not be live yet */
	}
};

export default EnsureOutputChannel;
