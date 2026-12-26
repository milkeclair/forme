package declarations

import (
	"go/ast"
	"go/types"

	"github.com/milkeclair/forme/languages/go/facts"
	"golang.org/x/tools/go/packages"
)

type definition struct{ symbol *types.Func }

func (decl definition) forwardsUnchanged(pkg *packages.Package, item *ast.FuncDecl) bool {
	isEntry := item.Name.Name == facts.MainName && pkg.Name == facts.MainName
	if item.Name.Name == "init" || isEntry || len(item.Body.List) != 1 {
		return false
	}

	invoke := directCall(item.Body.List[0])
	if invoke == nil {
		return false
	}

	target := localCallee(pkg, invoke)

	sig := decl.symbol.Signature()
	if target == nil || target == decl.symbol || target.Signature().Recv() != nil {
		return false
	}

	if !types.Identical(sig, target.Type()) || len(invoke.Args) != sig.Params().Len() {
		return false
	}

	for idx, arg := range invoke.Args {
		if id, ok := arg.(*ast.Ident); !ok || pkg.TypesInfo.Uses[id] != sig.Params().At(idx) {
			return false
		}
	}

	return true
}

func directCall(statement ast.Stmt) *ast.CallExpr {
	var expr ast.Expr

	switch stmt := statement.(type) {
	case *ast.ReturnStmt:
		if len(stmt.Results) == 1 {
			expr = stmt.Results[0]
		}

	case *ast.ExprStmt:
		expr = stmt.X
	}

	invoke, _ := expr.(*ast.CallExpr)

	return invoke
}
