import type { CallExpression, Node } from "typescript/ast";
import * as is from "typescript/ast/is";
import type { FileIndex } from "../../references/indexFile";
import { resolve, type Scope } from "../values/resolve";
import { bind } from "./bind";
import { discarded } from "./discarded";
import { evidence, type Verdict } from "./evidence";

export type Observation = {
	call: CallExpression;
	scope: Scope;
	verdict: Verdict;
};

const expand = (
	node: Node,
	{ scope, uses }: { scope: Scope; uses: FileIndex["uses"] },
) => {
	if (
		!is.isForOfStatement(node) ||
		!is.isVariableDeclarationList(node.initializer)
	) {
		return;
	}

	const array = resolve(node.expression, scope);
	const names = node.initializer.declarations;

	if (is.isArrayLiteralExpression(array)) {
		return array.elements.flatMap((row) =>
			visit(
				{
					body: node.statement,
					scope: bind(scope, { names, values: [row] }),
				},
				uses,
			),
		);
	}
};

export const visit = (
	{
		body,
		scope,
		uncertain,
	}: {
		body: Node;
		scope: Scope;
		uncertain?: boolean;
	},
	uses: FileIndex["uses"],
): Observation[] => {
	const results: Observation[] = [];
	const verified = evidence(body, scope);

	const inspect = (node: Node) => {
		const items = expand(node, { scope, uses });

		if (items) {
			results.push(...items);

			return;
		}

		if (is.isCallExpression(node)) {
			const verdict = verified.get(node) ?? {
				check: discarded(node, { checker: scope.checker, uses })
					? "discard"
					: "unknown",
				expected: "?",
			};
			results.push({ call: node, scope, verdict });
		}

		if (is.isFunctionLike(node)) {
			return;
		}

		node.forEachChild(inspect);
	};

	inspect(body);

	for (const [call, verdict] of verified) {
		if (verdict.check === "throws" || verdict.check === "noThrow") {
			results.push({ call, scope, verdict });
		}
	}

	if (uncertain) {
		return results.map((item) => ({
			...item,
			verdict: { check: "unknown", expected: "?" },
		}));
	}

	return results;
};
