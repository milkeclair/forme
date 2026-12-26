package declarations

import (
	"go/ast"
	"go/token"

	"github.com/milkeclair/forme/languages/go/facts"
)

func collectDeclarationRuns(file facts.Source, list []ast.Stmt) {
	count, previousEnd := 0, 0

	for _, stmt := range list {
		line := file.Fset.PositionFor(stmt.Pos(), false).Line
		if line != previousEnd+1 {
			count = 0
		}

		if !declaresVariable(stmt) {
			count = 0
			continue
		}

		count++
		if count > 1 {
			file.AddFact(file.Location(stmt.Pos()), &facts.Spacing{Declarations: count, Line: line})
		}

		previousEnd = file.Fset.PositionFor(stmt.End(), false).Line
	}
}

func declaresVariable(stmt ast.Stmt) bool {
	switch item := stmt.(type) {
	case *ast.AssignStmt:
		return item.Tok == token.DEFINE

	case *ast.DeclStmt:
		decl, ok := item.Decl.(*ast.GenDecl)

		return ok && decl.Tok == token.VAR
	}

	return false
}

func collectFunctionGaps(file facts.Source) {
	var previous *ast.FuncDecl

	for _, decl := range file.File.Decls {
		callable, _ := decl.(*ast.FuncDecl)
		if previous != nil && callable != nil && (!file.IsTest() || !facts.IsTestCase(previous) || !facts.IsTestCase(callable)) {
			start := callable.Pos()
			if callable.Doc != nil {
				start = callable.Doc.Pos()
			}

			line := file.Fset.PositionFor(start, false).Line
			if line == file.Fset.PositionFor(previous.End(), false).Line+1 {
				file.AddFact(file.Location(start), &facts.Spacing{Line: line, Adjacent: true})
			}
		}

		previous = callable
	}
}

func branchBody(stmt ast.Stmt) []ast.Stmt {
	switch clause := stmt.(type) {
	case *ast.CaseClause:
		return clause.Body

	case *ast.CommClause:
		return clause.Body
	}

	return nil
}

func collectCaseGaps(file facts.Source, list []ast.Stmt) {
	for index, current := range list {
		if index == 0 {
			continue
		}

		body := branchBody(list[index-1])
		if len(body) == 0 {
			continue
		}

		last := body[len(body)-1]
		if jump, ok := last.(*ast.BranchStmt); ok && jump.Tok == token.FALLTHROUGH {
			continue
		}

		span := file.Span(last, current)
		if span.Whitespace && span.Line == span.Previous+1 {
			file.AddFact(file.Location(current.Pos()), &facts.Neighbors{Line: span.Line, Before: "branch", After: "branch"})
		}
	}
}
