import type { Finding } from "../../tooling/diagnostics/report";
import type { ReviewReport } from "../../tooling/policies/evaluate";
import { evaluate } from "../../tooling/policies/evaluate";
import type { Review } from "../../tooling/policies/surface";
import type { FileReport } from "./analyze";
import { graph } from "./graph";

interface Settings extends Omit<Review, "surface"> {
	published: Set<string>;
	record: (items: ReviewReport) => void;
}

export const inspect = (files: FileReport[], settings: Settings): Finding[] => {
	const { facts, surface } = graph(files, settings);
	const { groups, intents, record } = settings;

	return evaluate(facts, {
		outputs: [],
		record,
		review: { groups, intents, surface, separations: settings.separations },
	});
};
