import { expect, test } from "bun:test";
import { record } from "./record";

test("設定のルートにはオブジェクトだけを受け付ける", () => {
	expect(record({})).toBe(true);
	expect(record({ typescript: {} })).toBe(true);
	expect(record(null)).toBe(false);
	expect(record([])).toBe(false);
	expect(record("config")).toBe(false);
});
