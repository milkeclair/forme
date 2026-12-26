import type { ObjectLiteralExpression } from "typescript/ast";
import type { Checker, Type } from "typescript/sync";
import type { Fact } from "../../../../tooling/policies/subject";
import type { Graph } from "../../engines/compiler/graph/inspect";
import { location } from "../../engines/compiler/references/location";
import { objects } from "../../engines/compiler/references/objects";

const required = (contract: Type | undefined, key: string) => {
	const field = contract?.getProperty(key);

	return field?.declarations.some(
		(item) =>
			String(item.path).includes("/node_modules/") ||
			/\.d\.[cm]?ts$/.test(String(item.path)),
	);
};

const methods = (checker: Checker, node: ObjectLiteralExpression) => {
	const contract = checker.getContextualType(node);
	const fields = checker.getTypeAtLocation(node).getProperties();

	return fields
		.filter(
			(field) =>
				!required(contract, field.name) &&
				checker.getTypeOfSymbol(field).getCallSignatures().length,
		)
		.map((field) => field.name);
};

const consumers = (graph: Pick<Graph, "production" | "modules">) => {
	const all = new Map<string, Map<string, Set<string>>>();

	for (const file of graph.production.reachable) {
		for (const { target, names } of graph.modules.get(file)?.edges ?? []) {
			const users = all.get(target) ?? new Map<string, Set<string>>();
			users.set(file, new Set([...(users.get(file) ?? []), ...names]));
			all.set(target, users);
		}
	}

	return all;
};

const references = (
	users: Set<string>[],
	{ key, names }: { key: string; names: string[] },
) => {
	const fields = names.map((name) => `${key}.${name}`);

	return users.map((used) => fields.filter((field) => used.has(field)));
};

export const groupedFunctions = (
	graph: Pick<Graph, "modules" | "production" | "roots">,
) => {
	const imports = consumers(graph);

	return [...graph.modules].flatMap(([file, { index, isGenerated }]) => {
		const users = [...(imports.get(file)?.values() ?? [])];

		if (!users.length || isGenerated) {
			return [];
		}

		return objects(index).map<Fact>(({ node, key }) => {
			const names = methods(index.checker, node);

			const selections = references(users, { key, names });

			return {
				file: location(node),
				subject: {
					kind: "methods",
					names,
					selections,
					published: graph.roots.published.has(file),
				},
			};
		});
	});
};
