import type { Node } from "typescript/ast";
import * as is from "typescript/ast/is";
import type {
	Fact,
	PathGuard,
} from "../../../../../../tooling/policies/subject";
import { location } from "../../references/location";
import { unwrap } from "../../references/unwrap";
import type { Routine } from "../values/routine";
import { guard } from "./guard";
import { outcome } from "./outcome";
import { type Guard, unknown } from "./unknown";

interface Result {
	guards: Guard[];
	effect: string;
	requires?: Guard[];
}

// 左辺の判定を変えても最終結果が変わらない場合、そのテストでは左辺を検証できない。
const sensitive = (
	input: Node,
	context: { task: Routine; token: string },
): Guard[] => {
	const node = unwrap(input);

	if (
		is.isBinaryExpression(node) &&
		node.operatorToken.getText() === context.token
	) {
		return [
			...sensitive(node.left, context),
			...sensitive(node.right, context),
		];
	}

	const item = guard(node, context.task);

	return [context.token === "&&" ? item : { ...item, truth: !item.truth }];
};

const flatten = (guards: Guard[]) => {
	const result: PathGuard[] = [];

	for (const { operand, ...rest } of guards) {
		result.push({ ...operand, ...rest });
	}

	return result;
};

export const decision = (task: Routine, facts: Fact[]) => {
	const emit = (node: Node, path: Result & { condition: Guard }) => {
		const { operand, ...test } = path.condition;
		facts.push({
			file: location(node),
			subject: {
				kind: "testBranch",
				owner: task.owner,
				effect: path.effect,
				guards: flatten(path.guards),
				requires: path.requires && flatten(path.requires),
				condition: { ...operand, ...test },
			},
		});
	};

	const split = (input: Node, path: Result): Guard => {
		const node = unwrap(input);

		if (is.isBinaryExpression(node)) {
			const token = node.operatorToken.getText();

			if (token === "&&" || token === "||") {
				const requires = sensitive(node.right, { task, token });
				split(node.left, {
					...path,
					requires: [...(path.requires ?? []), ...requires],
				});
				const guards = [
					...path.guards,
					...sensitive(node.left, { task, token }),
				];
				split(node.right, { ...path, guards });

				return unknown;
			}
		}

		const condition = guard(node, task);
		emit(node, { ...path, condition });

		return condition;
	};

	const compare = (
		input: { node: Node; ref: Node; value: string },
		path: Result,
	) => {
		const condition = guard(
			{ ref: input.ref, op: "==", value: input.value },
			task,
		);
		emit(input.node, { ...path, condition });

		return condition;
	};

	return { split, compare, ...outcome(task) };
};
