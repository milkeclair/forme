import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { goRules } from "../../languages/go/config/rules";
import { typescriptRules } from "../../languages/typescript/config/rules";
import biome from "../../languages/typescript/engines/biome/base.json";
import { record } from "../config/record";
import { catalog } from "../policies/catalog";
import { reasons } from "./reasons";
import forme from "./reasons/forme.json";
import golangci from "./reasons/go.json";

test("共通規約と各言語の登録名に採用理由が過不足なく対応する", () => {
	const active = new Set([
		...catalog.common,
		...goRules,
		...catalog.lean,
		...typescriptRules(),
	]);

	expect(new Set(Object.keys(forme))).toEqual(active);
});

test("Biomeで明示した規約には診断の完全名で理由を引ける", () => {
	for (const [group, items] of Object.entries(biome.linter.rules)) {
		for (const name of Object.keys(items)) {
			const rule = `lint/${group}/${name}`;
			expect(reasons.has(rule), rule).toBe(true);
		}
	}
});

test("Goの検査と整形の設定に採用理由が過不足なく対応する", () => {
	const source = readFileSync(
		"languages/go/engines/golangci/config.yml",
		"utf8",
	);
	const config: unknown = Bun.YAML.parse(source);

	if (!record(config)) {
		throw Error("Goの設定を読み込めません。");
	}

	const active = [config.linters, config.formatters].flatMap((section) => {
		if (!record(section) || !Array.isArray(section.enable)) {
			throw Error("有効な検査・整形ツールを取得できません。");
		}

		return section.enable;
	});

	expect(new Set(Object.keys(golangci))).toEqual(new Set(active));
});

test("空の理由や規約名だけの説明を登録できない", () => {
	for (const [rule, why] of reasons) {
		expect(why.trim(), rule).not.toBe("");
		expect(why.trim(), rule).not.toBe(rule);
	}
});
