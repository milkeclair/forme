import { expect, onTestFinished, test } from "bun:test";
import { execFileSync } from "node:child_process";
import { runProcess } from "./run";

const parent = `
 const { spawn } = require("node:child_process");
 const child = spawn(process.execPath, ["-e", process.argv[1]], {
   stdio: ["ignore", "pipe", "ignore"],
 });

 child.stdout.once("data", bytes => {
   require("node:fs").writeSync(1, child.pid + " " + bytes);
   process.kill(process.pid, "SIGTERM");
 });
`;

const worker = `
 const child = require("node:child_process").spawn("sleep", ["10"], {
   detached: true,
   stdio: "ignore",
 });
 console.log(child.pid);
`;

const running = (ids: number[]) => {
	const processes = execFileSync("/bin/ps", ["-axo", "pid=,stat="], {
		encoding: "utf8",
	});

	return processes
		.trim()
		.split("\n")
		.filter((line) => {
			const [pid, condition] = line.trim().split(/\s+/);

			return ids.includes(Number(pid)) && !condition.startsWith("Z");
		});
};

test.skipIf(process.platform === "win32")(
	"中断したコマンドの子と別グループの孫をテスト終了時に停止する",
	() => {
		const result = runProcess(["node", "-e", parent, worker], {
			cwd: process.cwd(),
		});
		const ids = result.stdout.toString().trim().split(/\s+/).map(Number);

		onTestFinished(async () => {
			const interval = 20;
			const retries = 25;

			for (const _ of Array.from({ length: retries }).keys()) {
				if (!running(ids).length) {
					break;
				}

				await Bun.sleep(interval);
			}

			expect(running(ids)).toEqual([]);
		});

		expect(result.signalCode).toBe("SIGTERM");
		expect(ids).toHaveLength(2);
	},
);
