import type { Node } from "typescript/ast";
import * as is from "typescript/ast/is";
import type { Checker } from "typescript/sync";
import { symbolsFor } from "../../types/symbolsFor";

const sources = new Set([
	"bun:test",
	"node:test",
	"node:assert",
	"node:assert/strict",
	"assert",
	"assert/strict",
	"vitest",
	"@jest/globals",
	"chai",
]);
const defaults = new Map([
	["node:test", "test"],
	["node:assert", "assert"],
	["node:assert/strict", "assert"],
	["assert", "assert"],
	["assert/strict", "assert"],
]);

const moduleName = (node: Node): string | undefined => {
	if (is.isImportDeclaration(node)) {
		const source = node.moduleSpecifier;

		return is.isStringLiteral(source) ? source.text : undefined;
	}

	return is.isSourceFile(node) ? undefined : moduleName(node.parent);
};

// ローカルで同名の関数を定義してもテストの登録・検証として認識しない。
export const library = (node: Node, checker: Checker): string | undefined => {
	if (is.isPropertyAccessExpression(node)) {
		const root = library(node.expression, checker);

		return root !== undefined
			? [root, node.name.text].filter(Boolean).join(".")
			: undefined;
	}

	if (!is.isIdentifier(node)) {
		return;
	}

	const decl = symbolsFor(checker).at(node)?.declarations[0]?.resolve();

	if (!decl) {
		return;
	}

	const name = moduleName(decl);

	if (name && sources.has(name)) {
		if (is.isImportSpecifier(decl)) {
			return (decl.propertyName ?? decl.name).text;
		}

		if (is.isNamespaceImport(decl)) {
			return defaults.get(name) ?? "";
		}

		return defaults.get(name);
	}

	const path = decl.getSourceFile().fileName;

	if (
		/[/\\]node_modules[/\\](?:@types[/\\](?:jest|bun)|bun-types|vitest)[/\\]/.test(
			path,
		)
	) {
		return node.text;
	}
};
