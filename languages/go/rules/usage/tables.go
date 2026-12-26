package usage

import (
	"go/ast"
	"go/token"
	"go/types"

	"github.com/milkeclair/forme/languages/go/facts"
)

type dispatchTables map[types.Object]*ast.CompositeLit

func (tables dispatchTables) collect(file *ast.File, info *types.Info) {
	ast.PreorderStack(file, nil, func(node ast.Node, parents []ast.Node) bool {
		switch decl := node.(type) {
		case *ast.Ident:
			symbol := info.Uses[decl]
			if isMapVariable(symbol) && !indexedCall(decl, parents) {
				// 再代入や別名経由の変更が可能な場合、初期値だけで公開範囲を決めない。
				tables[symbol] = nil
			}

		case *ast.ValueSpec:
			if len(decl.Names) == 1 && len(decl.Values) == 1 {
				tables.register(info.Defs[decl.Names[0]], decl.Values[0])
			}

		case *ast.AssignStmt:
			if decl.Tok == token.DEFINE && len(decl.Lhs) == 1 {
				tables.register(info.Defs[facts.IdentifierOf(decl.Lhs[0])], decl.Rhs[0])
			}
		}

		return true
	})
}

func isMapVariable(symbol types.Object) bool {
	variable, ok := symbol.(*types.Var)
	if !ok {
		return false
	}

	_, isMap := variable.Type().Underlying().(*types.Map)

	return isMap
}

func indexedCall(name *ast.Ident, parents []ast.Node) bool {
	const callDepth = 2
	if len(parents) < callDepth {
		return false
	}

	index, isIndex := parents[len(parents)-1].(*ast.IndexExpr)
	if !isIndex || index.X != name {
		return false
	}

	call, ok := parents[len(parents)-callDepth].(*ast.CallExpr)

	return ok && call.Fun == index
}

func (tables dispatchTables) register(symbol types.Object, value ast.Expr) {
	literal, ok := ast.Unparen(value).(*ast.CompositeLit)
	if !ok || symbol == nil {
		return
	}

	if _, isPresent := tables[symbol]; !isPresent && isMapVariable(symbol) {
		tables[symbol] = literal
	}
}
