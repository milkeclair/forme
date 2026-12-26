import { ast, defineRule, registerDiagnostic } from "@biomejs/runtime/plugin";
import { lookup } from "../decisions/lookup.ts";

const prefix = new RegExp(lookup.names.boolean);

export const booleanPrefix = defineRule({
	query: ast("JS_VARIABLE_DECLARATOR", "JS_FORMAL_PARAMETER"),
	run(node) {
		const binding =
			node.kind === "JS_VARIABLE_DECLARATOR" ? node.id : node.binding;
		const annotation =
			node.kind === "JS_VARIABLE_DECLARATOR"
				? node.variableAnnotation
				: node.typeAnnotation;
		const isBoolean =
			annotation?.kind === "TS_TYPE_ANNOTATION"
				? annotation.ty?.kind === "TS_BOOLEAN_TYPE"
				: node.initializer?.expression?.kind ===
					"JS_BOOLEAN_LITERAL_EXPRESSION";

		if (
			isBoolean &&
			binding?.kind === "JS_IDENTIFIER_BINDING" &&
			!prefix.test(binding.text)
		) {
			registerDiagnostic(
				binding,
				"error",
				"[naming/booleanPrefix] 真偽値には is、has、can、should などの接頭辞を付けてください。",
			);
		}
	},
});
