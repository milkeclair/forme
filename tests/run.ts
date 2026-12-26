import { onTestFinished } from "bun:test";
import { execFileSync } from "node:child_process";

const signal = (group: number, name: NodeJS.Signals) => {
	try {
		process.kill(-group, name);

		return true;
	} catch (error) {
		if (
			!(error instanceof Error && "code" in error && error.code === "ESRCH")
		) {
			throw error;
		}

		return false;
	}
};

// go/packages は go コマンドを別グループで起動する。
const children = (group: number) => {
	const table = execFileSync("/bin/ps", ["-axo", "pid=,ppid=,pgid="], {
		encoding: "utf8",
	});
	const rows = table
		.trim()
		.split("\n")
		.map((line) => line.trim().split(/\s+/).map(Number));
	const groups = new Set([group]);

	for (const current of groups) {
		const parents = new Set(
			rows.filter(([, , owner]) => owner === current).map(([pid]) => pid),
		);

		for (const [pid, parent, owner] of rows) {
			if (owner > 1 && pid === owner && parents.has(parent)) {
				groups.add(owner);
			}
		}
	}

	groups.delete(group);

	return [...groups].reverse();
};

const cleanup = (group: number) => {
	if (!signal(group, "SIGSTOP")) {
		return;
	}

	try {
		for (const child of children(group)) {
			signal(child, "SIGKILL");
		}
	} finally {
		signal(group, "SIGKILL");
	}
};

export const runProcess = (
	command: string[],
	options: { cwd: string; env?: NodeJS.ProcessEnv },
) => {
	const detached = process.platform !== "win32";
	const result = Bun.spawnSync(command, { ...options, detached });

	if (detached && result.signalCode && result.pid > 1) {
		// 時間切れになったテスト内では Bun が後処理の ps まで終了させる。
		onTestFinished(() => cleanup(result.pid));
	}

	return result;
};
