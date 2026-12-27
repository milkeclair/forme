import type { CallExpression, Node } from "typescript/ast";
import * as is from "typescript/ast/is";
import { resolve, type Scope } from "../values/resolve";
import { bind } from "./bind";
import { library } from "./library";

const skipped = (node: Node, scope: Scope): boolean => {
	if (is.isSourceFile(node)) {
		return false;
	}

	if (is.isCallExpression(node)) {
		const callee = node.expression;
		const target = is.isCallExpression(callee) ? callee.expression : callee;
		const api = library(target, scope.checker);

		if (
			api &&
			/^(?:(?:describe|suite|test|it)\.(?:skip|todo)|x(?:it|describe))(?:\.|$)/.test(
				api,
			)
		) {
			return true;
		}
	}

	return skipped(node.parent, scope);
};

interface Row {
	body: Node;
	scope: Scope;
	uncertain?: boolean;
}

const registration = (call: CallExpression, scope: Scope): Row[] => {
	const fn = call.arguments.find(
		(arg) => is.isArrowFunction(arg) || is.isFunctionExpression(arg),
	);

	if (!fn || skipped(call, scope)) {
		return [];
	}

	const callee = call.expression;
	const api = library(callee, scope.checker);

	if (api && ["it", "test", "test.only", "it.only"].includes(api)) {
		return [{ scope, body: fn.body }];
	}

	if (api && ["describe", "suite", "describe.only"].includes(api)) {
		return [];
	}

	const title = call.arguments[0];

	return title &&
		title !== fn &&
		(is.isStringLiteral(title) || is.isNoSubstitutionTemplateLiteral(title))
		? [{ scope, body: fn.body, uncertain: true }]
		: [];
};

export const rows = (call: CallExpression, scope: Scope): Row[] => {
	const callee = call.expression;

	if (
		!is.isCallExpression(callee) ||
		!is.isPropertyAccessExpression(callee.expression) ||
		callee.expression.name.text !== "each"
	) {
		return registration(call, scope);
	}

	const fn = call.arguments.find(
		(arg) => is.isArrowFunction(arg) || is.isFunctionExpression(arg),
	);

	if (!fn || skipped(call, scope)) {
		return [];
	}

	const api = library(callee.expression.expression, scope.checker);
	const arg = callee.arguments[0];

	if (!arg || !api || !["test", "it"].includes(api)) {
		return [{ scope, body: fn.body, uncertain: true }];
	}

	const table = resolve(arg, scope);

	if (!is.isArrayLiteralExpression(table)) {
		return [{ scope, body: fn.body, uncertain: true }];
	}

	return table.elements.map((row) => {
		const values = is.isArrayLiteralExpression(row) ? row.elements : [row];

		return {
			scope: bind(scope, { names: fn.parameters, values }),
			body: fn.body,
		};
	});
};
