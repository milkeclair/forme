import type { Statement } from "typescript/ast";

export const span = (current: Statement, previous?: Statement) => {
	const source = current.getSourceFile();
	const start = current.getStart();
	const line = source.getLineAndCharacterOfPosition(start).line + 1;

	if (!previous) {
		return { previous: 0, line, whitespace: false };
	}

	return {
		previous: source.getLineAndCharacterOfPosition(previous.end).line + 1,
		line,
		whitespace: /^[ \t\r\n]*$/.test(source.text.slice(previous.end, start)),
	};
};
