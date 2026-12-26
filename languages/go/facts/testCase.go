package facts

import (
	"go/ast"
	"strings"
	"unicode"
	"unicode/utf8"
)

func IsTestCase(decl *ast.FuncDecl) bool {
	if decl == nil || decl.Recv != nil || decl.Body == nil {
		return false
	}

	name := decl.Name.Name
	for _, prefix := range []string{"Test", "Benchmark", "Example", "Fuzz"} {
		rest, isFound := strings.CutPrefix(name, prefix)

		first, _ := utf8.DecodeRuneInString(rest)
		if isFound && !unicode.IsLower(first) {
			return true
		}
	}

	return false
}
