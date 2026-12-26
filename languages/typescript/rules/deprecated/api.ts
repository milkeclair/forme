import type { Program } from "typescript/sync";
import type { Fact } from "../../../../tooling/policies/subject";
import { diagnostics } from "../../engines/compiler/diagnostics";

export const deprecated = (program: Program) => {
	const suggestions = program.getSuggestionDiagnostics(
		program.getProject().parsedCommandLine.fileNames,
	);

	return diagnostics(
		suggestions.filter((item) => item.reportsDeprecated),
	).map<Fact>(({ file, message }) => ({
		file,
		subject: { kind: "deprecation", message },
	}));
};
