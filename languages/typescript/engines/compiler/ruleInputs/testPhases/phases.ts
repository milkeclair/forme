import { relative } from "node:path";
import type { Block, SourceFile, Statement } from "typescript/ast";
import * as is from "typescript/ast/is";
import type { Checker } from "typescript/sync";
import type { Fact } from "../../../../../../tooling/policies/subject";
import type { Graph } from "../../graph/inspect";
import type { FileIndex } from "../../references/indexFile";
import { location } from "../../references/location";
import { action } from "./action";
import { span } from "./boundary";
import { cases } from "./cases";
import { consumer } from "./consumer";

const bindings = (
	stmt: Statement,
	context: { block: Block; checker: Checker },
) => {
	if (!is.isVariableStatement(stmt)) {
		return [];
	}

	const values = stmt.declarationList.declarations.flatMap((decl) =>
		decl.initializer ? [decl.initializer] : [],
	);
	const { origins, helpers } = action(values, context);

	return [...origins, ...helpers];
};

const inspect = (container: Block | SourceFile, checker: Checker): Fact[] => {
	const rows: Fact[] = [];
	const children: Fact[] = [];
	const context = is.isBlock(container)
		? { block: container, checker }
		: undefined;

	for (const [index, stmt] of container.statements.entries()) {
		const body = cases(stmt);
		const use = context && !body ? consumer(stmt, context) : undefined;
		rows.push({
			file: location(stmt),
			subject: {
				kind: "testLine",
				span: span(stmt, container.statements[index - 1]),
				subtest: !!body,
				use,
				bindings: context ? bindings(stmt, context) : [],
			},
		});

		if (body && is.isBlock(body)) {
			children.push(...inspect(body, checker));
		}

		if (context && is.isTryStatement(stmt)) {
			children.push(...inspect(stmt.tryBlock, checker));
		}
	}

	return [...rows, ...children];
};

export const phases = (
	{ source, checker }: Pick<FileIndex, "source" | "checker">,
	roots: Pick<Graph["roots"], "tests" | "helpers">,
) => {
	const file = relative(process.cwd(), source.fileName);

	return roots.tests.has(file) || roots.helpers.has(file)
		? inspect(source, checker)
		: [];
};
