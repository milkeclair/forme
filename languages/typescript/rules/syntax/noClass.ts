import { ast, defineRule, registerDiagnostic } from "@biomejs/runtime/plugin";
import { lookup } from "../decisions/lookup.ts";

export const noClass = defineRule({
	query: ast(...lookup.syntax.classes),
	run(node) {
		registerDiagnostic(
			node,
			"error",
			"[syntax/noClass] クラスを避けてください。",
		);
	},
});
