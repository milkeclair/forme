import { spawnSync } from "node:child_process";
import { closeSync, openSync, readFileSync, unlinkSync } from "node:fs";
import { temporary } from "./temporary";

interface Options {
	cwd?: string;
	env?: NodeJS.ProcessEnv;
	input?: string;
	inheritError?: boolean;
}

interface Channel {
	read: number;
	write: number;
}

interface Streams {
	input: number;
	output: Channel;
	error: Channel;
}

const ownerOnly = 0o600;

// macOS の同期パイプで大きな入力が停止するため、標準入力もファイルから渡す。
const streams = <T>(input: string, run: (streams: Streams) => T) =>
	temporary({ file: "stdin", content: input }, (path) => {
		const handles: number[] = [];
		const open = (file: string, mode: string) => {
			const fd = openSync(file, mode, ownerOnly);
			handles.push(fd);

			return fd;
		};

		const reader = (file: string) => {
			const read = open(file, "r");

			if (process.platform !== "win32") {
				unlinkSync(file);
			}

			return read;
		};

		const channel = (file: string) => ({
			write: open(file, "wx"),
			read: reader(file),
		});

		try {
			return run({
				input: reader(path),
				output: channel(`${path}.out`),
				error: channel(`${path}.err`),
			});
		} finally {
			for (const fd of handles) {
				closeSync(fd);
			}
		}
	});

export const capture = (
	[command, ...args]: string[],
	options: Options = {},
) => {
	const { input, inheritError, ...processOptions } = options;

	return streams(input ?? "", ({ input: stdin, output, error }) => {
		const result = spawnSync(command, args, {
			...processOptions,
			stdio: [stdin, output.write, inheritError ? "inherit" : error.write],
		});

		if (result.error) {
			throw result.error;
		}

		if (result.status === null) {
			throw Error(`${command} がシグナル ${result.signal} で終了しました。`);
		}

		return {
			status: result.status,
			stdout: readFileSync(output.read, "utf8"),
			stderr: readFileSync(error.read, "utf8"),
		};
	});
};
