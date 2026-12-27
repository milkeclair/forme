import type { Node } from "typescript/ast";
import * as is from "typescript/ast/is";
import type { Fact } from "../../../../../tooling/policies/subject";
import type { Graph } from "../graph/inspect";
import { authored } from "../references/authored";
import { forwarding } from "../references/forwarding";
import { location } from "../references/location";
import { testPaths } from "../testPaths/collect";
import { calls } from "./calls/inspect";
import { comments } from "./comments";
import { comparisons } from "./comparisons";
import { helpers } from "./files/helpers";
import { size } from "./files/size";
import { identifiers } from "./identifiers";
import { imports } from "./imports";
import { inlineProps } from "./inlineProps";
import { shapes } from "./shapes";
import { spacing } from "./spacing";
import { phases } from "./testPhases/phases";
import { usage } from "./usage";

const returns = (node: Node): Fact[] => {
	if (
		!is.isFunctionLikeDeclaration(node) ||
		!node.type ||
		!is.isTupleTypeNode(node.type)
	) {
		return [];
	}

	const { elements } = node.type;

	if (
		elements.some(
			(item) =>
				is.isNamedTupleMember(item) ||
				is.isOptionalTypeNode(item) ||
				is.isRestTypeNode(item),
		)
	) {
		return [];
	}

	return [
		{
			file: location(node.type),
			subject: { kind: "result", count: elements.length, trailingError: false },
		},
	];
};

export const collect = (graph: Graph) => {
	const files = authored(graph);

	return [
		...files.flatMap<Fact>((index) => [
			size(index.source),
			...comments(index.source),
			...index.nodes.flatMap(returns),
			...identifiers(index),
			...comparisons(index),
			...calls(index),
			...spacing(index),
			...phases(index, graph.roots),
			...forwarding(index),
		]),
		...testPaths(graph),
		...inlineProps(graph),
		...helpers(graph),
		...imports(graph),
		...shapes(graph),
		...usage(graph),
	];
};
