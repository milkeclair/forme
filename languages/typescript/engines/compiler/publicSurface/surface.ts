import * as is from "typescript/ast/is";
import type { Symbol as TsSymbol } from "typescript/sync";
import type { Calls } from "../../../../../tooling/policies/inventory";
import type {
	Operation,
	Surface,
} from "../../../../../tooling/policies/surface";
import type { Graph } from "../graph/inspect";
import type { FileIndex } from "../references/indexFile";
import { location } from "../references/location";
import { original } from "../references/original";
import { unwrap } from "../references/unwrap";
import { moduleExports } from "../types/moduleExports";
import { inventory } from "./inventory";
import { recordUsers } from "./recordUsers";
import { runtimeFiles } from "./runtimeFiles";
import { selectors } from "./selectors";
import { sourceUnit } from "./sourceUnit";

const definition = (symbol: TsSymbol) => {
	const declaration = symbol.valueDeclaration?.resolve();

	if (!declaration) {
		return;
	}

	if (is.isFunctionDeclaration(declaration)) {
		return declaration.name ?? declaration;
	}

	if (
		is.isVariableDeclaration(declaration) ||
		is.isExportAssignment(declaration)
	) {
		const expression = is.isVariableDeclaration(declaration)
			? declaration.initializer
			: declaration.expression;
		const value = expression && unwrap(expression);

		if (
			value &&
			(is.isArrowFunction(value) || is.isFunctionExpression(value))
		) {
			return is.isVariableDeclaration(declaration) ? declaration.name : value;
		}
	}
};

const published = (
	index: Pick<FileIndex, "checker" | "source">,
	isEntry: boolean,
) => {
	const { checker, source } = index;
	const functions = new Map<number, Operation>();

	for (const exposed of moduleExports(checker)(source)) {
		const symbol = original(checker, exposed);

		if (!symbol) {
			continue;
		}

		const node = definition(symbol);

		if (node?.getSourceFile().fileName !== source.fileName) {
			continue;
		}

		functions.set(symbol.id, {
			name: exposed.name,
			location: location(node),
			entry: isEntry,
			users: [],
		});
	}

	return functions;
};

const collectTests = (
	input: ReturnType<typeof runtimeFiles>,
	options: { roots: Graph["roots"]; calls: Calls },
) => {
	const { roots, calls } = options;
	const result = inventory(input, roots);
	const functions = new Map<number, Operation>();

	for (const [path, item] of input.tests) {
		const { file, connect } = sourceUnit(item.index, {
			calls,
			path,
			root: roots.tests.has(path),
		});
		recordUsers(item.index, { functions, connect });
		result.scope.tests.push(file);
	}

	result.scope.calls = calls;

	return result;
};

export const surface = (graph: Pick<Graph, "modules" | "roots">): Surface => {
	const { roots } = graph;
	const input = runtimeFiles(graph);
	const { sources, reachable } = input;
	const functions = new Map(
		sources
			.filter(([file]) => reachable.has(file))
			.flatMap(([file, item]) => [
				...published(
					item.index,
					roots.published.has(file) || roots.visible.has(file),
				),
			]),
	);

	const groups: string[][] = [];
	const calls: Calls = { nodes: [], links: [] };

	const files = [];
	const inactive: string[] = [];

	for (const [path, item] of sources) {
		const { file, connect } = sourceUnit(item.index, {
			calls,
			path,
			root: roots.production.has(path),
		});

		if (!reachable.has(path)) {
			if (file.body || file.exports.length) {
				inactive.push(path);
			}

			continue;
		}

		files.push(file);
		recordUsers(item.index, { functions, connect });
		groups.push(...selectors(item.index, functions));
	}

	return {
		inventory: collectTests(input, { roots, calls }),
		files,
		inactive,
		functions: [...functions.values()],
		selectors: groups,
	};
};
