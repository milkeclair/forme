package declarations

import (
	"go/ast"
	"go/token"
	"go/types"
	"slices"
	"strconv"

	"github.com/milkeclair/forme/languages/go/facts"
)

func inspectType(file facts.Source, item *ast.TypeSpec) {
	symbol := file.TypesInfo.Defs[item.Name]
	if symbol == nil {
		return
	}

	if item.Assign.IsValid() {
		_, isSimple := item.Type.(*ast.Ident)
		file.AddFact(file.Location(item.Pos()), &facts.Alias{
			Exposed: item.Name.IsExported(), Simple: isSimple, Generic: item.TypeParams != nil,
		})

		return
	}

	if _, ok := item.Type.(*ast.StructType); !ok {
		return
	}

	if shape := file.LocalStruct(symbol.Type()); shape != nil {
		file.AddFact(file.Location(item.Pos()), &facts.Shape{Role: "model", Properties: shape.NumFields()})
	}
}

func checkShapeConversion(file facts.Source, item *ast.CallExpr) {
	if len(item.Args) != 1 || !file.TypesInfo.Types[item.Fun].IsType() {
		return
	}

	target, isNamedTarget := file.TypesInfo.TypeOf(item).(*types.Named)

	source, isNamedSource := file.TypesInfo.TypeOf(item.Args[0]).(*types.Named)
	if !isNamedTarget || !isNamedSource || types.Identical(target, source) {
		return
	}

	if shape := file.LocalStruct(target); shape != nil {
		file.AddFact(file.Location(item.Pos()), &facts.Conversion{
			Properties: shape.NumFields(),
			Exposed:    target.Obj().Exported() || source.Obj().Exported(),
			Identical:  types.Identical(shape, source.Underlying()),
		})
	}
}

type functionBody struct {
	file facts.Source
	body *ast.BlockStmt
	name string
}

type signatureSlot struct {
	functionBody
	parameterKey string
}

func (slot signatureSlot) collectShape(param *types.Var, role string) {
	fields := slot.file.LocalStruct(param.Type())
	if fields == nil {
		return
	}

	count := fields.NumFields()

	shape := &facts.Shape{Role: role, Properties: count}
	if role == "input" {
		usage := slot.analyzeUsage(param, count)
		usage.recordForwarding(slot.file.Report)

		// 構造体全体を渡す参照がある場合、読み取ったフィールドだけでは用途を判断できない。
		if usage.references == usage.fieldReads && usage.fieldReads > 0 {
			shape.Unused = count - len(usage.fields)
		}
	}

	pos := param.Pos()
	if pos == token.NoPos {
		pos = slot.body.Pos()
	}

	slot.file.AddFact(slot.file.Location(pos), shape)
}

func paramKey(name string, index int) string {
	if name == "" {
		return ""
	}

	return name + "#" + strconv.Itoa(index)
}

type parameterUsage struct {
	fields     map[int]bool
	fieldReads int
	references int
	forwards   []*facts.Forward
}

func (slot signatureSlot) analyzeUsage(param *types.Var, fieldCount int) parameterUsage {
	usage := parameterUsage{fields: map[int]bool{}}
	ast.PreorderStack(slot.body, nil, func(node ast.Node, parents []ast.Node) bool {
		ident, ok := node.(*ast.Ident)
		if !ok || slot.file.TypesInfo.Uses[ident] != param {
			return true
		}

		usage.references++

		switch expr := parents[len(parents)-1].(type) {
		case *ast.SelectorExpr:
			selection := slot.file.TypesInfo.Selections[expr]
			if selection != nil && selection.Kind() == types.FieldVal {
				usage.fieldReads++
				usage.fields[selection.Index()[0]] = true
			}

		case *ast.CallExpr:
			target := localCallee(slot.file.Package, expr)

			index := slices.Index(expr.Args, ast.Expr(ident))
			if target != nil && slot.parameterKey != "" && index >= 0 {
				usage.forwards = append(usage.forwards, &facts.Forward{
					File:       slot.file.Location(ident.Pos()),
					Source:     slot.parameterKey,
					Target:     paramKey(target.FullName(), index),
					Properties: fieldCount,
				})
			}
		}

		return true
	})

	return usage
}

func (usage parameterUsage) recordForwarding(report *facts.Report) {
	// フィールドを参照した後の受け渡しは、単なる転送に含めない。
	if usage.references != len(usage.forwards) {
		return
	}

	for _, edge := range usage.forwards {
		report.AddFact(edge.File, edge)
	}
}

func collectInline(file facts.Source, fields *ast.FieldList) {
	if fields == nil {
		return
	}

	for _, field := range fields.List {
		shape, ok := ast.Unparen(field.Type).(*ast.StructType)
		if !ok {
			continue
		}

		file.AddFact(file.Location(shape.Pos()), &facts.InlineFields{Count: shape.Fields.NumFields()})
	}
}
