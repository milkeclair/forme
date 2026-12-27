import type { Node } from "typescript/ast";
import * as is from "typescript/ast/is";
import type {
	Fact,
	TestBranch,
	TestCall,
} from "../../../../../../tooling/policies/subject";
import type { Graph } from "../../graph/inspect";
import { location } from "../../references/location";
import { literal } from "../values/literal";
import { resolve } from "../values/resolve";
import { routine } from "../values/routine";
import { forward } from "./forward";
import { rows } from "./rows";
import { type Observation, visit } from "./visit";

const inputs = (observation: Observation, branches: TestBranch[]) => {
	const { call, scope } = observation;

	return call.arguments.map((arg, slot) => {
		const node = resolve(arg, scope);
		const length = branches.some(
			({ condition }) => condition.slot === slot && condition.domain === "uint",
		);

		if (
			length &&
			is.isArrayLiteralExpression(node) &&
			!node.elements.some(is.isSpreadElement)
		) {
			return `n:${node.elements.length}`;
		}

		if (length && is.isStringLiteral(node)) {
			return `n:${node.text.length}`;
		}

		if (is.isConditionalExpression(node)) {
			const options = [node.whenTrue, node.whenFalse].map((value) =>
				literal(resolve(value, scope)),
			);

			if (!options.includes("?")) {
				return `oneOf:${JSON.stringify(options)}`;
			}
		}

		return literal(node);
	});
};

interface Inventory {
	branches: Map<string, TestBranch[]>;
	calls: Fact[];
}

const observe = (initial: Observation, inventory: Inventory) => {
	const visited = new Set<Node>();

	const record = (item: Observation) => {
		const { call, scope, verdict } = item;
		const task = routine(call.expression, scope.checker);

		if (!task || visited.has(task.fn)) {
			return;
		}

		visited.add(task.fn);
		const target = task.owner;
		const branches = inventory.branches.get(target);

		if (branches) {
			const subject: TestCall = {
				kind: "testCall",
				target,
				inputs: inputs(item, branches),
				...verdict,
				guards: [],
			};
			inventory.calls.push({ file: location(initial.call), subject });
		}

		const child = forward(task, item);

		if (child) {
			record(child);
		}
	};

	record(initial);
};

export const tests = (
	graph: Pick<Graph, "modules" | "roots">,
	inventory: Inventory,
) => {
	for (const file of graph.roots.tests) {
		const index = graph.modules.get(file)?.index;

		if (!index) {
			continue;
		}

		const scope = {
			checker: index.checker,
			bindings: new Map<Node, Node>(),
		};

		for (const node of index.nodes) {
			if (!is.isCallExpression(node)) {
				continue;
			}

			for (const item of rows(node, scope).flatMap((row) =>
				visit(row, index.uses),
			)) {
				observe(item, inventory);
			}
		}
	}
};
