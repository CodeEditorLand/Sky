/**
 * # Sky/Test/EditorBridge/Function/MountainTabClosePayloads.ts: test body for Mountain tab-close payload source contract.
 *
 * @module Test/EditorBridge/Function/MountainTabClosePayloads
 */

import { expect } from "vitest";

import MainThreadEditors from "../Value/MainThreadEditors.js";

/** Assert Mountain emits the tab-close payloads the installer reads. */
export default (): void => {
	for (const Token of [
		'"sky://editor/tab-close"',

		'"sky://editor/tab-group-close"',

		'"tabIDs": Requested',

		'"tabs": CloseEntries',

		'"groupIDs": Requested',

		'"groups": CloseGroups',

		'"preserveFocus": PreserveFocus',
	]) {
		expect(MainThreadEditors, Token).toContain(Token);
	}
};
