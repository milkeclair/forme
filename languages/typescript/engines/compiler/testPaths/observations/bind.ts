import type { Node } from "typescript/ast";
import * as is from "typescript/ast/is";
import { resolve, type Scope } from "../values/resolve";

const assign = (
	name: Node,
	{ row, bindings }: { row: Node; bindings: Map<Node, Node> },
) => {
	if (
		(is.isParameterDeclaration(name) || is.isVariableDeclaration(name)) &&
		is.isObjectBindingPattern(name.name) &&
		is.isObjectLiteralExpression(row)
	) {
		for (const prop of name.name.elements) {
			const key = (prop.propertyName ?? prop.name)?.getText();
			const field = row.properties.find(
				(item) => is.isPropertyAssignment(item) && item.name.getText() === key,
			);

			if (field && is.isPropertyAssignment(field)) {
				bindings.set(prop, field.initializer);
			}
		}
	}
};

export const bind = (
	scope: Scope,
	{ names, values }: { names: readonly Node[]; values: readonly Node[] },
) => {
	const bindings = new Map(scope.bindings);

	for (const [offset, name] of names.entries()) {
		const value = values[offset];

		if (!value) {
			continue;
		}

		const row = resolve(value, scope);
		bindings.set(name, row);

		assign(name, { row, bindings });

		if (
			(is.isParameterDeclaration(name) || is.isVariableDeclaration(name)) &&
			is.isArrayBindingPattern(name.name) &&
			is.isArrayLiteralExpression(row)
		) {
			for (const [slot, item] of name.name.elements.entries()) {
				bindings.set(item, row.elements[slot] ?? item);
			}
		}
	}

	return { ...scope, bindings };
};
