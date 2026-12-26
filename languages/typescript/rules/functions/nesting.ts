import {
	ast,
	defineRule,
	type JsAstNode,
	registerDiagnostic,
} from "@biomejs/runtime/plugin";
import { lookup } from "../decisions/lookup.ts";

const functions = new Set<JsAstNode["kind"]>([
	"JS_FUNCTION_DECLARATION",
	"JS_FUNCTION_EXPRESSION",
	"JS_ARROW_FUNCTION_EXPRESSION",
	"JS_FUNCTION_EXPORT_DEFAULT_DECLARATION",
	"JS_METHOD_OBJECT_MEMBER",
]);

export const nesting = defineRule({
	query: ast(
		"JS_FUNCTION_DECLARATION",
		"JS_FUNCTION_EXPRESSION",
		"JS_ARROW_FUNCTION_EXPRESSION",
		"JS_METHOD_OBJECT_MEMBER",
	),
	run(node) {
		const parents = node
			.ancestors()
			.filter((parent) => functions.has(parent.kind));

		if (!lookup.allowedParents[parents.length]) {
			registerDiagnostic(
				node,
				"error",
				"[functions/nesting] 関数のネストは2段以内にしてください。",
			);
		}
	},
});
