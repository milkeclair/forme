package declarations

import (
	"crypto/sha256"
	"fmt"
	"go/ast"
	"go/scanner"
	"go/token"
	"go/types"
	"strconv"
	"strings"

	"github.com/milkeclair/forme/languages/go/facts"
	"golang.org/x/tools/go/packages"
)

func (decl definition) fingerprint(file facts.Source, item *ast.FuncDecl) string {
	if item.Type.TypeParams != nil {
		return ""
	}

	var result strings.Builder

	// 本番の処理をテスト側で独立に再現したものは統合対象にしない。
	if file.IsTest() {
		result.WriteString("test:")
	}

	sig := decl.symbol.Signature()
	if sig.Recv() != nil {
		result.WriteString(sig.Recv().Type().String())
	}

	for _, tuple := range []*types.Tuple{sig.Params(), sig.Results()} {
		for variable := range tuple.Variables() {
			result.WriteString(variable.Type().String() + ";")
		}

		result.WriteString("|")
	}

	result.WriteString(normalizedBody(file, item))

	return fmt.Sprintf("%x", sha256.Sum256([]byte(result.String())))
}

func normalizedNames(pkg *packages.Package, item *ast.FuncDecl) map[int]string {
	ids := map[types.Object]string{}
	names := map[int]string{}
	source := pkg.Fset.File(item.Pos())

	for node := range ast.Preorder(item) {
		ident, ok := node.(*ast.Ident)
		if !ok {
			continue
		}

		symbol := pkg.TypesInfo.ObjectOf(ident)
		if symbol == nil {
			continue
		}

		// 局所変数の改名は同一視し、フィールドや呼び出し先は区別する。
		variable, isVariable := symbol.(*types.Var)

		isLocal := symbol.Pos() >= item.Pos() && symbol.Pos() < item.End()
		if isVariable && !variable.IsField() && isLocal {
			if ids[symbol] == "" {
				ids[symbol] = "$" + strconv.Itoa(len(ids))
			}

			names[source.Offset(ident.Pos())] = ids[symbol]
		} else if symbol.Pkg() != nil {
			names[source.Offset(ident.Pos())] = symbol.Pkg().Path() + "." + symbol.Name()
		}
	}

	return names
}

func normalizedBody(file facts.Source, item *ast.FuncDecl) string {
	names := normalizedNames(file.Package, item)
	source := file.Fset.File(item.Pos())
	var result strings.Builder

	start, end := source.Offset(item.Body.Pos()), source.Offset(item.Body.End())
	var scan scanner.Scanner
	body := token.NewFileSet().AddFile(file.Path, -1, end-start)
	scan.Init(body, []byte(file.Text[start:end]), nil, 0)

	for {
		pos, kind, value := scan.Scan()
		if kind == token.EOF {
			break
		}

		if name := names[start+body.Offset(pos)]; name != "" {
			value = name
		}

		fmt.Fprintf(&result, "%d:%q ", kind, value)
	}

	return result.String()
}
