import { ast, defineRule, registerDiagnostic } from "@biomejs/runtime/plugin";
import { lookup } from "../decisions/lookup.ts";

export const noLet = defineRule({
	query: ast("JS_VARIABLE_DECLARATION", "JS_FOR_VARIABLE_DECLARATION"),
	run(node) {
		if (node.kindToken === lookup.syntax.mutable) {
			registerDiagnostic(
				node,
				"error",
				"[syntax/noLet] let を避けてください。",
			);
		}
	},
});
