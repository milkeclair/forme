import type { Graph } from "../engines/compiler/graph/inspect";
import { groupedFunctions } from "./exports/groupedFunctions";
import { typeOnlyContract } from "./modules/typeOnlyContract";
import { hookAlias } from "./naming/hookAlias";
import { noContext } from "./react/noContext";
import { unusedDependencies } from "./unused/dependencies";
import { exportMembers } from "./unused/exportMembers";
import { unusedExports } from "./unused/exports";
import { unusedFiles } from "./unused/files";

export const checks = (graph: Graph) => [
	...groupedFunctions(graph),
	...hookAlias(graph),
	...noContext(graph),
	...typeOnlyContract(graph),
	...unusedFiles(graph),
	...unusedExports(graph),
	...unusedDependencies(graph),
	...exportMembers(graph),
];
