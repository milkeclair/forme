package declarations

import (
	"go/ast"
	"go/token"
	"strings"

	"github.com/milkeclair/forme/languages/go/facts"
)

func CheckDeprecatedUses(files []facts.Source) {
	deprecated := deprecatedPositions(files)

	for _, file := range files {
		for node := range ast.Preorder(file.File) {
			ident, ok := node.(*ast.Ident)
			if !ok {
				continue
			}

			// 別パッケージの参照は staticcheck が診断する。
			symbol := file.TypesInfo.Uses[ident]
			if symbol == nil || symbol.Pkg() != file.Types {
				continue
			}

			declaration := file.Fset.PositionFor(symbol.Pos(), false)
			if deprecated[declaration] {
				file.AddFact(file.Location(ident.Pos()), &facts.Deprecation{Name: ident.Name})
			}
		}
	}
}

func deprecatedPositions(files []facts.Source) map[token.Position]bool {
	// 同名の別宣言を区別し、テスト用パッケージでも元の宣言と照合できるようにする。
	positions := map[token.Position]bool{}

	for _, file := range files {
		for _, name := range deprecatedDeclarations(file.File) {
			positions[file.Fset.PositionFor(name.Pos(), false)] = true
		}
	}

	return positions
}

func deprecatedDeclarations(file *ast.File) []*ast.Ident {
	var deprecated []*ast.Ident

	ast.PreorderStack(file, nil, func(node ast.Node, parents []ast.Node) bool {
		doc, names := declarationInfo(node)
		if len(names) == 0 {
			return true
		}

		if isDeprecated(doc) || isDeprecated(groupDoc(parents)) {
			deprecated = append(deprecated, names...)
		}

		return true
	})

	return deprecated
}

func declarationInfo(node ast.Node) (*ast.CommentGroup, []*ast.Ident) {
	switch decl := node.(type) {
	case *ast.FuncDecl:
		return decl.Doc, []*ast.Ident{decl.Name}

	case *ast.TypeSpec:
		return decl.Doc, []*ast.Ident{decl.Name}

	case *ast.ValueSpec:
		return decl.Doc, decl.Names

	case *ast.Field:
		return decl.Doc, decl.Names
	}

	return nil, nil
}

func groupDoc(parents []ast.Node) *ast.CommentGroup {
	if len(parents) == 0 {
		return nil
	}

	if group, ok := parents[len(parents)-1].(*ast.GenDecl); ok {
		return group.Doc
	}

	return nil
}

func isDeprecated(doc *ast.CommentGroup) bool {
	for paragraph := range strings.SplitSeq(doc.Text(), "\n\n") {
		if strings.HasPrefix(paragraph, "Deprecated:") {
			return true
		}
	}

	return false
}
