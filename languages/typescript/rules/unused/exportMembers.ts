import type { Fact } from "../../../../tooling/policies/subject";
import type { Graph } from "../../engines/compiler/graph/inspect";
import { objects } from "../../engines/compiler/references/objects";

export const exportMembers = (graph: Graph) => {
	const inputs: Fact[] = [];

	for (const [file, item] of graph.modules) {
		const used = graph.production.references.get(file);

		if (!used) {
			continue;
		}

		for (const entry of objects(item.index)) {
			const prefix = `${entry.key}.`;
			const selected = [...used].some((name) => name.startsWith(prefix));
			const wildcard = used.has("*") || used.has(`${prefix}*`);

			for (const field of entry.fields) {
				const name = prefix + field.name;
				inputs.push({
					file,
					subject: {
						kind: "memberUse",
						name,
						shipped: selected,
						published: graph.roots.published.has(file),
						referenced: wildcard || used.has(name),
						tested: graph.tests.references.get(file)?.has(name) ?? false,
					},
				});
			}
		}
	}

	return inputs;
};
