import type { Node } from "typescript/ast";
import * as is from "typescript/ast/is";
import { literal } from "../values/literal";

export const input = (node: Node) => {
	if (is.isArrayLiteralExpression(node)) {
		return node.elements.every((item) => literal(item) !== "?")
			? `array:${node.elements.length}`
			: "?";
	}

	if (!is.isObjectLiteralExpression(node)) {
		return literal(node);
	}

	const fields = new Map<string, string>();

	for (const field of node.properties) {
		if (
			!is.isPropertyAssignment(field) ||
			!(is.isIdentifier(field.name) || is.isStringLiteral(field.name))
		) {
			return "?";
		}

		const key = field.name.text;
		const value = literal(field.initializer);

		if (value === "?" || fields.has(key) || key === "__proto__") {
			return "?";
		}

		fields.set(key, value);
	}

	return fields.size
		? `object:${JSON.stringify(Object.fromEntries(fields))}`
		: "object";
};
