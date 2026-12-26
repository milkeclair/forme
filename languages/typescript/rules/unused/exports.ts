import type { Fact } from "../../../../tooling/policies/subject";

import type { Graph } from "../../engines/compiler/graph/inspect";

const uses = (names: Set<string> | undefined, key: string) => {
	return names?.has("*") || names?.has(key);
};

export const unusedExports = ({
	modules,
	roots: { published },
	production,
	tests,
}: Omit<Graph, "roots"> & { roots: Pick<Graph["roots"], "published"> }) => {
	const inputs: Fact[] = [];

	for (const [file, item] of modules) {
		for (const key of item.exports) {
			inputs.push({
				file,
				subject: {
					kind: "bindingUse",
					name: key,
					shipped: production.reachable.has(file),
					published: published.has(file),
					referenced: !!uses(production.references.get(file), key),
					tested: !!uses(tests.references.get(file), key),
				},
			});
		}
	}

	return inputs;
};
