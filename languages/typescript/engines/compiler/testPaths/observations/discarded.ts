import type { CallExpression, Node } from "typescript/ast";
import * as is from "typescript/ast/is";
import type { FileIndex } from "../../references/indexFile";
import { symbolsFor } from "../../types/symbolsFor";
import { library } from "./library";

const logged = (node: Node, scope: Pick<FileIndex, "checker" | "uses">) => {
	const parent = node.parent;

	if (
		!is.isCallExpression(parent) ||
		!is.isPropertyAccessExpression(parent.expression)
	) {
		return false;
	}

	const target = parent.expression;
	const logger = target.expression;

	if (
		!is.isIdentifier(logger) ||
		logger.text !== "console" ||
		!["log", "info", "debug", "error", "warn"].includes(target.name.text)
	) {
		return false;
	}

	const source = symbolsFor(scope.checker).at(logger)?.declarations[0]?.path;

	return !!source && /\.d\.[cm]?ts$/.test(String(source));
};

const swallowed = (node: Node): boolean => {
	const parent = node.parent;

	if (is.isSourceFile(parent) || is.isFunctionLike(parent)) {
		return false;
	}

	if (
		is.isTryStatement(parent) &&
		parent.tryBlock === node &&
		parent.catchClause?.block.statements.length === 0
	) {
		return true;
	}

	return swallowed(parent);
};

export const discarded = (
	call: CallExpression,
	scope: Pick<FileIndex, "checker" | "uses">,
) => {
	const node = is.isAwaitExpression(call.parent) ? call.parent : call;
	const parent = node.parent;

	if (
		is.isExpressionStatement(parent) ||
		logged(node, scope) ||
		swallowed(node)
	) {
		return true;
	}

	if (
		is.isCallExpression(parent) &&
		is.isExpressionStatement(parent.parent) &&
		library(parent.expression, scope.checker) === "expect"
	) {
		return true;
	}

	if (is.isVariableDeclaration(parent) && is.isIdentifier(parent.name)) {
		return scope.uses(parent.name).every((use) => logged(use, scope));
	}

	return false;
};
