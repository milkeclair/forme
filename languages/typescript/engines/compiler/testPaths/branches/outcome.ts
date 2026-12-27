import type { Node } from "typescript/ast";
import * as is from "typescript/ast/is";
import { unwrap } from "../../references/unwrap";
import { symbolsFor } from "../../types/symbolsFor";
import { literal } from "../values/literal";
import type { Routine } from "../values/routine";

const parameter = (node: Node, task: Routine) => {
	if (!is.isIdentifier(node)) {
		return;
	}

	const decl = symbolsFor(task.checker).at(node)?.valueDeclaration?.resolve();

	if (!decl || !is.isParameterDeclaration(decl) || decl.initializer) {
		return;
	}

	const slot = task.fn.parameters.indexOf(decl);

	return slot < 0 ? undefined : slot;
};

const produced = (expression: Node, task: Routine) => {
	const node = unwrap(expression);
	const slot = parameter(node, task);

	if (slot !== undefined) {
		return `arg:${slot}`;
	}

	const simple = (value: Node) =>
		literal(value) !== "?" || parameter(value, task) !== undefined;

	if (
		is.isObjectLiteralExpression(node) &&
		node.properties.every(
			(item) =>
				(is.isPropertyAssignment(item) &&
					!is.isComputedPropertyName(item.name) &&
					simple(item.initializer)) ||
				(is.isShorthandPropertyAssignment(item) && simple(item.name)),
		)
	) {
		return "result";
	}

	if (
		is.isBinaryExpression(node) &&
		["+", "-", "*", "/", "%"].includes(node.operatorToken.getText())
	) {
		const numeric = (value: Node) => {
			const position = parameter(value, task);

			return position === undefined
				? literal(value).startsWith("n:")
				: task.fn.parameters[position].type?.getText() === "number";
		};

		if (numeric(node.left) && numeric(node.right)) {
			return "result";
		}
	}

	return literal(node);
};

export const outcome = (task: Routine) => {
	const terminal = (stmt?: Node): string => {
		if (!stmt) {
			return "?";
		}

		if (is.isBlock(stmt)) {
			return terminal(stmt.statements[0]);
		}

		if (is.isThrowStatement(stmt)) {
			return "throw";
		}

		if (is.isReturnStatement(stmt)) {
			return stmt.expression ? produced(stmt.expression, task) : "undefined";
		}

		return produced(stmt, task);
	};

	const effect = (left?: Node, right?: Node) => {
		const pair = [terminal(left), terminal(right)];

		if (pair[0] !== "?" && right && is.isIfStatement(right)) {
			return "return";
		}

		if (
			pair.includes("?") ||
			(pair.includes("result") && !pair.includes("throw"))
		) {
			return "unknown";
		}

		return pair[0] === pair[1] ? "none" : JSON.stringify(pair);
	};

	return { effect, terminal };
};
