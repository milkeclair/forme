import * as is from "typescript/ast/is";
import type { Fact, TestBranch } from "../../../../../tooling/policies/subject";
import type { Graph } from "../graph/inspect";
import { paths } from "./branches/paths";
import { tests } from "./observations/tests";
import { type Routine, routine } from "./values/routine";

const product = (graph: Pick<Graph, "modules" | "roots">) => {
	const routines: Routine[] = [];

	for (const [file, module] of graph.modules) {
		if (
			module.isGenerated ||
			graph.roots.tests.has(file) ||
			graph.roots.helpers.has(file)
		) {
			continue;
		}

		for (const node of module.index.nodes) {
			if (!is.isVariableDeclaration(node) && !is.isFunctionDeclaration(node)) {
				continue;
			}

			const task = routine(node, module.index.checker);

			if (task) {
				routines.push(task);
			}
		}
	}

	return routines;
};

export const testPaths = (graph: Pick<Graph, "modules" | "roots">) => {
	const branches = new Map<string, TestBranch[]>();
	const calls: Fact[] = [];
	const facts = product(graph).flatMap(paths);

	for (const { subject } of facts) {
		if (subject.kind === "testBranch") {
			const current = branches.get(subject.owner) ?? [];
			current.push(subject);
			branches.set(subject.owner, current);
		}
	}

	if (branches.size) {
		tests(graph, { branches, calls });
	}

	return [...facts, ...calls];
};
