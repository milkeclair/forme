import { invoke } from "../runtime/invoke";
import {
	coverage,
	type OrganizationIssue,
	type Outcome,
	type PathOutcome,
} from "./coverage";
import { type Boundary, type Decision, explain } from "./explain";
import { generated } from "./generated";
import type { Fact, TestGap } from "./subject";
import { encodeReview, type Review } from "./surface";

interface Analysis {
	tests: {
		paths: PathOutcome[];
		gaps: (Omit<TestGap, "kind"> & { id: number })[];
	};
	outcomes: Outcome[];
	organization: OrganizationIssue[];
	diagnostics: Result[];
	layout: Decision[];
	decisions: Decision[];
	fileCycles: string[][];
}

interface Result {
	edit?: { line: number; remove: boolean } | null;
	id: number;
	rule: string;
	message: string;
}

const cycleFinding = (path: string[]) => {
	const sources = path.slice(0, -1);

	return {
		file: path[0],
		rule: "modules/noCycle",
		message: `${path.join(" → ")} の循環依存があります。参照元 ${sources.join(", ")}`,
	};
};

export interface ReviewReport {
	items: Boundary[];
	separations: Review["separations"];
	coverage: ReturnType<typeof coverage>;
}

const summary = (
	review: Review,
	result: Parameters<typeof coverage>[1] & { items: Boundary[] },
): ReviewReport => {
	return {
		items: result.items,
		separations: review.separations,
		coverage: coverage(review.surface, result),
	};
};

interface Context {
	outputs: string[];
	review?: Review;
	record?: (result: ReviewReport) => void;
}

const encode = (facts: Fact[], outputs: string[]) => {
	const input = [];

	for (const [id, { subject, file, line }] of facts.entries()) {
		input.push({
			...subject,
			line,
			id,
			sourceGenerated: outputs.length > 0 && generated(file, outputs),
		});
	}

	return input;
};

const finding = (fact: Fact, { rule, message, edit }: Result) => {
	const { file, subject } = fact;

	if (
		rule === "modules/noAncestorImport" &&
		(subject.kind === "fileImport" || subject.kind === "import")
	) {
		return {
			file,
			edit,
			rule,
			message: `${message} 参照先 ${subject.target || "."}`,
		};
	}

	if (subject.kind === "testGap") {
		const { before, after, reason } = subject;

		return {
			file,
			edit,
			rule,
			message,
			details: { evidence: { before, after, reason } },
		};
	}

	if (subject.kind === "matching" || subject.kind === "overlap") {
		const names = subject.names?.join("、");

		return { file, rule, message: names ? `${names}　${message}` : message };
	}

	const label =
		subject.kind === "props" ||
		subject.kind === "packageUsage" ||
		subject.kind === "functionUsage"
			? `${subject.name} `
			: "";

	return { file, edit, rule, message: `${label}${message}` };
};

const resolveGaps = (facts: Fact[], gaps: Analysis["tests"]["gaps"]) => {
	const resolved = [...facts];

	for (const { id, ...gap } of gaps) {
		resolved[id] = {
			file: facts[id].file,
			subject: { kind: "testGap", ...gap },
		};
	}

	return resolved;
};

export const evaluate = (
	facts: Fact[],
	{ outputs, review, record }: Context,
) => {
	const input = {
		facts: encode(facts, outputs),
		review: review ? encodeReview(review) : null,
	};
	const output = invoke(JSON.stringify(input));
	const response: Analysis = JSON.parse(output);

	const { tests, diagnostics, organization, decisions } = response;
	const resolved = resolveGaps(facts, tests.gaps);
	const results = diagnostics.filter((issue) => issue.id < facts.length);

	const analysis = review
		? explain(review, {
				decisions,
				failed: new Set(
					diagnostics
						.filter((item) => item.rule === "modules/operationBoundary")
						.map((item) => item.id - facts.length),
				),
			})
		: undefined;

	if (analysis && review) {
		const uncertain = organization.filter((item) => item.unknown);
		record?.(
			summary(review, {
				items: analysis.boundaries,
				paths: tests.paths,
				outcomes: response.outcomes,
				facts: resolved,
				uncertain,
			}),
		);
	}

	const findings = results.map((result) =>
		finding(resolved[result.id], result),
	);

	return [
		...findings,
		...response.layout.map(({ directory, errors }) => ({
			rule: "modules/directoryLevel",
			file: directory,
			message: errors.join("\n  "),
		})),
		...(analysis?.findings ?? []),
		...response.fileCycles.map(cycleFinding),
		...organization
			.filter((item) => !item.unknown)
			.map(({ evidence, ...issue }) => ({
				...issue,
				details: { evidence },
			})),
	];
};
