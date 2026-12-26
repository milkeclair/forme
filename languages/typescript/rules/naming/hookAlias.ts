import type { Node } from "typescript/ast";
import * as is from "typescript/ast/is";
import type { Checker } from "typescript/sync";
import type { Fact } from "../../../../tooling/policies/subject";
import type { Graph } from "../../engines/compiler/graph/inspect";
import { authored } from "../../engines/compiler/references/authored";
import { location } from "../../engines/compiler/references/location";
import { namedFunction } from "../../engines/compiler/references/namedFunction";

const original = (node: Node, checker: Checker) => {
	if (is.isImportSpecifier(node) && !is.isTypeOnlyImportDeclaration(node)) {
		return node.propertyName?.text;
	}

	if (
		is.isImportClause(node) &&
		node.name &&
		!is.isTypeOnlyImportDeclaration(node)
	) {
		const alias = checker.getSymbolAtLocation(node.name);
		const value =
			alias && checker.getAliasedSymbol(alias).valueDeclaration?.resolve();

		return namedFunction(value)?.name.text;
	}

	if (is.isBindingElement(node)) {
		return node.propertyName?.getText();
	}

	if (is.isVariableDeclaration(node) && node.initializer) {
		const value = node.initializer;

		if (is.isPropertyAccessExpression(value)) {
			return value.name.getText();
		}

		if (is.isIdentifier(value)) {
			return value.text;
		}
	}
};

export const hookAlias = (graph: Pick<Graph, "modules">) => {
	return authored(graph).flatMap(({ nodes, checker }) =>
		nodes.flatMap<Fact>((node) => {
			const name = original(node, checker);

			if (!name || !("name" in node) || !node.name) {
				return [];
			}

			const target = node.name;

			if (
				typeof target !== "object" ||
				!("text" in target) ||
				typeof target.text !== "string"
			) {
				return [];
			}

			return [
				{
					file: location(node),
					subject: { kind: "renamed", name, target: target.text },
				},
			];
		}),
	);
};
