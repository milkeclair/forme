import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
	closeSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	openSync,
	readFileSync,
	readSync,
	renameSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { basename, join } from "node:path";

type Tool = "analyzer" | "policies" | "golangci-lint";

const directory =
	basename(import.meta.dirname) === "dist"
		? import.meta.dirname
		: join(import.meta.dirname, "../../dist");
const windows = process.platform === "win32";
const suffix = windows ? ".exe" : "";
const architecture = windows && process.arch === "arm64" ? "x64" : process.arch;
const platform = `${process.platform}-${architecture}`;

const stable = /^\d+\.\d+\.\d+$/;
const maxBuffer = 268_435_456;

const checksum = (bytes: Buffer) => {
	return createHash("sha256").update(bytes).digest("hex");
};

const chunkSize = 1_048_576;

const fileDigest = (path: string) => {
	const hash = createHash("sha256");
	const chunk = Buffer.allocUnsafe(chunkSize);
	const file = openSync(path, "r");

	try {
		for (;;) {
			const size = readSync(file, chunk);

			if (!size) {
				return hash.digest("hex");
			}

			hash.update(chunk.subarray(0, size));
		}
	} finally {
		closeSync(file);
	}
};

const download = (url: string) => {
	return execFileSync(
		"curl",
		[
			"-q",
			"--proto",
			"=https",
			"--fail",
			"--location",
			"--silent",
			"--show-error",
			"--max-time",
			"180",
			url,
		],
		{ maxBuffer },
	);
};

const lookup = (key: string, pattern = /^[a-f0-9]{64}$/) => {
	const manifest: unknown = JSON.parse(
		readFileSync(join(directory, "native.json"), "utf8"),
	);

	if (manifest && typeof manifest === "object") {
		const value: unknown = Reflect.get(manifest, key);

		if (typeof value === "string" && pattern.test(value)) {
			return value;
		}
	}

	throw Error(`実行ファイルの検証情報がありません: ${key}`);
};

const extract = (folder: string) => {
	const version = lookup("linterVersion", stable);
	const system = windows ? "windows" : process.platform;
	const cpu = architecture === "x64" ? "amd64" : architecture;
	const base = `golangci-lint-${version}-${system}-${cpu}`;
	const file = `${base}.${windows ? "zip" : "tar.gz"}`;

	const digest = lookup(file);
	const bytes = download(
		`https://github.com/golangci/golangci-lint/releases/download/v${version}/${file}`,
	);

	if (checksum(bytes) !== digest) {
		throw Error(`SHA-256 が一致しません: ${file}`);
	}

	const archive = join(folder, file);
	writeFileSync(archive, bytes);

	return execFileSync(
		"tar",
		["-xOf", archive, `${base}/golangci-lint${suffix}`],
		{ maxBuffer },
	);
};

const fetchAsset = (asset: string) => {
	const manifest: unknown = JSON.parse(
		readFileSync(join(directory, "../package.json"), "utf8"),
	);
	const version: unknown =
		manifest &&
		typeof manifest === "object" &&
		Reflect.get(manifest, "version");

	if (typeof version !== "string" || !stable.test(version)) {
		throw Error("forme のバージョンを取得できません。");
	}

	return download(
		`https://github.com/milkeclair/forme/releases/download/v${version}/${asset}`,
	);
};

export const executable = (name: Tool): string => {
	if (existsSync(join(directory, "../policies/lakefile.toml"))) {
		return name === "golangci-lint" ? name : join(directory, name + suffix);
	}

	const asset = `${name}-${platform}${suffix}`;
	const digest = lookup(asset);
	const root = process.env.XDG_CACHE_HOME || join(homedir(), ".cache");
	const cache = join(root, "forme", digest);
	const target = join(cache, name + suffix);

	if (existsSync(target) && fileDigest(target) === digest) {
		return target;
	}

	mkdirSync(cache, { recursive: true });
	const folder = mkdtempSync(join(cache, "install-"));

	try {
		const bytes =
			name === "golangci-lint" ? extract(folder) : fetchAsset(asset);

		if (checksum(bytes) !== digest) {
			throw Error(`SHA-256 が一致しません: ${asset}`);
		}

		const file = join(folder, name + suffix);
		writeFileSync(file, bytes, { mode: 0o755 });
		renameSync(file, target);

		return target;
	} finally {
		rmSync(folder, { recursive: true, force: true });
	}
};
