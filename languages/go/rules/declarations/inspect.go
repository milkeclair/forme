package declarations

import (
	"go/ast"
	"go/types"
	"strings"

	"github.com/milkeclair/forme/languages/go/facts"
)

func InspectFiles(files []facts.Source) {
	// 登録と宣言が別ファイルでも、検査順に依存しないようにする。
	fixed := collectContracts(files)
	for _, source := range files {
		fixed.inspectFile(source)
	}
}

func (fixed fixedSignatures) inspectFile(file facts.Source) {
	checkSuppressions(file)
	file.AddFact(file.Path, &facts.File{Lines: file.LineCount()})
	collectFunctionGaps(file)

	ast.PreorderStack(file.File, nil, func(node ast.Node, parents []ast.Node) bool {
		switch item := node.(type) {
		case *ast.Ident:
			collectIdentifier(file, item)
			flagBinding{file, item}.local(parents)

		case *ast.FuncType:
			collectInline(file, item.Params)
			collectInline(file, item.Results)

		case *ast.TypeSpec:
			inspectType(file, item)

		case *ast.FuncDecl:
			if !item.Name.IsExported() {
				collectParams(file, item.Type.Params)
			}

			if item.Body != nil {
				fixed.inspectFunction(file, item)
			}

		case *ast.FuncLit:
			collectParams(file, item.Type.Params)
			closure{item, parents}.inspect(file, fixed[file.Fset.PositionFor(item.Pos(), false)])

		case *ast.CallExpr:
			inspectCall(file, item)

		case *ast.BlockStmt:
			collectDeclarationRuns(file, item.List)
			collectCaseGaps(file, item.List)
		}

		return true
	})
}

func collectIdentifier(file facts.Source, item *ast.Ident) {
	symbol := file.TypesInfo.Defs[item]
	if symbol == nil || item.Name == "_" {
		return
	}

	name := item.Name

	if _, ok := symbol.(*types.Func); ok && file.IsTest() {
		for _, prefix := range []string{"Test", "Fuzz", "Benchmark", "Example"} {
			if tail, isFound := strings.CutPrefix(name, prefix); isFound {
				name = tail
				break
			}
		}
	}

	if name != "" {
		file.AddFact(file.Location(item.Pos()), &facts.Identifier{Name: name, Single: singleLetter(symbol, file.IsTest())})
	}
}

func singleLetter(symbol types.Object, isTest bool) bool {
	switch binding := symbol.(type) {
	case *types.Const:
		return true

	case *types.Var:
		if binding.IsField() {
			return false
		}

		if isTest && binding.Kind() == types.ParamVar {
			return !testParameter(binding)
		}

		return true
	}

	return false
}

func testParameter(binding *types.Var) bool {
	pointer, ok := types.Unalias(binding.Type()).(*types.Pointer)
	if !ok {
		return false
	}

	named, ok := types.Unalias(pointer.Elem()).(*types.Named)
	if !ok || named.Obj().Pkg() == nil || named.Obj().Pkg().Path() != "testing" {
		return false
	}

	switch named.Obj().Name() {
	case "T":
		return binding.Name() == "t"

	case "B":
		return binding.Name() == "b"

	case "F":
		return binding.Name() == "f"
	}

	return false
}

type flagBinding struct {
	file facts.Source
	name *ast.Ident
}

func (binding flagBinding) record(kind types.VarKind) {
	variable, ok := binding.file.TypesInfo.Defs[binding.name].(*types.Var)
	if !ok || variable.Kind() != kind || !types.Identical(variable.Type(), types.Typ[types.Bool]) || binding.name.Name == "_" {
		return
	}

	binding.file.AddFact(binding.file.Location(binding.name.Pos()), &facts.Flag{Name: binding.name.Name})
}

func (binding flagBinding) commaOK(values []ast.Expr) bool {
	return binding.name.Name == "ok" && len(values) == 1 && binding.file.TypesInfo.Types[values[0]].HasOk()
}

func (binding flagBinding) local(parents []ast.Node) {
	if len(parents) == 0 {
		return
	}

	switch decl := parents[len(parents)-1].(type) {
	case *ast.AssignStmt:
		if len(decl.Lhs) == 2 && decl.Lhs[1] == binding.name && binding.commaOK(decl.Rhs) {
			return
		}

	case *ast.ValueSpec:
		if len(decl.Names) == 2 && decl.Names[1] == binding.name && binding.commaOK(decl.Values) {
			return
		}

	case *ast.RangeStmt:
	default:
		return
	}

	binding.record(types.LocalVar)
}

func collectParams(file facts.Source, params *ast.FieldList) {
	for _, field := range params.List {
		for _, name := range field.Names {
			flagBinding{file, name}.record(types.ParamVar)
		}
	}
}
