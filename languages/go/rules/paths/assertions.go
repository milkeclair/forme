package paths

import (
	"go/ast"
	"go/token"
	"maps"
)

func (scan testScan) checkIf(stmt *ast.IfStmt) {
	if stmt.Init != nil {
		scan.walk([]ast.Stmt{stmt.Init})
	}

	if scan.fails(stmt.Body.List) {
		scan.compare(stmt.Cond, equal)

		return
	}

	scan.conditional = true
	scan.locals = maps.Clone(scan.locals)
	scan.walk(stmt.Body.List)

	if stmt.Else != nil {
		scan.walk([]ast.Stmt{stmt.Else})
	}
}

func (scan testScan) fails(body []ast.Stmt) bool {
	for _, stmt := range body {
		expr, ok := stmt.(*ast.ExprStmt)
		if !ok {
			return false
		}

		call, ok := expr.X.(*ast.CallExpr)
		if !ok {
			return false
		}

		if builtin, isBuiltin := builtinOf(scan.file.TypesInfo, call); isBuiltin && builtin.Name() == "panic" {
			return true
		}

		symbol := scan.resolve(call)
		if symbol != nil && symbol.Pkg().Path() == testPackage && scan.bound(call, testPackage) {
			switch symbol.Name() {
			case "Fail", "FailNow", "Fatal", "Fatalf", errorMethod, "Errorf":
				return true
			}
		}
	}

	return false
}

func (scan testScan) compare(expr ast.Expr, kind string) {
	switch item := ast.Unparen(expr).(type) {
	case *ast.BinaryExpr:
		if item.Op != token.NEQ && item.Op != token.EQL {
			return
		}

		if item.Op == token.EQL {
			kind = unequal
		}

		left, right := scan.value(item.X), scan.value(item.Y)
		scan.verify(left, check{kind, right.encoded()})
		scan.verify(right, check{kind, left.encoded()})

	case *ast.UnaryExpr:
		if item.Op == token.NOT {
			scan.verify(scan.value(item.X), check{equal, positive})
		}

	default:
		scan.verify(scan.value(expr), check{equal, negative})
	}
}
