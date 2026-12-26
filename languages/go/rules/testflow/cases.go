package testflow

import (
	"go/ast"
	"go/token"
	"go/types"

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

	title, isLiteral := call.Args[0].(*ast.BasicLit)
	if (!isLiteral || title.Kind != token.STRING) && !dynamicCase(info, call) {
		return nil
	}

	callback, ok := call.Args[1].(*ast.FuncLit)
	if !ok {
		return nil
	}

	return callback
}
