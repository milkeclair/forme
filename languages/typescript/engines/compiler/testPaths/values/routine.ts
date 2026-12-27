import type { Node } from "typescript/ast";
import * as is from "typescript/ast/is";
import type { Checker } from "typescript/sync";
import { location } from "../../references/location";
import { namedFunction } from "../../references/namedFunction";
import { original } from "../../references/original";
import { symbolsFor } from "../../types/symbolsFor";

export type Routine = NonNullable<ReturnType<typeof namedFunction>> & {
	checker: Checker;
	owner: string;
};

export const routine = (node: Node, checker: Checker): Routine | undefined => {
	const name =
		is.isIdentifier(node) || is.isPropertyAccessExpression(node)
			? node
			: undefined;
	const decl = name
		? original(
				checker,
				symbolsFor(checker).at(name),
			)?.valueDeclaration?.resolve()
		: node;
	const item = namedFunction(decl);

	if (item?.fn.body) {
		return {
			...item,
			checker,
			owner: `${item.name.text}@${location(item.name)}`,
		};
	}
};
