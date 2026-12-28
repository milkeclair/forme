import type { CallExpression, Node } from "typescript/ast";
import * as is from "typescript/ast/is";
import { literal } from "../values/literal";
import { resolve, type Scope } from "../values/resolve";
import { library } from "./library";

interface Evidence {
	actual: Node;
	expected: string;
	check: string;
}

const expected = (input: Node | undefined, scope: Scope) =>
	input ? literal(resolve(input, scope)) : "?";

const observed = (call: CallExpression) =>
	is.isAwaitExpression(call.parent) ||
	is.isReturnStatement(call.parent) ||
	is.isArrowFunction(call.parent);

const direct = (call: CallExpression, scope: Scope): Evidence | undefined => {
	const api = library(call.expression, scope.checker);
	const [actual, want] = call.arguments;

	if (!actual || !api) {
		return;
	}

	if (
		/^(?:assert\.)?(?:strictEqual|deepStrictEqual|deepEqual|equal)$/.test(api)
	) {
		return { actual, expected: expected(want, scope), check: "equal" };
	}

	if (
		/^(?:assert\.)?throws$/.test(api) ||
		(/^(?:assert\.)?rejects$/.test(api) && observed(call))
	) {
		return { actual, expected: "?", check: "throws" };
	}

	if (["assert", "assert.ok", "ok"].includes(api)) {
		return { actual, expected: "true", check: "equal" };
	}
};

const chain = (node: Node): { base: Node; parts: string[] } => {
	if (!is.isPropertyAccessExpression(node)) {
		return { base: node, parts: [] };
	}

	const { base, parts } = chain(node.expression);

	return { base, parts: [...parts, node.name.text] };
};

export const assertion = (
	call: CallExpression,
	scope: Scope,
): Evidence | undefined => {
	const { base, parts } = chain(call.expression);

	if (
		!is.isCallExpression(base) ||
		library(base.expression, scope.checker) !== "expect"
	) {
		return direct(call, scope);
	}

	const [actual] = base.arguments;
	const method = parts.pop();

	if (
		!actual ||
		!method ||
		!parts.every((item) =>
			["not", "to", "be", "deep", "rejects", "resolves"].includes(item),
		)
	) {
		return;
	}

	if (
		(parts.includes("rejects") || parts.includes("resolves")) &&
		!observed(call)
	) {
		return;
	}

	const negated = parts.includes("not");

	if (["toThrow", "toThrowError", "throw", "throws"].includes(method)) {
		return { actual, expected: "?", check: negated ? "noThrow" : "throws" };
	}

	if (
		[
			"toBe",
			"toEqual",
			"toStrictEqual",
			"equal",
			"equals",
			"eq",
			"eql",
			"eqls",
		].includes(method)
	) {
		return {
			actual,
			expected: expected(call.arguments[0], scope),
			check: negated ? "notEqual" : "equal",
		};
	}
};
