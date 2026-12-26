import type { Finding } from "../../../tooling/diagnostics/report";
import type { ReviewReport } from "../../../tooling/policies/evaluate";
import { evaluate } from "../../../tooling/policies/evaluate";
import type { Settings } from "../config/load";
import type { deprecated } from "../rules/deprecated/api";
import type { checks } from "../rules/registry";
import { diagnostics } from "./compiler/diagnostics";
import { inspect } from "./compiler/graph/inspect";
import { analyze } from "./compiler/program";
import { surface } from "./compiler/publicSurface/surface";
import { collect } from "./compiler/ruleInputs/collect";

export interface Rules {
	checks: typeof checks;
	deprecated: typeof deprecated;
}

export const compiler = (
	settings: Omit<Settings, "engines">,
	{
		lint,
		record,
		rules,
	}: { rules: Rules; lint: Finding[]; record?: (items: ReviewReport) => void },
) => {
	return analyze(settings.project, (program) => {
		const issues = diagnostics([
			...program.getConfigFileParsingDiagnostics(),
			...program.getProgramDiagnostics(),
			...program.getGlobalDiagnostics(),
			...program.getSyntacticDiagnostics(),
			...program.getSemanticDiagnostics(),
		]);

		if (!issues.length) {
			const graph = inspect(program, settings);
			issues.push(
				...lint,
				...evaluate([...collect(graph), ...rules.checks(graph)], {
					outputs: settings.roots.generated,
					review: record
						? { ...settings.modules, surface: surface(graph) }
						: undefined,
					record,
				}),
			);
		} else {
			issues.push(...lint);
		}

		if (settings.levels.get("deprecated/api") !== "off") {
			issues.push(...rules.deprecated(program));
		}

		return issues;
	});
};
