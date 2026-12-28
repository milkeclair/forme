import type { Node } from "typescript/ast";
import * as is from "typescript/ast/is";

import { symbolsFor } from "../../types/symbolsFor";
import type { Routine } from "../values/routine";
import { type Guard, unknown } from "./unknown";

export const arrayGuard = (input: Node, task: Routine): Guard => {
	if (
		!is.isCallExpression(input) ||
		!is.isPropertyAccessExpression(input.expression)
	) {
		return unknown;
	}

	const { expression, name } = input.expression;
	const [arg] = input.arguments;

	if (
		!is.isIdentifier(expression) ||
		expression.text !== "Array" ||
		name.text !== "isArray" ||
		!arg ||
		!is.isIdentifier(arg)
	) {
		return unknown;
	}

	const symbols = symbolsFor(task.checker);
	const source = symbols.at(expression)?.valueDeclaration?.path;

	if (!source || !String(source).endsWith("/lib.es5.d.ts")) {
		return unknown;
	}

	const decl = symbols.at(arg)?.valueDeclaration?.resolve();

	if (!decl || !is.isParameterDeclaration(decl) || decl.initializer) {
		return unknown;
	}

	const slot = task.fn.parameters.indexOf(decl);

	return slot < 0
		? unknown
		: {
				operand: { slot, domain: "array" },
				op: "==",
				value: "true",
				truth: true,
			};
};
