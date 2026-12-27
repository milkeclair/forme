type FunctionInfo = {
	kind: "function";
	key: string;
	parameters: number;
	hasFixedParameters: boolean;
	statements: number;
	signature: string;
	wrapper: boolean;
};

type Dependency = {
	kind: "import" | "fileImport";
	source: string;
	target: string;
	groups: string[];
	visibility: { entry: boolean; declared: boolean };
	test: boolean;
	typeOnly: boolean;
};

type Helper = {
	kind: "helper";
	scope?: { file: string; consumer: string; groups: string[] };
	lines: number;
	statements: number;
	consumers: number;
	merged: number;
};

type ShapeRole = "model" | "input" | "output" | "usage";

type Reachability = { production: boolean; tests: boolean };

type FunctionUsage = {
	kind: "functionUsage";
	name: string;
	owner: Reachability;
	calls: Reachability;
	exported: boolean;
};

type TestPhase = "arrange" | "act" | "consume" | "testCase";

export interface TestGap {
	kind: "testGap";
	before: TestPhase;
	after: TestPhase;
	confirmed: boolean;
	reason: string;
}

interface CallForm {
	chained: boolean;
	inlineCall: boolean;
	hasInput: boolean;
	conditional: boolean;
	errorGuard: boolean;
}

interface ResultUse {
	origins: number[];
	helpers: number[];
	form: CallForm;
}

interface TestLine {
	kind: "testLine";
	span: { previous: number; line: number; whitespace: boolean };
	subtest: boolean;
	use?: ResultUse;
	bindings: number[];
}

interface Matching {
	kind: "matching";
	properties: number;
	identical: boolean;
	exposed: boolean;
	names?: string[];
}

interface ExportUse {
	kind: "bindingUse" | "memberUse";
	name: string;
	shipped: boolean;
	published: boolean;
	referenced: boolean;
	tested: boolean;
}

interface PackageUse {
	kind: "packageUse";
	name: string;
	imported: boolean;
	typeUse: boolean;
	configured: boolean;
	command: boolean;
}

export interface PathGuard {
	property?: string;
	slot: number;
	op: string;
	value: string;
	truth: boolean;
	domain: string;
}

export interface TestBranch {
	kind: "testBranch";
	owner: string;
	condition: PathGuard;
	requires?: PathGuard[];
	guards: PathGuard[];
	effect: string;
}

export interface TestCall {
	kind: "testCall";
	target: string;
	inputs: string[];
	check: string;
	expected: string;
	guards: PathGuard[];
}

type Subject =
	| TestBranch
	| TestCall
	| { kind: "flag"; name: string }
	| { kind: "inlineFields"; count: number }
	| { kind: "postulate"; name: string }
	| { kind: "proofUses"; name: string; dependencies: string[] }
	| ExportUse
	| PackageUse
	| { kind: "sourceUse"; shipped: boolean; support: boolean; tested: boolean }
	| {
			kind: "methods";
			names: string[];
			selections: string[][];
			published: boolean;
	  }
	| { kind: "contextFactory" }
	| { kind: "renamed"; name: string; target: string }
	| { kind: "moduleFile"; name: string; typeOnly: boolean }
	| { kind: "neighbors"; before: string; after: string }
	| { kind: "extraBlank" }
	| { kind: "conclusion"; depth: number }
	| { kind: "hypothesis"; typed: boolean }
	| { kind: "simplify"; onlyFlag: boolean }
	| { kind: "props"; name: string; properties: number; repeated: boolean }
	| Matching
	| { kind: "overlap"; source: number; target: number; names: string[] }
	| { kind: "deprecation"; name: string }
	| { kind: "deprecation"; message: string }
	| { kind: "moduleDiff"; status: number; diff: string }
	| { kind: "suppression" }
	| { kind: "depth"; parents: number }
	| { kind: "result"; count: number; trailingError: boolean }
	| { kind: "alias"; simple: boolean; generic: boolean; exposed: boolean }
	| TestLine
	| TestGap
	| { kind: "packageUsage"; name: string; imports: Reachability }
	| FunctionUsage
	| { kind: "identifier"; name: string; single: boolean }
	| { kind: "file"; lines: number }
	| FunctionInfo
	| { kind: "call"; arguments: number; boolean: boolean }
	| { kind: "spacing"; declarations: number; adjacent: boolean }
	| { kind: "shape"; properties: number; unused: number; role: ShapeRole }
	| { kind: "forward"; source: string; target: string; properties: number }
	| Dependency
	| Helper;

export interface Fact {
	file: string;
	line?: number;
	subject: Subject;
}
