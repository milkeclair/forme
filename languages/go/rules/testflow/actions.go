package testflow

import (
	"go/ast"
	"go/token"
	"go/types"

	"github.com/milkeclair/forme/languages/go/facts"
)

// err の確認を呼び出しと一緒に保ち、wsl の err 規約と競合させない。
func (body testBody) guard(expr ast.Expr) bool {
	check, ok := expr.(*ast.BinaryExpr)
	if !ok || check.Op != token.NEQ {
		return false
	}

	errType := types.Universe.Lookup("error").Type()

	return types.Identical(body.file.TypesInfo.TypeOf(check.X), errType) && types.Identical(body.file.TypesInfo.TypeOf(check.Y), types.Typ[types.UntypedNil])
}

func (body testBody) inputs(node ast.Node) map[types.Object]bool {
	inputs := map[types.Object]bool{}
	ast.Inspect(node, func(child ast.Node) bool {
		switch item := child.(type) {
		case *ast.FuncLit:
			return false

		case *ast.Ident:
			if symbol := body.file.TypesInfo.Uses[item]; symbol != nil {
				inputs[symbol] = true
			}
		}

		return true
	})

	return inputs
}

func (body testBody) uses(assign *ast.AssignStmt, inputs map[types.Object]bool) bool {
	for _, lhs := range assign.Lhs {
		name := facts.IdentifierOf(lhs)
		if name != nil && inputs[body.file.TypesInfo.ObjectOf(name)] {
			return true
		}
	}

	return false
}

func (body testBody) produces(expr ast.Expr) bool {
	call, isCall := expr.(*ast.CallExpr)
	if !isCall {
		return false
	}

	fn, ok := body.file.TypesInfo.Uses[facts.IdentifierOf(call.Fun)].(*types.Func)

	return ok && facts.ProjectPath(body.file.Fset.PositionFor(fn.Pos(), false).Filename) != ""
}

// 標準関数による変換やフィールド参照を経由しても、元の代入を探す。
func (body testBody) origins(node ast.Node, end int) []int {
	inputs := body.inputs(node)
	origins := []int{}

	for index := end - 1; index >= 0; index-- {
		assign, ok := body.statements[index].(*ast.AssignStmt)
		if !ok || !body.uses(assign, inputs) {
			continue
		}

		if assign.Tok != token.DEFINE || len(assign.Rhs) != 1 {
			return []int{}
		}

		expr := assign.Rhs[0]
		if body.produces(expr) {
			origins = append(origins, index)
			continue
		}

		for symbol := range body.inputs(expr) {
			inputs[symbol] = true
		}
	}

	return origins
}
