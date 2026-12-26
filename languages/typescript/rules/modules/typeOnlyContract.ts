import { basename } from "node:path";
import type { Fact } from "../../../../tooling/policies/subject";
import type { Graph } from "../../engines/compiler/graph/inspect";
import { typeOnly } from "../../engines/compiler/graph/typeOnly";

export const typeOnlyContract = ({ modules }: Pick<Graph, "modules">) => {
	return [...modules].map<Fact>(([file, { index }]) => ({
		file,
		subject: {
			kind: "moduleFile",
			name: basename(file),
			typeOnly: index.source.statements.every(typeOnly),
		},
	}));
};
