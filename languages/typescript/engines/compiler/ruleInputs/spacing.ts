import type { Block, CaseBlock, Node, SourceFile } from "typescript/ast";
import * as is from "typescript/ast/is";
import type { Fact } from "../../../../../tooling/policies/subject";
import type { FileIndex } from "../references/indexFile";
import { location } from "../references/location";

const callable = (node: Node) => {
	if (is.isFunctionDeclaration(node)) {
		return !!node.body;
	}

	return (
		is.isVariableStatement(node) &&
		node.declarationList.declarations.some(
			({ initializer }) =>
				initializer &&
				(is.isArrowFunction(initializer) ||
					is.isFunctionExpression(initializer)),
		)
	);
};

const gaps = (node: Block | SourceFile) => {
	const source = node.getSourceFile();
	const facts: Fact[] = [];
	const run = { length: 0 };

	for (const [position, current] of node.statements.entries()) {
		const previous = node.statements[position - 1];
		const gap = previous
			? source.text.slice(previous.end, current.getStart())
			: "";
		const blank = /\n[ \t]*\r?\n/.test(gap);
		const variable = is.isVariableStatement(current);
		run.length = Number(variable) * (blank ? 1 : run.length + 1);

		if (!previous || blank) {
			continue;
		}

		const adjacent = callable(previous) && callable(current);

		if (adjacent || run.length > 1) {
			const line = source.getLineAndCharacterOfPosition(previous.end).line;
			facts.push({
				file: location(current),
				subject: { kind: "spacing", adjacent, declarations: run.length },
				line: gap.includes("\n") ? line + 2 : undefined,
			});
		}
	}

	return facts;
};

const cases = (node: CaseBlock): Fact[] => {
	const source = node.getSourceFile();
	const facts: Fact[] = [];

	for (const [index, current] of node.clauses.entries()) {
		const last = node.clauses[index - 1]?.statements.at(-1);

		if (
			!last ||
			!(
				is.isBreakOrContinueStatement(last) ||
				is.isThrowStatement(last) ||
				is.isReturnStatement(last)
			)
		) {
			continue;
		}

		const start = current.getStart();

		if (!/^[ \t]*\r?\n[ \t]*$/.test(source.text.slice(last.end, start))) {
			continue;
		}

		facts.push({
			file: location(current),
			line: source.getLineAndCharacterOfPosition(start).line + 1,
			subject: { kind: "neighbors", before: "branch", after: "branch" },
		});
	}

	return facts;
};

export const spacing = ({ nodes }: Pick<FileIndex, "nodes">) =>
	nodes.flatMap((node) => {
		if (is.isCaseBlock(node)) {
			return cases(node);
		}

		return is.isBlock(node) || is.isSourceFile(node) ? gaps(node) : [];
	});
