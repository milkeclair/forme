import { ast, defineRule, registerDiagnostic } from "@biomejs/runtime/plugin";
import { lookup } from "../decisions/lookup.ts";

export const milliseconds = defineRule({
	query: ast("JS_CALL_EXPRESSION"),
	run(node) {
		const delay = node.arguments?.args[1];

		if (
			!delay ||
			!lookup.names.timers.some((name) => name === node.callee?.text)
		) {
			return;
		}

		if (
			(delay.kind === "JS_IDENTIFIER_EXPRESSION" ||
				delay.kind === "JS_STATIC_MEMBER_EXPRESSION") &&
			!lookup.names.milliseconds.some((suffix) => delay.text.endsWith(suffix))
		) {
			registerDiagnostic(
				delay,
				"error",
				"[units/milliseconds] タイマーの待ち時間には単位 Ms または _MS を付けてください。",
			);
		}
	},
});
