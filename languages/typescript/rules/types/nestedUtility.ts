import {
	ast,
	defineRule,
	registerDiagnostic,
	type TsReferenceType,
} from "@biomejs/runtime/plugin";
import { lookup } from "../decisions/lookup.ts";

const isNested = (node: TsReferenceType) => {
	const name = node.name?.text;

	if (!name || !lookup.syntax.nestedUtilities.some((item) => item === name)) {
		return false;
	}

	return node
		.ancestors()
		.some(
			(parent) =>
				parent.kind === "TS_REFERENCE_TYPE" && parent.name?.text === name,
		);
};

export const nestedUtility = defineRule({
	query: ast("TS_REFERENCE_TYPE"),
	run(node) {
		if (isNested(node)) {
			registerDiagnostic(
				node,
				"error",
				"[types/nestedUtility] 同じユーティリティ型の入れ子を避けてください。",
			);
		}
	},
});
