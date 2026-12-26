package aggregation

import (
	"go/ast"
	"go/types"
	"maps"

	"github.com/milkeclair/forme/languages/go/facts"
)

const maxPaths = 64

type flow struct {
	block
	target   types.Object
	overflow bool
}

func (scan flow) copy() flow {
	scan.aliases = maps.Clone(scan.aliases)
	scan.locals = maps.Clone(scan.locals)

	return scan
}

func (scan flow) mentions(node ast.Node) bool {
	if scan.target == nil {
		return true
	}

	for child := range ast.Preorder(node) {
		if name, ok := child.(*ast.Ident); ok && scan.file.TypesInfo.ObjectOf(name) == scan.target {
			return true
		}
	}

	return false
}

func (scan flow) run(statements []ast.Stmt) []flow {
	paths := []flow{scan}

	for _, statement := range statements {
		var next []flow
		for _, path := range paths {
			next = append(next, path.step(statement)...)
			if len(next) > maxPaths {
				scan.overflow = true

				return []flow{scan}
			}
		}

		paths = next
	}

	return paths
}

func (scan flow) paths(before []ast.Stmt, expr ast.Expr) []facts.GenerationPath {
	paths := scan.run(before)
	if len(paths) == 0 {
		return []facts.GenerationPath{unresolved("分岐の組み合わせを追跡できません。")}
	}

	results := make([]facts.GenerationPath, 0, len(paths))
	for _, path := range paths {
		if path.overflow {
			results = append(results, unresolved("分岐が多すぎます。"))
			continue
		}

		results = append(results, path.trace(expr))
	}

	return results
}

func (scan flow) step(statement ast.Stmt) []flow {
	switch item := statement.(type) {
	case *ast.AssignStmt:
		scan.assign(item)

	case *ast.DeclStmt:
		scan.declare(item)

	case *ast.ReturnStmt:
		return nil

	case *ast.BlockStmt:
		return scan.run(item.List)

	case *ast.ExprStmt:
		if !scan.sorting(item) {
			scan.invalidate(item)
		}

	default:
		if scan.mentions(item) {
			return scan.branch(item)
		}

		scan.invalidate(item)
	}

	return []flow{scan}
}
