package paths

import (
	"encoding/json"
	"go/ast"

	"github.com/milkeclair/forme/languages/go/facts"
)

// RTA はテストから呼べることだけを示す。入力と検証が追えなければ不足を断定しない。
func unresolved(report *facts.Report, funcs declarations) {
	targets := map[string]bool{}
	seen := map[string]bool{}

	for _, item := range report.Facts {
		switch info := item.(type) {
		case *facts.TestBranch:
			targets[info.Owner] = true

		case *facts.TestCall:
			seen[info.Target] = true
		}
	}

	positions := map[string]string{}

	for name, fn := range funcs {
		if targets[name] && !seen[name] {
			positions[fn.file.Location(fn.decl.Name.Pos())] = name
		}
	}

	for _, item := range report.Facts {
		usage, ok := item.(*facts.FunctionUsage)
		if !ok || !usage.Calls.Tests {
			continue
		}

		if target, isKnown := positions[usage.File]; isKnown {
			report.AddFact(usage.File, &facts.TestCall{Target: target, Inputs: []string{}, Guards: []facts.Guard{opaque()}, Check: uncertain, Expected: unknown})
		}
	}
}

// 早期 return の後に異なる戻り値が複数残る場合、単一の期待値に固定しない。
func (fn *routine) later(body []ast.Stmt, yes string) string {
	if yes == unknown || len(body) == 0 {
		return unknown
	}

	tail := fn.exitValue(body[len(body)-1:])
	if tail != unknown && tail != yes {
		return observed
	}

	return unknown
}

func (fn *routine) fallback(stmt *ast.IfStmt, next []ast.Stmt) string {
	if value := fn.exitValue(next); value != unknown {
		return value
	}

	return fn.later(next, fn.exitValue(stmt.Body.List))
}

func (fn *routine) exitValue(body []ast.Stmt) string {
	if len(body) == 0 {
		return unknown
	}

	switch item := body[0].(type) {
	case *ast.ReturnStmt:
		if len(item.Results) == 0 {
			return unknown
		}

		return fn.resultValue(item)

	case *ast.ExprStmt:
		if call, ok := item.X.(*ast.CallExpr); ok {
			builtin, isBuiltin := builtinOf(fn.file.TypesInfo, call)
			if isBuiltin && builtin.Name() == "panic" {
				return thrown
			}
		}
	}

	return unknown
}

func (fn *routine) resultValue(item *ast.ReturnStmt) string {
	value := item.Results[len(item.Results)-1]
	if call, ok := value.(*ast.CallExpr); ok {
		symbol := fn.resolve(call)
		if symbol != nil && (symbol.FullName() == "errors.New" || symbol.FullName() == "fmt.Errorf") {
			return failure
		}
	}

	return fn.literal(value)
}

func effectOf(yes, no string) string {
	if yes == unknown || no == unknown {
		return uncertain
	}

	if yes == no {
		return "none"
	}

	encoded, err := json.Marshal([]string{yes, no})
	if err != nil {
		return uncertain
	}

	return string(encoded)
}
