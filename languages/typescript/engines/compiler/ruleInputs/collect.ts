import type { Fact } from "../../../../../tooling/policies/subject";
import type { Graph } from "../graph/inspect";
import { authored } from "../references/authored";
import { forwarding } from "../references/forwarding";
import { calls } from "./calls/inspect";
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

export const collect = (graph: Graph) => {
	const files = authored(graph);

	return [
		...files.flatMap<Fact>((index) => [
			size(index.source),
			...identifiers(index),
			...comparisons(index),
			...calls(index),
			...spacing(index),
			...phases(index, graph.roots),
			...forwarding(index),
		]),
		...inlineProps(graph),
		...helpers(graph),
		...imports(graph),
		...shapes(graph),
		...usage(graph),
	];
};
