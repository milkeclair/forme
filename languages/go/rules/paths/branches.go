package paths

import (
	"go/ast"
	"go/token"
	"go/types"
	"slices"

	"github.com/milkeclair/forme/languages/go/facts"
)

const observed = "return"

type decision struct {
	guards   []facts.Guard
	effect   string
	requires []facts.Guard
}

func (fn *routine) emit(expr ast.Expr, choice decision) {
	cond, ok := ast.Unparen(expr).(*ast.BinaryExpr)
	if !ok || (cond.Op != token.LAND && cond.Op != token.LOR) {
		fn.file.AddFact(fn.file.Location(expr.Pos()), &facts.TestBranch{
			Owner: fn.symbol.FullName(), Condition: fn.condition(expr), Guards: choice.guards, Effect: choice.effect, Requires: choice.requires,
		})

		return
	}

	// 左辺の値が結果を左右するには、右辺が && なら真、|| なら偽である必要がある。
	first := choice
	first.requires = append(slices.Clone(choice.requires), fn.needs(cond.Y, cond.Op)...)
	fn.emit(cond.X, first)
	choice.guards = append(slices.Clone(choice.guards), fn.needs(cond.X, cond.Op)...)
	fn.emit(cond.Y, choice)
}

func (fn *routine) needs(expr ast.Expr, op token.Token) []facts.Guard {
	if nested, ok := ast.Unparen(expr).(*ast.BinaryExpr); ok && nested.Op == op {
		return append(fn.needs(nested.X, op), fn.needs(nested.Y, op)...)
	}

	guard := fn.condition(expr)
	if op == token.LOR {
		guard = invert(guard)
	}

	return []facts.Guard{guard}
}

func (fn *routine) result(expr ast.Expr, guards []facts.Guard) {
	basic, ok := fn.file.TypesInfo.TypeOf(expr).Underlying().(*types.Basic)
	if !ok || basic.Info()&types.IsBoolean == 0 {
		return
	}

	switch item := ast.Unparen(expr).(type) {
	case *ast.BinaryExpr, *ast.UnaryExpr:
		fn.emit(item, decision{guards: guards, effect: effectOf(positive, negative)})

	case *ast.Ident, *ast.SelectorExpr:
		if fn.condition(item).Domain == boolean {
			fn.emit(item, decision{guards: guards, effect: effectOf(positive, negative)})
		}
	}
}

func (fn *routine) branches(stmts []ast.Stmt, guards []facts.Guard) {
	for index, stmt := range stmts {
		switch item := stmt.(type) {
		case *ast.IfStmt:
			next := stmts[index+1:]

			if item.Init != nil {
				guards = append(guards, opaque())
			}

			fn.conditional(item, decision{guards: guards, effect: fn.fallback(item, next)})

			if fn.exitValue(item.Body.List) != unknown {
				guards = append(guards, invert(fn.condition(item.Cond)))
			} else {
				guards = append(guards, opaque())
			}

		case *ast.ReturnStmt:
			if len(item.Results) == 1 {
				fn.result(item.Results[0], guards)
			}

			return

		case *ast.SwitchStmt:
			fn.cases(item, guards)
			guards = append(guards, opaque())

		default:
			guards = append(guards, opaque())
		}
	}
}

func (fn *routine) conditional(stmt *ast.IfStmt, choice decision) {
	fallback := choice.effect

	var alternate []ast.Stmt
	if stmt.Else != nil {
		alternate = []ast.Stmt{stmt.Else}
		if block, ok := stmt.Else.(*ast.BlockStmt); ok {
			alternate = block.List
		}

		fallback = fn.exitValue(alternate)
	}

	yes := fn.exitValue(stmt.Body.List)

	effect := effectOf(yes, fallback)
	if yes != unknown && fallback == observed {
		effect = observed
	}

	fn.emit(stmt.Cond, decision{guards: choice.guards, effect: effect})
	guard := fn.condition(stmt.Cond)
	fn.branches(stmt.Body.List, append(slices.Clone(choice.guards), guard))
	fn.branches(alternate, append(slices.Clone(choice.guards), invert(guard)))
}

func (fn *routine) cases(stmt *ast.SwitchStmt, guards []facts.Guard) {
	if stmt.Init != nil {
		guards = append(guards, opaque())
	}

	for _, node := range stmt.Body.List {
		clause, ok := node.(*ast.CaseClause)
		if !ok {
			continue
		}

		for _, test := range clause.List {
			expr := test
			if stmt.Tag != nil {
				expr = &ast.BinaryExpr{X: stmt.Tag, Op: token.EQL, Y: test}
			}

			effect := uncertain
			if fn.exitValue(clause.Body) != unknown {
				effect = observed
			}

			fn.emit(expr, decision{guards: guards, effect: effect})
			guards = append(slices.Clone(guards), invert(fn.condition(expr)))
		}
	}
}
