import type { Node, Statement, SwitchStatement } from "typescript/ast";
import * as is from "typescript/ast/is";
import type { Fact } from "../../../../../../tooling/policies/subject";
import { unwrap } from "../../references/unwrap";
import { literal } from "../values/literal";
import type { Routine } from "../values/routine";
import { decision } from "./decision";
import type { Guard } from "./unknown";

type Decision = ReturnType<typeof decision>;
interface Path {
	branch: Decision;
	guards: Guard[];
}

const opposite = (condition: Guard) => ({
	...condition,
	truth: !condition.truth,
});

const expression = (input: Node, { branch, guards }: Path) => {
	const node = unwrap(input);

	if (is.isConditionalExpression(node)) {
		const result = branch.effect(node.whenTrue, node.whenFalse);
		const condition = branch.split(node.condition, { guards, effect: result });
		expression(node.whenTrue, { branch, guards: [...guards, condition] });
		expression(node.whenFalse, {
			branch,
			guards: [...guards, opposite(condition)],
		});

		return;
	}

	if (is.isPropertyAccessExpression(node) && node.questionDotToken) {
		branch.compare(
			{ node, ref: node.expression, value: "nullish" },
			{ guards, effect: "return" },
		);

		return;
	}

	if (
		is.isCallExpression(node) &&
		is.isPropertyAccessExpression(node.expression) &&
		node.expression.name.text === "isArray"
	) {
		branch.split(node, { guards, effect: JSON.stringify(["true", "false"]) });
	}

	if (!is.isBinaryExpression(node)) {
		return;
	}

	const token = node.operatorToken.getText();

	if (
		["===", "!==", "==", "!=", "<", ">", "<=", ">=", "&&", "||"].includes(token)
	) {
		branch.split(node, { guards, effect: JSON.stringify(["true", "false"]) });
	}

	if (token === "??") {
		branch.compare(
			{ node, ref: node.left, value: "nullish" },
			{ guards, effect: "return" },
		);
	}
};

const cases = (stmt: SwitchStatement, { branch, guards }: Path) => {
	const ref = stmt.expression;
	const clauses = stmt.caseBlock.clauses;
	const fallback = clauses.find(is.isDefaultClause);

	for (const [index, node] of clauses.entries()) {
		if (!is.isCaseClause(node)) {
			continue;
		}

		const value = literal(node.expression);
		const result =
			index === clauses.length - 1 || clauses[index + 1] === fallback
				? branch.effect(node.statements[0], fallback?.statements[0])
				: "return";
		const condition = branch.compare(
			{ node, ref, value },
			{ guards: [...guards], effect: result },
		);
		guards.push(opposite(condition));
	}
};

const statements = (stmt: Statement) =>
	is.isBlock(stmt) ? stmt.statements : [stmt];

const output = (value: Node | undefined, path: Path) => {
	if (value) {
		expression(value, path);
	}
};

const block = (rows: readonly Statement[], { branch, guards }: Path) => {
	for (const [index, stmt] of rows.entries()) {
		if (is.isReturnStatement(stmt)) {
			output(stmt.expression, { branch, guards });

			return;
		}

		if (is.isThrowStatement(stmt)) {
			return;
		}

		if (is.isSwitchStatement(stmt)) {
			cases(stmt, { branch, guards });

			return;
		}

		if (!is.isIfStatement(stmt)) {
			continue;
		}

		const right = stmt.elseStatement ?? rows[index + 1];
		const result = branch.effect(stmt.thenStatement, right);
		const condition = branch.split(stmt.expression, {
			guards: [...guards],
			effect: result,
		});
		block(statements(stmt.thenStatement), {
			branch,
			guards: [...guards, condition],
		});

		if (stmt.elseStatement) {
			block(statements(stmt.elseStatement), {
				branch,
				guards: [...guards, opposite(condition)],
			});
		}

		if (branch.terminal(stmt.thenStatement) !== "?") {
			guards.push(opposite(condition));
		}
	}
};

export const paths = (task: Routine) => {
	const facts: Fact[] = [];
	const branch = decision(task, facts);
	const body = task.fn.body;

	if (body && is.isBlock(body)) {
		block(body.statements, { branch, guards: [] });
	} else if (body) {
		expression(body, { branch, guards: [] });
	}

	return facts;
};
