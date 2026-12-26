package dependencies

import (
	"go/ast"
	"go/types"

	"github.com/milkeclair/forme/languages/go/facts"
)

type origins map[types.Object]string

func Inventory(files []facts.Source, scope facts.Scope) facts.Inventory {
	result := facts.Inventory{Files: []string{}, Scope: facts.InventoryScope{Roots: []string{}, Tests: []facts.SourceUnit{}}, Edges: []facts.Edge{}, Slots: []facts.Slot{}}
	names := origins{}
	result.Scope.Calls = facts.Calls{Nodes: []facts.Routine{}, Links: []facts.CallSite{}}

	for _, file := range files {
		if scope[file.Path].Generated {
			continue
		}

		result.Files = append(result.Files, file.Path)
		collectCalls(file, &result.Scope.Calls)

		if names.index(file) || scope[file.Path].Entry || scope[file.Path].Declared {
			result.Scope.Roots = append(result.Scope.Roots, file.Path)
		}
	}

	for _, file := range files {
		if !scope[file.Path].Generated {
			refs := references{names, file}
			refs.inspect(&result.Edges, &result.Slots)
		}
	}

	return result
}

func (names origins) index(file facts.Source) bool {
	isEntry := false

	for node := range ast.Preorder(file.File) {
		identifier, ok := node.(*ast.Ident)
		if !ok {
			continue
		}

		object := file.TypesInfo.Defs[identifier]
		if object == nil {
			continue
		}

		names[object] = file.Path
		if file.Name == "main" && identifier.Name == "main" && object.Parent() == file.Types.Scope() {
			isEntry = true
		}
	}

	return isEntry
}

type references struct {
	names origins
	file  facts.Source
}

func (refs references) inspect(edges *[]facts.Edge, slots *[]facts.Slot) {
	file, names := refs.file, refs.names
	seen := map[facts.Edge]bool{}

	for node := range ast.Preorder(file.File) {
		switch item := node.(type) {
		case *ast.Ident:
			object := file.TypesInfo.Uses[item]

			target := names[object]
			if target == "" || target == file.Path {
				continue
			}

			_, isType := object.(*types.TypeName)

			edge := facts.Edge{Source: file.Path, Target: target, Runtime: !isType}
			if !seen[edge] {
				seen[edge] = true
				*edges = append(*edges, edge)
			}

		case *ast.CompositeLit:
			*slots = append(*slots, refs.fields(item)...)
		}
	}
}

func (refs references) fields(literal *ast.CompositeLit) []facts.Slot {
	file, names := refs.file, refs.names
	var slots []facts.Slot

	if _, ok := file.TypesInfo.TypeOf(literal).Underlying().(*types.Struct); !ok {
		return nil
	}

	for _, item := range literal.Elts {
		field, ok := item.(*ast.KeyValueExpr)
		if !ok {
			continue
		}

		key := facts.IdentifierOf(field.Key)

		target := names[file.TypesInfo.Uses[facts.IdentifierOf(field.Value)]]
		if key == nil || target == "" || target == file.Path {
			continue
		}

		shape := signature(file.TypesInfo.TypeOf(field.Value))
		if shape != "" {
			slots = append(slots, facts.Slot{File: file.Path, Target: target, Shape: shape, Slot: key.Name})
		}
	}

	return slots
}

func unnamed(params *types.Tuple) *types.Tuple {
	var variables []*types.Var
	for param := range params.Variables() {
		variables = append(variables, types.NewVar(0, nil, "", param.Type()))
	}

	return types.NewTuple(variables...)
}

func signature(value types.Type) string {
	shape := types.Default(types.Unalias(value))
	if callable, ok := shape.(*types.Signature); ok {
		if callable.TypeParams().Len() > 0 {
			return ""
		}

		shape = types.NewSignatureType(nil, nil, nil, unnamed(callable.Params()), unnamed(callable.Results()), callable.Variadic())
	}

	return types.TypeString(shape, nil)
}
