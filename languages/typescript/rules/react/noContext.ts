import type { Node } from "typescript/ast";
import * as is from "typescript/ast/is";
import type { Fact } from "../../../../tooling/policies/subject";
import type { Graph } from "../../engines/compiler/graph/inspect";
import { authored } from "../../engines/compiler/references/authored";
import type { FileIndex } from "../../engines/compiler/references/indexFile";
import { location } from "../../engines/compiler/references/location";
import { symbolsFor } from "../../engines/compiler/types/symbolsFor";

const factory = (index: FileIndex, node: Node): boolean => {
	if (
		is.isElementAccessExpression(node) &&
		is.isStringLiteral(node.argumentExpression)
	) {
		return (
			node.argumentExpression.text === "createContext" &&
			react(index, node.expression)
		);
	}

	if (is.isPropertyAccessExpression(node)) {
		return (
			node.name.getText() === "createContext" && react(index, node.expression)
		);
	}

	if (!is.isIdentifier(node)) {
		return false;
	}

	return alias(index, node);
};

const alias = (index: FileIndex, node: Node): boolean => {
	const decl = symbolsFor(index.checker).at(node)?.declarations[0]?.resolve();

	if (
		decl &&
		is.isVariableDeclaration(decl) &&
		decl.initializer &&
		decl.initializer.end < node.getStart()
	) {
		return factory(index, decl.initializer);
	}

	if (decl && is.isImportSpecifier(decl)) {
		return (
			(decl.propertyName ?? decl.name).text === "createContext" &&
			react(index, node)
		);
	}

	if (
		decl &&
		is.isBindingElement(decl) &&
		is.isVariableDeclaration(decl.parent.parent)
	) {
		const source = decl.parent.parent.initializer;

		return (
			!!source &&
			(decl.propertyName ?? decl.name)?.getText() === "createContext" &&
			react(index, source)
		);
	}

	return false;
};

const react = ({ checker }: Pick<FileIndex, "checker">, node: Node) => {
	const decl = symbolsFor(checker).at(node)?.declarations[0]?.resolve();

	return !!decl && fromReact(decl);
};

const fromReact = (node: Node): boolean => {
	if (is.isImportDeclaration(node)) {
		return (
			is.isStringLiteral(node.moduleSpecifier) &&
			node.moduleSpecifier.text === "react"
		);
	}

	return !is.isSourceFile(node) && fromReact(node.parent);
};

export const noContext = (graph: Pick<Graph, "modules">) => {
	return authored(graph).flatMap((index) =>
		index.nodes
			.filter(
				(node) => is.isCallExpression(node) && factory(index, node.expression),
			)
			.map<Fact>((node) => ({
				file: location(node),
				subject: { kind: "contextFactory" },
			})),
	);
};
