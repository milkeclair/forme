import type { Node } from "typescript/ast";
import * as is from "typescript/ast/is";
import type { Checker } from "typescript/sync";
import { unwrap } from "../../references/unwrap";
import { symbolsFor } from "../../types/symbolsFor";

export interface Scope {
	checker: Checker;
	bindings: ReadonlyMap<Node, Node>;
}

const field = (object: Node, name: string) => {
	if (!is.isObjectLiteralExpression(object)) {
		return;
	}

	const value = object.properties.find(
		(prop) => is.isPropertyAssignment(prop) && prop.name.getText() === name,
	);

	return value && is.isPropertyAssignment(value)
		? value.initializer
		: undefined;
};

export const resolve = (input: Node, scope: Scope): Node => {
	const seen = new Set<Node>();

	const visit = (node: Node): Node => {
		if (seen.has(node)) {
			return node;
		}

		seen.add(node);

		if (is.isPropertyAccessExpression(node)) {
			return field(visit(unwrap(node.expression)), node.name.text) ?? node;
		}

		if (!is.isIdentifier(node)) {
			return node;
		}

		const decl = symbolsFor(scope.checker)
			.at(node)
			?.valueDeclaration?.resolve();

		if (!decl) {
			return node;
		}

		const bound = scope.bindings.get(decl);

		if (bound) {
			return visit(unwrap(bound));
		}

		if (
			is.isVariableDeclaration(decl) &&
			decl.initializer &&
			/^const\b/.test(decl.parent.getText())
		) {
			return visit(unwrap(decl.initializer));
		}

		return node;
	};

	return visit(unwrap(input));
};
