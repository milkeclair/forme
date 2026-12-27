import type { Node } from "typescript/ast";
import * as is from "typescript/ast/is";
import { unwrap } from "../../references/unwrap";
import { literal } from "../values/literal";
import { resolve, type Scope } from "../values/resolve";
import type { Routine } from "../values/routine";
import { bind } from "./bind";
import type { Verdict } from "./evidence";
import type { Observation } from "./visit";

const result = (stmt: Node | undefined, scope: Scope): string => {
	if (!stmt) {
		return "?";
	}

	if (is.isBlock(stmt)) {
		return result(stmt.statements[0], scope);
	}

	if (is.isThrowStatement(stmt)) {
		return "throw";
	}

	return is.isReturnStatement(stmt) && stmt.expression
		? literal(resolve(stmt.expression, scope))
		: "?";
};

const choice = (
	node: Node,
	{ scope, verdict }: { scope: Scope; verdict: Verdict },
) => {
	if (!is.isIfStatement(node) || !is.isBlock(node.parent)) {
		return;
	}

	const condition = unwrap(node.expression);
	const negated =
		is.isPrefixUnaryExpression(condition) &&
		condition.getText().startsWith("!");
	const call = negated ? unwrap(condition.operand) : condition;

	if (!is.isCallExpression(call)) {
		return;
	}

	const left = result(node.thenStatement, scope);
	const right = result(node.elseStatement ?? node.parent.statements[1], scope);
	const expected = verdict.check === "throws" ? "throw" : verdict.expected;

	if ((left === "?" || right === "?") && verdict.check !== "discard") {
		return { call, verdict: { check: "unknown", expected: "?" } };
	}

	if (
		left === right ||
		expected === "?" ||
		![left, right].includes(expected) ||
		!["equal", "throws"].includes(verdict.check)
	) {
		return;
	}

	return {
		call,
		verdict: {
			check: "equal",
			expected: String((expected === left) !== negated),
		},
	};
};

const forwarded = (
	body: Node,
	observation: { scope: Scope; verdict: Verdict },
) => {
	const { scope, verdict } = observation;
	const stmt = is.isBlock(body) ? body.statements[0] : body;

	if (!stmt) {
		return;
	}

	const output =
		is.isBlock(body) && is.isVariableStatement(stmt)
			? body.statements[1]
			: stmt;
	const expression =
		output && is.isReturnStatement(output) ? output.expression : output;
	const node = expression && resolve(expression, scope);

	if (node && is.isCallExpression(node)) {
		return { call: node, verdict };
	}

	return choice(stmt, observation);
};

export const forward = (
	task: Routine,
	observation: Observation,
): Observation | undefined => {
	const { call, scope, verdict } = observation;
	const values = call.arguments.map((arg) => resolve(arg, scope));
	const child = bind(scope, { names: task.fn.parameters, values });
	const next =
		task.fn.body && forwarded(task.fn.body, { scope: child, verdict });

	if (!next) {
		return;
	}

	return { ...next, scope: child };
};
