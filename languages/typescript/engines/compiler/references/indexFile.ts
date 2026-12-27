import type { Identifier, Node, SourceFile } from "typescript/ast";
import * as is from "typescript/ast/is";
import type { Checker } from "typescript/sync";
import { symbolsFor } from "../types/symbolsFor";

export const indexFile = (
	source: SourceFile,
	{
		checker,
		outputs,
		isGenerated,
	}: { checker: Checker; outputs: string[]; isGenerated: boolean },
) => {
	const nodes: Node[] = [];
	const identifiers = new Map<string, Identifier[]>();

	const visit = (node: Node) => {
		nodes.push(node);

		if (is.isIdentifier(node)) {
			const list = identifiers.get(node.text) ?? [];
			list.push(node);
			identifiers.set(node.text, list);
		}

		node.forEachChild(visit);
	};

	visit(source);

	const symbols = symbolsFor(checker);

	if (!isGenerated) {
		symbols.resolve(
			nodes.filter(
				(node) => is.isIdentifier(node) && !is.isPartOfTypeNode(node),
			),
		);
	}

	const uses = (name: Identifier) => {
		const id = symbols.binding(name)?.id;

		return (identifiers.get(name.text) ?? []).filter(
			(item) =>
				item !== name && id !== undefined && symbols.binding(item)?.id === id,
		);
	};

	return { source, checker, nodes, uses, outputs };
};

export type FileIndex = ReturnType<typeof indexFile>;
