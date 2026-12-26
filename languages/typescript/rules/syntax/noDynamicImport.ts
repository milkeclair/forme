import { ast, defineRule, registerDiagnostic } from "@biomejs/runtime/plugin";
import { lookup } from "../decisions/lookup.ts";

export const noDynamicImport = defineRule({
	query: ast(...lookup.syntax.imports),
	run(node) {
		registerDiagnostic(
			node,
			"error",
			"[syntax/noDynamicImport] 動的 import を静的 import に変更してください。",
		);
	},
});
