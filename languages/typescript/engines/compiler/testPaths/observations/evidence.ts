import type { CallExpression, Node } from "typescript/ast";
import * as is from "typescript/ast/is";
import { unwrap } from "../../references/unwrap";
import { literal } from "../values/literal";
import { resolve, type Scope } from "../values/resolve";
import { routine } from "../values/routine";
import { assertion } from "./assertion";
import { bind } from "./bind";

export interface Verdict {
	check: string;
	expected: string;
}

const actualCall = (input: Node, scope: Scope): CallExpression | undefined => {
	const node = resolve(input, scope);

	if (is.isArrowFunction(node) || is.isFunctionExpression(node)) {
		const body = node.body;
		const value = is.isBlock(body) ? body.statements[0] : body;

		if (value && is.isExpressionStatement(value)) {
			return actualCall(value.expression, scope);
		}

		if (value && is.isReturnStatement(value) && value.expression) {
			return actualCall(value.expression, scope);
		}

		return value && is.isCallExpression(value) ? value : undefined;
	}

	if (is.isAwaitExpression(node)) {
		return actualCall(node.expression, scope);
	}

	return is.isCallExpression(node) ? node : undefined;
};

const mismatch = (node: Node, scope: Scope) => {
	if (!is.isIfStatement(node)) {
		return;
	}

	const fail = is.isBlock(node.thenStatement)
		? node.thenStatement.statements[0]
		: node.thenStatement;
	const test = unwrap(node.expression);

	if (!fail || !is.isThrowStatement(fail)) {
		return;
	}

	if (is.isPrefixUnaryExpression(test) && test.getText().startsWith("!")) {
		return { actual: test.operand, check: "equal", expected: "true" };
	}

	if (
		is.isBinaryExpression(test) &&
		["!==", "!="].includes(test.operatorToken.getText())
	) {
		const left = resolve(test.left, scope);
		const right = resolve(test.right, scope);

		return actualCall(left, scope)
			? { actual: left, check: "equal", expected: literal(right) }
			: { actual: right, check: "equal", expected: literal(left) };
	}
};

const statements = (body: Node): Node[] => {
	if (!is.isBlock(body)) {
		return [body];
	}

	const result: Node[] = [];

	for (const stmt of body.statements) {
		if (is.isReturnStatement(stmt) || is.isThrowStatement(stmt)) {
			if (is.isReturnStatement(stmt) && stmt.expression) {
				result.push(stmt.expression);
			}

			break;
		}

		result.push(stmt);
	}

	return result;
};

export const evidence = (body: Node, scope: Scope) => {
	const verified = new Map<CallExpression, Verdict>();
	const visiting = new Set<Node>();

	const observe = (node: Node, env: Scope) => {
		const item = is.isCallExpression(node)
			? assertion(node, env)
			: mismatch(node, env);
		const call = item && actualCall(item.actual, env);

		if (item && call) {
			verified.set(call, { check: item.check, expected: item.expected });

			return;
		}

		if (
			!is.isCallExpression(node) ||
			!node.arguments.some((value) => actualCall(value, env))
		) {
			return;
		}

		const helper = routine(node.expression, env.checker)?.fn;

		if (!helper?.body || visiting.has(helper)) {
			return;
		}

		const bindings = bind(env, {
			names: helper.parameters,
			values: node.arguments,
		});
		visiting.add(helper);
		inspect(helper.body, bindings);
		visiting.delete(helper);
	};

	const inspect = (node: Node, env: Scope) => {
		if (is.isBlock(node)) {
			for (const stmt of statements(node)) {
				inspect(stmt, env);
			}

			return;
		}

		if (is.isExpressionStatement(node) || is.isAwaitExpression(node)) {
			inspect(node.expression, env);
		} else {
			observe(node, env);
		}
	};

	inspect(body, scope);

	return verified;
};
