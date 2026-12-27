import { resolve } from "node:path";
import type { Program } from "typescript/sync";
import type { Finding } from "../../../../tooling/diagnostics/report";
import { diagnostics } from "./diagnostics";
import { runtime } from "./runtime";

export const analyze = (
	project: string,
	inspect: (program: Program) => Finding[],
) => {
	const { API } = runtime();
	const api = new API();

	try {
		const config = api.parseConfigFile(resolve(project));

		if (config.errors.length) {
			return diagnostics(config.errors);
		}

		const program = api.createProgram(config.fileNames, config.options);

		return inspect(program);
	} finally {
		api.close();
	}
};
