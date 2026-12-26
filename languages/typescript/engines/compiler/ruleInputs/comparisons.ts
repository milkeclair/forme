import * as is from "typescript/ast/is";
import type { Fact } from "../../../../../tooling/policies/subject";
import type { FileIndex } from "../references/indexFile";
import { location } from "../references/location";
import { shapes } from "../types/shapes";

const transfers = ({
	nodes,
	checker,
}: Pick<FileIndex, "nodes" | "checker">) => {
	const pairs = new Set<string>();

	for (const node of nodes) {
		if (!is.isCallExpression(node)) {
			continue;
		}

		for (const argument of node.arguments) {
			if (!is.isIdentifier(argument)) {
				continue;
			}

			const target = checker.getContextualType(argument);

			if (target) {
				const source = checker.getTypeAtLocation(argument);
				pairs.add(`${source.id}:${target.id}`);
			}
		}
	}

	return pairs;
};

export const comparisons = (index: FileIndex) => {
	const candidates = shapes(index);
	const facts: Fact[] = [];

	if (candidates.length < 2) {
		return facts;
	}

	const pairs = transfers(index);
	const types = candidates.map((entry) => ({
		...entry,
		id: index.checker.getTypeAtLocation(entry.node.name).id,
	}));

	for (const { node, fields, duplicates, id } of types) {
		const [first] = duplicates;
		const file = location(node);

		if (first !== node) {
			facts.push({
				file,
				subject: {
					kind: "matching",
					properties: fields.size,
					exposed: false,
					identical: true,
					names: [node.name.text, first.name.text],
				},
			});
		}

		const bases = types.filter(
			(base) =>
				pairs.has(`${id}:${base.id}`) &&
				base.fields.size < fields.size &&
				[...base.fields].every((field) => fields.has(field)),
		);
		const [base] = bases.sort(
			(left, right) => right.fields.size - left.fields.size,
		);

		if (base) {
			facts.push({
				file,
				subject: {
					kind: "overlap",
					source: fields.size,
					target: base.fields.size,
					names: [node.name.text, base.node.name.text],
				},
			});
		}
	}

	return facts;
};
