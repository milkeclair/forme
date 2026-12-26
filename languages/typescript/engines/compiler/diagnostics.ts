import { relative } from "node:path";
import type { Diagnostic } from "typescript/sync";
import type { Finding } from "../../../../tooling/diagnostics/report";

export const diagnostics = (items: readonly Diagnostic[]): Finding[] => {
	return items.map(({ fileName, startPosition, code, text }) => {
		const file = fileName ? relative(process.cwd(), fileName) : "tsconfig";
		const position = startPosition
			? `:${startPosition.line + 1}:${startPosition.character + 1}`
			: "";

		return {
			file: file + position,
			rule: `TS${code}`,
			message: text,
		};
	});
};
