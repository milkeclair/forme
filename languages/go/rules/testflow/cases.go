package testflow

import (
	"go/ast"
	"go/token"
	"go/types"
	"strings"

	"github.com/milkeclair/forme/languages/go/facts"
)

type testBody struct {
	file       facts.Source
	statements []ast.Stmt
	params     *ast.FieldList
}

func callOf(stmt ast.Stmt) *ast.CallExpr {
	expr, ok := stmt.(*ast.ExprStmt)
	if !ok {
		return nil
	}

	call, _ := expr.X.(*ast.CallExpr)

	return call
}

func dynamicCase(info *types.Info, call *ast.CallExpr) bool {
	method, ok := info.Uses[facts.IdentifierOf(call.Fun)].(*types.Func)

	return ok && method.Pkg() != nil && method.Pkg().Path() == "testing" && method.Name() == "Run"
}

func nested(info *types.Info, stmt ast.Stmt) *ast.FuncLit {
	call := callOf(stmt)
	if call == nil || len(call.Args) < 2 {
		return nil
	}

	title, literal := call.Args[0].(*ast.BasicLit)
	if (!literal || title.Kind != token.STRING) && !dynamicCase(info, call) {
		return nil
	}

	callback, ok := call.Args[1].(*ast.FuncLit)
	if !ok {
		return nil
	}

	return callback
}

type edge struct {
	previous ast.Node
	current  ast.Node
	gap      facts.Boundary
}

func caseGap() facts.Boundary {
	return facts.Boundary{Before: "testCase", After: "testCase", Confirmed: true, Reason: "同じ階層のテストケースが連続しています。"}
}

func emit(file facts.Source, boundary edge) {
	previous := file.Fset.PositionFor(boundary.previous.End(), false)
	current := file.Fset.PositionFor(boundary.current.Pos(), false)

	gap := facts.TestGap{Boundary: boundary.gap}
	if previous.Line == current.Line || strings.TrimSpace(file.Text[previous.Offset:current.Offset]) != "" {
		gap.Confirmed = false
		gap.Reason = "同一行またはコメントを含むため位置を確定できません。"
	}

	if gap.Confirmed && current.Line == previous.Line+1 {
		gap.Insert = current.Line
		gap.Missing = true
	}

	file.AddFact(file.Location(boundary.current.Pos()), &gap)
}
