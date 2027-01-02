/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorOperations/Function/DataChannel/AttachDataChannelServices.ts: attaches the data-channel and link-presentation relays once the services are exposed.
 *
 * @module Bridge/InstallEditorOperations/Function/DataChannel/AttachDataChannelServices
 */

import { CelServiceKey, ReadCelService } from "../../../Services.Registry.js";
import type EditorOperationsRuntime from "../../Type/EditorOperationsRuntime.js";
import DispatchEditorDOM from "../Bridge/DispatchEditorDOM.js";
import NotifyCocoon from "../Bridge/NotifyCocoon.js";

/** Attaches the data-channel and link-presentation relays once services exist. */
export default (Runtime: EditorOperationsRuntime): void => {
	const { GetServices } = Runtime.Dependencies;

	if (Runtime.DataChannelAttached) return;

	const Services = GetServices() as any;

	const DataChannelService =
		ReadCelService<any>(CelServiceKey.DataChannelService, Services) ??
		ReadCelService<any>(CelServiceKey.DataChannel, Services);

	const LinkPresentationService =
		ReadCelService<any>(
			CelServiceKey.LinkPresentationService,

			Services,
		) ?? ReadCelService<any>(CelServiceKey.LinkPresentation, Services);

	if (!DataChannelService && !LinkPresentationService) return;

	Runtime.DataChannelAttached = true;

	try {
		DataChannelService?.onDidSendData?.((Event: any) => {
			NotifyCocoon(Runtime, "ExtHostDataChannels$onDidReceiveData", {
				channelId: Event?.channelId ?? Event?.channel,
				data: Event?.data,
			});

			DispatchEditorDOM("cel:data-channel:received", Event);
		});
	} catch {
		/* onDidSendData not available */
	}

	try {
		const PublishRules = (): void => {
			const Rules = (
				LinkPresentationService?.linkPresentationRules ?? []
			).map((Rule: any) => ({
				flags: Rule?.uriPattern?.flags ?? Rule?.flags ?? "",
				id: Rule?.id,
				kind: Rule?.kind,
				source: Rule?.uriPattern?.source ?? Rule?.source ?? "",
			}));

			NotifyCocoon(
				Runtime,

				"ExtHostDataChannels$acceptLinkPresentationRules",

				{ rules: Rules },
			);
		};

		PublishRules();

		LinkPresentationService?.onDidChangeLinkPresentationRules?.(
			PublishRules,
		);
	} catch {
		/* link presentation rules not available */
	}
};
