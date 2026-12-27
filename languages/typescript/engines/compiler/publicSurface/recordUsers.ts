import * as is from "typescript/ast/is";
import type { Operation } from "../../../../../tooling/policies/surface";
import type { FileIndex } from "../references/indexFile";
import { location } from "../references/location";
import { original } from "../references/original";
import { symbolsFor } from "../types/symbolsFor";
import type { sourceUnit } from "./sourceUnit";

export const recordUsers = (
	index: Pick<FileIndex, "checker" | "nodes">,
	{
		functions,
		connect,
	}: {
		functions: Map<number, Operation>;
		connect: ReturnType<typeof sourceUnit>["connect"];
	},
) => {
	const { checker, nodes } = index;
	const references = nodes.filter((node) => {
		if (is.isStringLiteral(node)) {
			return is.isElementAccessExpression(node.parent);
		}

		if (!is.isIdentifier(node)) {
			return false;
		}

		const parent = node.parent;

		return (
			!is.isImportSpecifier(parent) &&
			!is.isImportClause(parent) &&
			!is.isExportSpecifier(parent) &&
			!is.isTypeQueryNode(parent) &&
			!is.isQualifiedName(parent) &&
			!is.isPartOfTypeNode(node) &&
			!is.isJsxClosingElement(parent)
		);
	});

	const symbols = symbolsFor(checker);

	for (const node of references) {
		const symbol = original(checker, symbols.binding(node));
		connect(node, symbol);
		const target = symbol && functions.get(symbol.id);

		if (target) {
			const position = location(node);

			if (target.location !== position) {
				target.users.push(position);
			}
		}
	}
};
