package paths

import "go/ast"

func (scan testScan) unknownUse(args []sample) {
	for _, arg := range args {
		scan.verify(arg, check{uncertain, unknown})
	}
}

func comparison(name string, args []sample) sample {
	actual, want := args[1], args[0]
	if actual.call == nil {
		actual, want = want, actual
	}

	mode := "comparison"
	if name == "Diff" {
		mode = "diff"
	}

	return sample{text: mode, call: actual.call, fields: map[string]sample{"expected": want}}
}

func (scan testScan) panics(name string, invoke invocation) {
	for _, arg := range invoke.call.Args {
		callback, ok := arg.(*ast.FuncLit)
		if !ok || len(callback.Body.List) != 1 {
			continue
		}

		stmt, ok := callback.Body.List[0].(*ast.ExprStmt)
		if !ok {
			return
		}

		kind := "throws"
		if name == "NotPanics" {
			kind = "noThrow"
		}

		scan.verify(scan.value(stmt.X), check{kind, unknown})

		return
	}
}

func (scan testScan) bound(call *ast.CallExpr, marker string) bool {
	selector, ok := call.Fun.(*ast.SelectorExpr)

	return ok && scan.value(selector.X).text == marker
}

func (scan testScan) testBody(fn *ast.FuncType, body *ast.BlockStmt) {
	if fn.Params != nil && len(fn.Params.List) == 1 {
		for _, name := range fn.Params.List[0].Names {
			scan.bind(name, sample{text: testPackage})
		}
	}

	scan.walk(body.List)
}
