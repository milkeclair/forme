import type { Node, SourceFile } from "typescript/ast";
import {
	getLeadingCommentRanges,
	getTrailingCommentRanges,
} from "typescript/ast/scanner";
import type { Fact } from "../../../../../tooling/policies/subject";
import { location } from "../references/location";

const suppression =
	/^(?:biome-ignore(?:-all|-start)?|@ts-(?:ignore|nocheck))(?=\s|:|$)/;

export const comments = (source: SourceFile) => {
	const text = source.text;
	const facts: Fact[] = [];

	if (!text.includes("biome-ignore") && !text.includes("@ts-")) {
		return facts;
	}

	// トークンの前後だけを調べ、テンプレートや正規表現の中身を除く。
	const positions = new Set<number>([0]);
	const visit = (node: Node) => {
		positions.add(node.getFullStart());
		positions.add(node.end);

		for (const child of node.getChildren()) {
			visit(child);
		}
	};
	visit(source);

	const seen = new Set<number>();

	for (const position of positions) {
		const ranges = [
			...(getLeadingCommentRanges(text, position) ?? []),
			...(getTrailingCommentRanges(text, position) ?? []),
		];

		for (const { pos, end } of ranges) {
			if (seen.has(pos)) {
				continue;
			}

			seen.add(pos);
			const body = text
				.slice(pos, end)
				.replace(/^\/[/*]+/, "")
				.replace(/\*\/$/, "")
				.trimStart();

			if (suppression.test(body)) {
				facts.push({
					file: location(source, pos),
					subject: { kind: "suppression" },
				});
			}
		}
	}

	return facts;
};
