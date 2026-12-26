import {
	ast,
	defineRule,
	type JsAstNode,
	registerDiagnostic,
} from "@biomejs/runtime/plugin";
import { lookup } from "../decisions/lookup.ts";
import { blank } from "./blank.ts";

const control = new Set<JsAstNode["kind"]>([
	"JS_IF_STATEMENT",
	"JS_SWITCH_STATEMENT",
	"JS_FOR_STATEMENT",
	"JS_FOR_IN_STATEMENT",
	"JS_FOR_OF_STATEMENT",
	"JS_WHILE_STATEMENT",
	"JS_DO_WHILE_STATEMENT",
]);

const kind = (node: JsAstNode) => {
	if (control.has(node.kind)) {
		return "control";
	}

	return node.kind === "JS_RETURN_STATEMENT" ? "returning" : "plain";
};

const matches = (
	allowed: readonly string[],
	pair: { previous: JsAstNode; current: JsAstNode },
) => allowed.includes(`${kind(pair.previous)}/${kind(pair.current)}`);

export const requireBlank = (options: {
	rule: "beforeReturn" | "aroundControl";
	message: string;
}) => {
	return defineRule({
		query: ast("JS_MODULE", "JS_FUNCTION_BODY", "JS_BLOCK_STATEMENT"),
		run(node) {
			const statements =
				node.kind === "JS_MODULE" ? node.items : node.statements;

			statements.forEach((current, index) => {
				const previous = statements[index - 1];

				if (
					previous &&
					matches(lookup[options.rule], { previous, current }) &&
					!blank(current)
				) {
					registerDiagnostic(current, "error", options.message);
				}
			});
		},
	});
};
