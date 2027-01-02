/**
 * # Sky/Source/Function/Sky/Bridge/InstallWebView/Function/Panel/HandleWebviewSetIconPath.ts: handles `sky://webview/setIconPath`: relays the DOM mirror and assigns the revived icon path.
 *
 * @module Bridge/InstallWebView/Function/Panel/HandleWebviewSetIconPath
 */

import { Relay } from "../../../Relay.js";

import { CelServiceKey, ReadCelService } from "../../../Services.Registry.js";

export default (Payload: any): void => {
	Relay("cel:webview:setIconPath", Payload);

	const Handle: string | number =
		Payload?.handle ?? Payload?.viewId ?? "";

	const RawIcon =
		Payload?.iconPath ?? Payload?.value ?? Payload?.icon ?? undefined;

	if (RawIcon == null) return;

	const Entry = (
		(globalThis as any).__CEL_WEBVIEW_VIEWS_BY_HANDLE__ as
			Map<string | number, any> | undefined
	)?.get(Handle);

	if (!Entry) return;

	try {
		const URI = ReadCelService<any>(CelServiceKey.URI);

		// The ext host sends serialized URIs (`{ scheme, path, ... }`);
		// `WebviewInput.iconPath` expects revived `URI` instances (or a
		// `ThemeIcon` with an `id`).
		const Icon =
			typeof RawIcon === "object" &&
			typeof (RawIcon as any).id !== "string" &&
			URI &&
			typeof URI.revive === "function"
				? {
						dark: URI.revive((RawIcon as any).dark),
						light: URI.revive((RawIcon as any).light),
					}
				: RawIcon;

		if (Entry?.input) Entry.input.iconPath = Icon;
	} catch {
		/* non-fatal: icon stays unchanged */
	}
};
