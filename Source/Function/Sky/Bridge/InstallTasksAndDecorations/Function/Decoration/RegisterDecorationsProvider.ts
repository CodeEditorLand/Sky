/**
 * # Sky/Source/Function/Sky/Bridge/InstallTasksAndDecorations/Function/Decoration/RegisterDecorationsProvider.ts: registers the workbench `IDecorationsService` provider for extension file decorations.
 *
 * @module Bridge/InstallTasksAndDecorations/Function/Decoration/RegisterDecorationsProvider
 */

import {
	ScheduleTimeout,
	SystemClock,
} from "@codeeditorland/common/Target/Function/Clock.js";

import { CelServiceKey, ReadCelService } from "../../../Services.Registry.js";

import type DecorationRuntime from "../../Type/DecorationRuntime.js";

import DecorationRefreshEvents from "../../Value/DecorationRefreshEvents.js";

import FlushDecorations from "./FlushDecorations.js";

/**
 * Register one `IDecorationsService` provider (label `Extensions`) that
 * batches `provideDecorations` requests through `decorations.provide`.
 * Returns false until the service exists; under native RPC the stock
 * `MainThreadDecorations` owns the provider and this returns true without
 * registering.
 */
const RegisterDecorationsProvider = (Runtime: DecorationRuntime): boolean => {
	if (Runtime.NativeExtensionHostOwnsDecorations) return true;

	try {
		const Services: any = ReadCelService();

		const Decorations =
			ReadCelService<any>(CelServiceKey.Decorations, Services) ??
			ReadCelService<any>(CelServiceKey.DecorationsService, Services);

		if (
			!Decorations ||
			typeof Decorations.registerDecorationsProvider !== "function"
		) {
			return false;
		}

		if ((globalThis as any).__CEL_DECORATION_PROVIDER__) return true;

		const Listeners = new Set<(URIs: any[] | undefined) => void>();

		const Disposable = Decorations.registerDecorationsProvider({
			label: "Extensions",

			onDidChange: (Listener: (URIs: any[] | undefined) => void) => {
				Listeners.add(Listener);

				return {
					dispose: () => {
						Listeners.delete(Listener);
					},
				};
			},

			provideDecorations: (URI: any, _Token: any) =>
				new Promise((Resolve) => {
					const ID = Runtime.NextID++;

					Runtime.Batch.push({ ID, Resolve, URI });

					if (Runtime.FlushTimer === undefined) {
						Runtime.FlushTimer = ScheduleTimeout(
							SystemClock,

							() => FlushDecorations(Runtime),

							0,
						);
					}
				}),
		});

		const Fire = (URIs?: any[]): void => {
			for (const Listener of [...Listeners]) {
				try {
					Listener(URIs);
				} catch {
					/* one listener must not block the rest */
				}
			}
		};

		(globalThis as any).__CEL_DECORATION_PROVIDER__ = {
			Disposable,

			Fire,
		};

		// File/SCM/document events still refresh every decoration as a
		// fallback. The ext host's `onDidChangeFileDecorations` arrives as
		// `sky://decorations/changed` (registered in `RegisterDecorationChannels`),
		// which refreshes only the resources the provider reported.
		for (const EventName of DecorationRefreshEvents) {
			try {
				document.addEventListener(EventName, () => Fire(undefined));
			} catch {
				/* document may not be available in a worker */
			}
		}

		return true;
	} catch {
		return false;
	}
};

export default RegisterDecorationsProvider;
