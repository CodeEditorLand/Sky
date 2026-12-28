/**
 * # Sky/Test/NotificationNormalization.test.ts: behavior tests for the shared notification wire normalizer.
 *
 * @module Test/NotificationNormalization
 *
 * ## Contract
 *
 * - `ReadNotificationMessage` normalizes both the round-trip `sky://ui/show-message-request` envelope (`Payload.Message`/`Severity`/`Options`/`MessageOptions`) and the passive `sky://notification/show` payload (`message`/`severity`/`options`/`source`) into one `NotificationMessage`.
 * - Body/detail are never duplicated, severity is numeric with a consistent dialog type name, the `nullExtensionDescription` sentinel source is omitted, and offered actions keep their wire order.
 * - `MUST` fail on any violation; no silent skip.
 *
 * ## Limits
 *
 * - Pure normalizer tests only; the workbench notification/dialog services and DOM toast are covered by `AlertFallback.test.ts`.
 */

import { describe, expect, it } from "vitest";

import {
	ReadNotificationMessage,
	SeverityLevelOf,
	SeverityNameOf,
} from "../Source/Function/Sky/Bridge/Notification.js";

describe("shared notification normalization", () => {
	it("normalizes the round-trip request envelope with merged MessageOptions", () => {
		const Message = ReadNotificationMessage({
			Payload: {
				Message: "Save failed",

				MessageOptions: {
					source: {
						identifier: { value: "pub.ext" },
						label: "My Ext",
					},

					useCustom: true,
				},

				Options: {
					Actions: [
						"Retry",

						{ isCloseAffordance: true, title: "Cancel" },
					],

					detail: "Disk is full",
				},

				Severity: "warning",
			},

			RequestIdentifier: "req-1",
		});

		expect(Message.Message).toBe("Save failed");

		expect(Message.Detail).toBe("Disk is full");

		expect(Message.Severity).toBe(2);

		expect(Message.SeverityName).toBe("warning");

		expect(Message.Source).toEqual({ id: "pub.ext", label: "My Ext" });

		expect(Message.UseCustom).toBe(true);

		expect(Message.Actions).toEqual([
			{ title: "Retry" },

			{ isCloseAffordance: true, title: "Cancel" },
		]);
	});

	it("normalizes passive camelCase payloads and omits the sentinel source", () => {
		const Message = ReadNotificationMessage({
			detail: "Disk is full",

			message: "",

			options: { modal: true },

			severity: "error",

			source: {
				identifier: { value: "nullExtensionDescription" },

				label: "Null Extension Description",
			},
		});

		expect(Message.Message).toBe("Disk is full");

		expect(Message.Detail).toBeUndefined();

		expect(Message.Severity).toBe(3);

		expect(Message.SeverityName).toBe("error");

		expect(Message.Modal).toBe(true);

		expect(Message.Source).toBeUndefined();
	});

	it("maps severity strings and numeric levels consistently", () => {
		expect(SeverityLevelOf("warn")).toBe(2);

		expect(SeverityLevelOf("error")).toBe(3);

		expect(SeverityLevelOf("info")).toBe(1);

		expect(SeverityNameOf("warn")).toBe("warning");

		expect(SeverityNameOf("error")).toBe("error");

		expect(SeverityNameOf(3)).toBe("error");

		expect(SeverityNameOf(2)).toBe("warning");

		expect(SeverityNameOf(1)).toBe("info");
	});
});
