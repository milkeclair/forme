import type { Block, Node, Statement } from "typescript/ast";
import * as is from "typescript/ast/is";
import type { Checker } from "typescript/sync";
import { action } from "./action";

const receiver = (node: Node): Node => {
	if (
		is.isPropertyAccessExpression(node) ||
		is.isElementAccessExpression(node)
	) {
		return receiver(node.expression);
	}

	return node;
};

export const consumer = (
	statement: Statement,
	context: { block: Block; checker: Checker },
) => {
	if (!is.isExpressionStatement(statement)) {
		return;
	}

	const { checker } = context;
	const expression = statement.expression;
	const call = is.isAwaitExpression(expression)
		? expression.expression
		: expression;

	if (!is.isCallExpression(call)) {
		return;
	}

	const type = checker.getTypeAtLocation(expression);

	if (type !== checker.getVoidType() && type !== checker.getNeverType()) {
		return;
	}

	const base = receiver(call.expression);
	const chained = is.isCallExpression(base);
	const inputs = chained ? base.arguments.slice(0, 1) : call.arguments;

	const { origins, helpers, inlineCall } = action(inputs, context);

	return {
		origins,
		helpers,
		form: {
			chained,
			inlineCall,
			hasInput: inputs.length > 0,
			conditional: false,
			errorGuard: false,
		},
	};
};
