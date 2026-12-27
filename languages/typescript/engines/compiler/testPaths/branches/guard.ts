import type { Node } from "typescript/ast";
import * as is from "typescript/ast/is";
import type { PathGuard } from "../../../../../../tooling/policies/subject";
import { unwrap } from "../../references/unwrap";
import { symbolsFor } from "../../types/symbolsFor";
import { literal } from "../values/literal";
import type { Routine } from "../values/routine";

import { unknown } from "./unknown";

const reverse = new Map([
	["<", ">"],
	["<=", ">="],
	[">", "<"],
	[">=", "<="],
	["==", "=="],
	["!=", "!="],
]);

const parse = (
	input: Node,
): Pick<PathGuard, "op" | "value"> & { ref: Node } => {
	const node = unwrap(input);

	if (!is.isBinaryExpression(node)) {
		return { ref: node, op: "==", value: "true" };
	}

	const op = node.operatorToken
		.getText()
		.replace("===", "==")
		.replace("!==", "!=");
	const value = literal(node.right);

	if (value !== "?") {
		return { ref: unwrap(node.left), op, value };
	}

	return {
		ref: unwrap(node.right),
		op: reverse.get(op) ?? "?",
		value: literal(node.left),
	};
};

const parameter = (ref: Node, task: Routine) => {
	const variable =
		is.isPropertyAccessExpression(ref) && ref.name.text === "length"
			? ref.expression
			: ref;

	if (!is.isIdentifier(variable)) {
		return;
	}

	const decl = symbolsFor(task.checker)
		.at(variable)
		?.valueDeclaration?.resolve();

	if (!decl || !is.isParameterDeclaration(decl) || decl.initializer) {
		return;
	}

	const slot = task.fn.parameters.indexOf(decl);

	return slot < 0 ? undefined : { slot, type: decl.type?.getText() };
};

interface Comparison {
	ref: Node;
	op: string;
	value: string;
}

const condition = (item: Comparison, task: Routine): PathGuard => {
	const { ref, op, value } = item;
	const info = parameter(
		is.isTypeOfExpression(ref) ? ref.expression : ref,
		task,
	);

	if (!info || !reverse.has(op) || value === "?") {
		return unknown;
	}

	const { slot, type } = info;

	if (is.isTypeOfExpression(ref)) {
		const members = type?.split("|").map((item) => item.trim());
		const variable =
			members?.includes("unknown") ||
			members?.includes("any") ||
			((members?.length ?? 0) > 1 &&
				members?.includes(value.slice("s:".length)));

		return variable
			? { slot, op, value, truth: true, domain: "typeof" }
			: unknown;
	}

	if (
		is.isPropertyAccessExpression(ref) &&
		ref.name.text === "length" &&
		value.startsWith("n:")
	) {
		return { slot, op, value, truth: true, domain: "uint" };
	}

	if (["null", "undefined", "nullish"].includes(value)) {
		return { slot, op, value, truth: true, domain: "nullish" };
	}

	const domain = type === "boolean" ? "bool" : type;

	if (domain === "number" || domain === "bool" || domain === "string") {
		return { slot, op, value, truth: true, domain };
	}

	return unknown;
};

export const guard = (input: Node | Comparison, task: Routine): PathGuard => {
	if ("ref" in input) {
		return condition(input, task);
	}

	const node = unwrap(input);

	if (is.isPrefixUnaryExpression(node) && node.getText().startsWith("!")) {
		const child = guard(node.operand, task);

		return { ...child, truth: !child.truth };
	}

	const item = parse(node);
	const result = condition(item, task);

	if (!is.isBinaryExpression(node)) {
		return result.domain === "bool" ? result : unknown;
	}

	if (
		["null", "undefined"].includes(result.value) &&
		["==", "!="].includes(node.operatorToken.getText())
	) {
		return { ...result, value: "nullish" };
	}

	return result;
};
