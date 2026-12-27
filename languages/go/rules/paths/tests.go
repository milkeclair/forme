package paths

import (
	"go/ast"
	"go/types"
	"maps"

	"github.com/milkeclair/forme/languages/go/facts"
)

func (scan testScan) walk(body []ast.Stmt) {
	for _, stmt := range body {
		switch item := stmt.(type) {
		case *ast.RangeStmt:
			scan.rangeRows(item)

		case *ast.IncDecStmt:
			scan.bind(item.X, sample{})

		case *ast.AssignStmt:
			scan.assign(item)

		case *ast.ExprStmt:
			scan.value(item.X)

		case *ast.DeclStmt:
			scan.declare(item)

		case *ast.BlockStmt:
			scan.walk(item.List)

		case *ast.IfStmt:
			scan.checkIf(item)

		case *ast.DeferStmt:
			scan.conditional = true

		case *ast.ReturnStmt:
			return
		}
	}
}

func (scan testScan) declare(stmt *ast.DeclStmt) {
	decl, ok := stmt.Decl.(*ast.GenDecl)
	if !ok {
		return
	}

	for _, spec := range decl.Specs {
		values, ok := spec.(*ast.ValueSpec)
		if !ok {
			continue
		}

		for index, expr := range values.Values {
			scan.bind(values.Names[index], scan.value(expr))
		}
	}
}

func (scan testScan) rangeRows(loop *ast.RangeStmt) {
	rows := scan.value(loop.X).rows
	if rows == nil {
		rows = []sample{{}}
		scan.conditional = true
	}

	for _, row := range rows {
		child := scan
		child.locals = maps.Clone(scan.locals)
		child.bind(loop.Value, row)
		child.walk(loop.Body.List)
	}
}

func (scan testScan) invoke(call *ast.CallExpr) sample {
	symbol := scan.resolve(call)
	if symbol == nil {
		variable := scan.file.TypesInfo.Uses[facts.IdentifierOf(call.Fun)]
		symbol = scan.locals[variable].function
	}

	args := make([]sample, len(call.Args))
	for index, arg := range call.Args {
		args[index] = scan.value(arg)
	}

	if symbol == nil {
		if _, isBuiltin := builtinOf(scan.file.TypesInfo, call); !isBuiltin {
			scan.unknownUse(args)
		}

		return sample{}
	}

	if fn := scan.funcs[symbol.FullName()]; fn != nil {
		return scan.localCall(fn, invocation{call, args})
	}

	if symbol.Pkg().Path() == testPackage && symbol.Name() == "Run" {
		scan.subtest(call)

		return sample{}
	}

	return scan.external(symbol, invocation{call, args})
}

func (scan testScan) subtest(call *ast.CallExpr) {
	if len(call.Args) != pairSize {
		return
	}

	if cb, ok := call.Args[1].(*ast.FuncLit); ok {
		scan.locals = maps.Clone(scan.locals)
		scan.testBody(cb.Type, cb.Body)
	}
}

type invocation struct {
	call *ast.CallExpr
	args []sample
}

func (scan testScan) localCall(fn *routine, invoke invocation) sample {
	key := fn.symbol.FullName()
	if scan.stack[key] {
		return sample{}
	}

	scan.stack[key] = true
	defer delete(scan.stack, key)

	child := scan
	child.routine = fn
	child.locals = environment{}

	params := fn.symbol.Signature().Params()
	for index, value := range invoke.args {
		if index < params.Len() {
			child.locals[params.At(index)] = value
		}
	}

	if fn.file.IsTest() {
		child.walk(fn.decl.Body.List)

		return sample{}
	}

	result := scan.observe(fn, invoke)
	child.forward(result)

	if types.Identical(scan.file.TypesInfo.TypeOf(invoke.call), types.Universe.Lookup(failure).Type()) {
		return sample{call: result, text: errResult}
	}

	return sample{call: result}
}

func (scan testScan) observe(fn *routine, invoke invocation) *facts.TestCall {
	inputs := make([]string, len(invoke.args))
	for index, arg := range invoke.args {
		inputs[index] = arg.input()
		if fn.lengths[index] {
			inputs[index] = arg.length()
		}
	}

	guards := []facts.Guard{}
	if scan.conditional {
		guards = append(guards, opaque())
	}

	event := &facts.TestCall{Target: fn.symbol.FullName(), Inputs: inputs, Check: discard, Expected: unknown, Guards: guards}
	scan.file.AddFact(scan.file.Location(invoke.call.Pos()), event)

	return event
}

func (scan testScan) bind(expr ast.Expr, value sample) {
	if field, ok := expr.(*ast.SelectorExpr); ok {
		scan.bind(field.X, sample{})

		return
	}

	if name, ok := expr.(*ast.Ident); ok {
		scan.locals[scan.file.TypesInfo.ObjectOf(name)] = value
	}
}
