import type { Node } from "typescript/ast";
import * as is from "typescript/ast/is";
import type { Symbol as TsSymbol } from "typescript/sync";
import type {
	Calls,
	SourceUnit,
} from "../../../../../tooling/policies/inventory";
import type { FileIndex } from "../references/indexFile";
import { location } from "../references/location";
import { original } from "../references/original";
import { moduleExports } from "../types/moduleExports";
import { flow } from "./flow";
import { routines } from "./routines";

const valueName = (symbol: TsSymbol | undefined) => {
	const node = symbol?.valueDeclaration?.resolve();

	if (!node) {
		return;
	}

	if (is.isFunctionDeclaration(node) || is.isClassDeclaration(node)) {
		return node.name ?? node;
	}

	if (is.isMethodDeclaration(node)) {
		return node.name;
	}

	if (is.isVariableDeclaration(node) || is.isEnumDeclaration(node)) {
		return node.name;
	}

	if (is.isExportAssignment(node)) {
		return node.expression;
	}
};

const enclosing = (node: Node): Node | undefined => {
	if (is.isSourceFile(node)) {
		return;
	}

	if (
		is.isVariableDeclaration(node) &&
		is.isVariableStatement(node.parent.parent) &&
		is.isSourceFile(node.parent.parent.parent)
	) {
		return node.name;
	}

	if (is.isMethodDeclaration(node)) {
		return node.name;
	}

	if (is.isSourceFile(node.parent)) {
		if (is.isFunctionDeclaration(node) || is.isClassDeclaration(node)) {
			return node.name ?? node;
		}

		if (is.isExportAssignment(node)) {
			return node.expression;
		}

		return node;
	}

	return enclosing(node.parent);
};

const runtime = (node: Node) => {
	return (
		!is.isInterfaceDeclaration(node) &&
		!is.isTypeAliasDeclaration(node) &&
		!is.isExportDeclaration(node) &&
		!(is.isImportDeclaration(node) && node.importClause)
	);
};

const directCall = (node: Node): boolean => {
	const parent = node.parent;

	if (
		(is.isPropertyAccessExpression(parent) && parent.name === node) ||
		(is.isElementAccessExpression(parent) &&
			is.isStringLiteral(node) &&
			parent.argumentExpression === node) ||
		((is.isNonNullExpression(parent) ||
			is.isParenthesizedExpression(parent) ||
			is.isAsExpression(parent) ||
			is.isSatisfiesExpression(parent)) &&
			parent.expression === node)
	) {
		return directCall(parent);
	}

	return is.isCallExpression(parent) && parent.expression === node;
};

export const sourceUnit = (
	index: Pick<FileIndex, "checker" | "source" | "nodes">,
	{ calls, ...settings }: { calls: Calls; path: string; root: boolean },
) => {
	const { source, checker } = index;
	const symbols = moduleExports(checker)(source);
	const outputs = symbols.flatMap((symbol) => {
		const value = valueName(original(checker, symbol));

		if (!value) {
			return [];
		}

		return [{ name: symbol.name, location: location(value) }];
	});

	calls.nodes.push(
		...routines(index.nodes, new Set(outputs.map((output) => output.location))),
	);
	const file: SourceUnit = {
		...settings,
		body: source.statements.some(runtime),
		exports: outputs,
		links: [],
	};

	const connect = (node: Node, symbol: TsSymbol | undefined) => {
		const value = valueName(symbol);

		if (!value || value === node) {
			return;
		}

		const owner = enclosing(node);

		if (!owner) {
			return;
		}

		const target = location(value);

		if (target.includes("node_modules/") || target.startsWith("../")) {
			return;
		}

		const link = { owner: location(owner), target, use: location(node) };

		if (
			link.use !== target &&
			!is.isClassDeclaration(value.parent) &&
			!is.isEnumDeclaration(value.parent)
		) {
			calls.links.push({ ...link, direct: directCall(node) });
		}

		file.links.push({
			...link,
			flow: flow(node),
		});
	};

	return { file, connect };
};
