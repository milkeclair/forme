import type { CallExpression, Node } from "typescript/ast";
import * as is from "typescript/ast/is";
import type { Checker } from "typescript/sync";
import type { Aggregation } from "../../../../../tooling/policies/inventory";
import type { FileIndex } from "../references/indexFile";
import { location } from "../references/location";
import { unwrap } from "../references/unwrap";
import { constructed } from "./construction";
import { elementRules } from "./elementRules";
import { elements } from "./elements";
import { local } from "./locals";
import { methodCall } from "./methods";
import { alternatives } from "./paths/alternatives";
import { empty } from "./paths/empty";
import { type Paths, sequence, type Visit } from "./paths/sequence";
import { unknown } from "./paths/unknown";
import { source } from "./producer";
import { unresolved } from "./unresolved";

type Context = Pick<FileIndex, "checker" | "uses">;

const callPaths = (
	node: CallExpression,
	{
		checker,
		visit,
		mode,
	}: { checker: Checker; visit: Visit; mode: Parameters<Visit>[1] },
) => {
	const type = checker.getTypeAtLocation(node);

	return (
		methodCall(node, { checker, visit }) ??
		source(node.expression, {
			checker,
			value: mode === "array" ? type.getNumberIndexType() : type,
		})
	);
};

const branches = (node: Node) => {
	if (is.isConditionalExpression(node)) {
		return [node.whenTrue, node.whenFalse];
	}

	if (is.isBinaryExpression(node) && node.operatorToken.getText() === "??") {
		return [node.left, node.right];
	}
};

const trace = (expression: Node, { checker, uses }: Context): Paths => {
	const visiting = new Set<Node>();

	const visit = (input: Node, mode: Parameters<Visit>[1]): Paths => {
		const node = unwrap(input);

		if (visiting.has(node)) {
			return unknown("循環する配列参照です。");
		}

		visiting.add(node);
		const result = walk(node, mode);
		visiting.delete(node);

		return result;
	};

	const context = { checker, uses, end: expression.getStart(), visit };
	const visitArray = (node: Node) => visit(node, "array");

	const visitItem = (node: Node) => visit(node, "item");

	const walk = (node: Node, mode: Parameters<Visit>[1]): Paths => {
		const choices = branches(node);

		if (choices) {
			return alternatives(choices.flatMap((choice) => visit(choice, mode)));
		}

		if (is.isSpreadElement(node)) {
			return visitArray(node.expression);
		}

		const decl = local(node, checker);

		if (decl?.initializer) {
			return mode === "array"
				? elements(decl, context)
				: visitItem(decl.initializer);
		}

		if (is.isArrayLiteralExpression(node)) {
			return sequence(node.elements.map(visitItem));
		}

		if (is.isObjectLiteralExpression(node)) {
			return [{ ...empty(), constructed: Number(constructed(node, checker)) }];
		}

		if (is.isCallExpression(node)) {
			return callPaths(node, { checker, visit, mode });
		}

		return existing(node, checker);
	};

	return visitArray(expression);
};

const existing = (node: Node, checker: Checker) => {
	if (
		is.isPropertyAccessExpression(node) ||
		is.isElementAccessExpression(node)
	) {
		return [empty()];
	}

	if (is.isIdentifier(node)) {
		return unresolved("要素の生成元が不明です。", { node, checker });
	}

	return unknown("配列の更新元を特定できません。");
};

const returned = (node: Node) => {
	if (is.isReturnStatement(node)) {
		return node.expression;
	}

	if (is.isArrowFunction(node) && !is.isBlock(node.body)) {
		return node.body;
	}
};

export const aggregations = (
	index: Pick<FileIndex, "nodes" | "checker" | "uses">,
) => {
	const results: Aggregation[] = [];
	const { checker } = index;

	const expressions = index.nodes
		.map(returned)
		.filter((node) => node !== undefined);

	if (!expressions.length) {
		return results;
	}

	const types = checker.getTypeAtLocation(expressions);

	for (const [offset, expression] of expressions.entries()) {
		const type = types[offset];

		if (!checker.isArrayType(type)) {
			continue;
		}

		const { anyType, excluded } = elementRules(checker);
		const inferred = type.getNumberIndexType();
		const element =
			inferred === anyType
				? checker.getContextualType(expression)?.getNumberIndexType()
				: inferred;
		const file = location(expression);

		if (element && excluded(element)) {
			results.push({
				location: file,
				paths: [],
				excluded: "要素型がレコードではありません。",
			});
		} else {
			results.push({ location: file, paths: trace(expression, index) });
		}
	}

	return results;
};
