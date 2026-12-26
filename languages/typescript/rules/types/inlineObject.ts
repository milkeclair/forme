import { ast, defineRule, registerDiagnostic } from "@biomejs/runtime/plugin";
import { lookup } from "../decisions/lookup.ts";

export const inlineObject = defineRule({
	query: ast("TS_OBJECT_TYPE"),
	run(node) {
		if (
			node.parent?.kind !== "TS_TYPE_ALIAS_DECLARATION" &&
			!lookup.allowedFields[
				node.members.filter(
					(member) =>
						member.kind === "TS_PROPERTY_SIGNATURE_TYPE_MEMBER" ||
						member.kind === "TS_METHOD_SIGNATURE_TYPE_MEMBER",
				).length
			]
		) {
			registerDiagnostic(
				node,
				"error",
				"[types/inlineObject] 5プロパティ以上のインライン型には名前を付けてください。",
			);
		}
	},
});
