import type { Node } from "typescript/ast";
import * as is from "typescript/ast/is";
import { symbolsFor } from "../../types/symbolsFor";
import type { Routine } from "../values/routine";

export const property = (ref: Node, task: Routine) => {
	if (
		!is.isPropertyAccessExpression(ref) ||
		ref.questionDotToken ||
		!is.isIdentifier(ref.name)
	) {
		return;
	}

	const declared = symbolsFor(task.checker)
		.at(ref.name)
		?.valueDeclaration?.resolve();

	if (
		!declared ||
		!is.isPropertySignatureDeclaration(declared) ||
		declared.postfixToken
	) {
		return;
	}

	const type = declared.type?.getText();

	if (type === "boolean" || type === "number" || type === "string") {
		return { type, property: ref.name.text };
	}
};
