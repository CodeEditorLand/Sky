/**
 * # Sky/Test/LspHoverFix/Function/AttachFakeExtHost.ts: attaches a fake ext-host sink and records the frames written to it.
 *
 * @module Test/LspHoverFix/Function/AttachFakeExtHost
 */

import AttachExtHost from "../../../../Cocoon/Source/Protocol/Server/Function/ExtHost/AttachExtHost.js";

/** Attach a fake ext-host sink and return the frames written to it. */
export default (): Uint8Array[] => {
	const Frames: Uint8Array[] = [];

	AttachExtHost({
		OnData: () => {},

		Send: (Bytes: Uint8Array) => {
			Frames.push(Uint8Array.from(Bytes));
		},
	});

	return Frames;
};
