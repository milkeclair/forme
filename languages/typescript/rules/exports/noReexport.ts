import { ast, defineRule, registerDiagnostic } from "@biomejs/runtime/plugin";
import { lookup } from "../decisions/lookup.ts";

export const noReexport = defineRule({
	query: ast("JS_EXPORT_NAMED_FROM_CLAUSE"),
	run(node) {
		if (
			!node.typeToken &&
			node.specifiers.some(
				(entry) => !entry.typeToken && entry.text !== lookup.exports.exception,
			)
		) {
			registerDiagnostic(
				node,
				"error",
				"[exports/noReexport] 名前付きの値は再 export せず定義元から読み込んでください。",
			);
		}
	},
});
