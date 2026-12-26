package aggregation

import "go/ast"

func (scan flow) branch(statement ast.Stmt) []flow {
	switch item := statement.(type) {
	case *ast.IfStmt:
		return scan.conditional(item)

	case *ast.TypeSwitchStmt:
		scan.invalidate(item.Assign)

		return scan.cases(&ast.SwitchStmt{Body: item.Body, Init: item.Init})

	case *ast.SwitchStmt:
		return scan.cases(item)

	case *ast.ForStmt:
		return scan.loop(item)

	case *ast.RangeStmt:
		scan.invalidate(item.X)

		if variable, ok := item.Value.(*ast.Ident); ok && scan.record(variable) {
			scan.locals[scan.file.TypesInfo.ObjectOf(variable)] = scan.combine(nil)
		}

		return scan.run(item.Body.List)
	}

	scan.invalidate(statement)

	return []flow{scan}
}

func (scan flow) cases(item *ast.SwitchStmt) []flow {
	if item.Init != nil {
		scan.invalidate(item.Init)
	}

	if item.Tag != nil {
		scan.invalidate(item.Tag)
	}

	var paths []flow
	needsFallback := true

	for _, node := range item.Body.List {
		clause, ok := node.(*ast.CaseClause)
		if !ok {
			continue
		}

		needsFallback = needsFallback && clause.List != nil
		for _, expr := range clause.List {
			scan.invalidate(expr)
		}

		paths = append(paths, scan.copy().run(clause.Body)...)
	}

	if needsFallback {
		paths = append(paths, scan)
	}

	return paths
}

func (scan flow) loop(item *ast.ForStmt) []flow {
	if item.Cond != nil {
		scan.invalidate(item.Cond)
	}

	if item.Init != nil {
		scan.invalidate(item.Init)
	}

	if item.Post != nil {
		scan.invalidate(item.Post)
	}

	return scan.run(item.Body.List)
}

func (scan flow) conditional(item *ast.IfStmt) []flow {
	scan.condition(item.Cond)

	if item.Init != nil {
		scan.invalidate(item.Init)
	}

	positive := scan.copy().run(item.Body.List)
	if item.Else != nil {
		return append(positive, scan.step(item.Else)...)
	}

	return append(positive, scan)
}
