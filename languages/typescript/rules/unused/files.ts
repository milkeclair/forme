import type { Fact } from "../../../../tooling/policies/subject";
import type { Graph } from "../../engines/compiler/graph/inspect";

export const unusedFiles = ({
	modules,
	roots,
	production,
	tests,
}: Omit<Graph, "roots"> & {
	roots: Pick<Graph["roots"], "tests" | "helpers">;
}) => {
	const inputs: Fact[] = [];

	for (const file of modules.keys()) {
		const shipped = production.reachable.has(file);
		const support = roots.helpers.has(file) || roots.tests.has(file);
		const tested = tests.reachable.has(file);

		inputs.push({
			file,
			subject: { kind: "sourceUse", shipped, support, tested },
		});
	}

	return inputs;
};
