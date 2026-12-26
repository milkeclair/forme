import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { runProcess } from "../../tests/run";

const client = `package main

import (
 "net/http"
 "example.com/check/transport"
)

func request() (*http.Response, error) { return http.Get("https://example.org") }

func consume(resp *http.Response) error { return transport.Release(resp) }

func main() {
 closed, err := request()
 if err != nil { return }
 _ = consume(closed)

 leaked, err := request()
 if err != nil { return }
 println(leaked.StatusCode)

 conditional, err := request()
 if err != nil { return }
 if conditional.StatusCode == http.StatusOK { _ = consume(conditional) }

 replaced, err := request()
 if err != nil { return }
 replace(replaced)
 _ = consume(replaced)
}

func replace(resp *http.Response) {
 resp.Body = http.NoBody
}
`;

const failure = `package main

import "testing"

func TestFailure(t *testing.T){
 resp,err:=request()
 if resp!=nil || err==nil { t.Fatal(resp,err) }
}
`;

const timeout = 60_000;

test(
	"解放を委譲した応答とnilを要求するテストを区別し、解放漏れは残す",
	() => {
		const cwd = mkdtempSync(join(tmpdir(), "forme-body-"));

		try {
			mkdirSync(join(cwd, "transport"));
			writeFileSync(
				join(cwd, "go.mod"),
				"module example.com/check\n\ngo 1.27.0\n",
			);
			writeFileSync(
				join(cwd, "forme.json"),
				JSON.stringify({ go: { engines: ["golangci-lint"] } }),
			);
			writeFileSync(join(cwd, "main.go"), client);
			writeFileSync(join(cwd, "main_test.go"), failure);
			writeFileSync(
				join(cwd, "transport/close.go"),
				'package transport\nimport "net/http"\nfunc Release(resp *http.Response) error {return resp.Body.Close()}\n',
			);

			const result = runProcess(
				["node", resolve("dist/forme.js"), "check", "go"],
				{ cwd },
			);
			const logs = result.stderr.toString();
			const leaks = logs
				.split("\n")
				.filter((line) => line.includes("(bodyclose)"));

			expect(result.exitCode, logs).toBe(1);
			const expected = ["leaked", "conditional", "replaced"];

			expect(leaks, logs).toHaveLength(expected.length);

			for (const variable of expected) {
				const line =
					client
						.split("\n")
						.findIndex((row) => row.includes(`${variable}, err :=`)) + 1;
				expect(
					leaks.some((message) => message.includes(`main.go:${line}:`)),
				).toBe(true);
			}

			expect(logs).toContain("(noctx)");
		} finally {
			rmSync(cwd, { recursive: true, force: true });
		}
	},
	timeout,
);
