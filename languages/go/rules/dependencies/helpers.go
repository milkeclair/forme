package dependencies

import (
	"go/ast"
	"go/token"

	"github.com/milkeclair/forme/languages/go/facts"
)

func CollectHelpers(files []facts.Source) {
	consumers := consumerFiles(files)
	for _, file := range files {
		if file.HasConstraints() || len(file.File.Decls) != 1 {
			continue
		}

		decl, ok := file.File.Decls[0].(*ast.FuncDecl)
		if !ok || decl.Recv != nil || decl.Name.IsExported() || decl.Body == nil {
			continue
		}

		position := file.Fset.PositionFor(decl.Name.Pos(), false)
		helperCandidate{file, decl}.collect(files, consumers[position])
	}
}

type helperCandidate struct {
	file facts.Source
	decl *ast.FuncDecl
}

func (item helperCandidate) collect(files []facts.Source, users map[string]bool) {
	file, callable := item.file, item.decl
	for node := range ast.Preorder(callable.Body) {
		if _, isCall := node.(*ast.CallExpr); isCall {
			return
		}
	}

	for _, other := range files {
		if users[other.Path] && other.Path != file.Path && !other.HasConstraints() {
			file.AddFact(file.Path, &facts.Helper{
				Lines:      file.LineCount(),
				Statements: len(callable.Body.List),
				Consumers:  len(users),
				Merged:     file.LineCount() + other.LineCount(),
			})

			return
		}
	}
}

func consumerFiles(files []facts.Source) map[token.Position]map[string]bool {
	consumers := map[token.Position]map[string]bool{}

	for _, file := range files {
		for node := range ast.Preorder(file.File) {
			ident, ok := node.(*ast.Ident)
			if !ok {
				continue
			}

			symbol := file.TypesInfo.Uses[ident]
			if symbol == nil {
				continue
			}

			pos := file.Fset.PositionFor(symbol.Pos(), false)
			if consumers[pos] == nil {
				consumers[pos] = map[string]bool{}
			}

			consumers[pos][file.Path] = true
		}
	}

	return consumers
}
