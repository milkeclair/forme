import type { Node } from "typescript/ast";
import * as is from "typescript/ast/is";
import { moduleExports } from "../types/moduleExports";
import { symbolsFor } from "../types/symbolsFor";
import type { FileIndex } from "./indexFile";
import { unwrap } from "./unwrap";

const literal = ({
	index,
	node,
	seen = new Set<Node>(),
}: {
	index: FileIndex;
	node: Node;
	seen?: Set<Node>;
}): Node | undefined => {
	if (seen.has(node)) {
		return;
	}

	seen.add(node);

	if (is.isIdentifier(node)) {
		const declaration = symbolsFor(index.checker)
			.at(node)
			?.valueDeclaration?.resolve();

		if (
			declaration &&
			is.isVariableDeclaration(declaration) &&
			declaration.initializer
		) {
			return literal({ index, node: declaration.initializer, seen });
		}
	}

	const value = unwrap(node);

	if (value !== node) {
		return literal({ index, node: value, seen });
	}

	return node;
};

export const objects = (index: FileIndex) => {
	const { checker, source } = index;
	const exports = moduleExports(checker)(source);

	return exports.flatMap((symbol) => {
		const declaration = (
			symbol.valueDeclaration ?? symbol.declarations[0]
		)?.resolve();

		if (!declaration) {
			return [];
		}

		const value = is.isExportAssignment(declaration)
			? declaration.expression
			: undefined;
		const start = is.isVariableDeclaration(declaration)
			? declaration.initializer
			: value;
		const node = start && literal({ index, node: start });

		if (!node || !is.isObjectLiteralExpression(node)) {
			return [];
		}

		const fields = checker.getPropertiesOfType(checker.getTypeAtLocation(node));

		return [{ key: symbol.name, node, fields }];
	});
};
