import type { Node } from "typescript/ast";
import * as is from "typescript/ast/is";
import { unwrap } from "../../references/unwrap";

export const literal = (input?: Node) => {
	if (!input) {
		return "?";
	}

	const node = unwrap(input);

	if (is.isIdentifier(node) && node.text === "undefined") {
		return "undefined";
	}

	if (is.isBooleanLiteral(node) || is.isNullLiteral(node)) {
		return node.getText();
	}

	if (is.isStringLiteral(node) || is.isNoSubstitutionTemplateLiteral(node)) {
		return `s:${node.text}`;
	}

	if (
		is.isNumericLiteral(node) ||
		(is.isPrefixUnaryExpression(node) && is.isNumericLiteral(node.operand))
	) {
		const number = Number(node.getText().replaceAll("_", ""));

		return Number.isFinite(number) &&
			Math.abs(number) <= Number.MAX_SAFE_INTEGER
			? `n:${number}`
			: "?";
	}

	return "?";
};
