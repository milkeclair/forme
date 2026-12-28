package engines

import (
	"maps"
	"testing"

	"github.com/milkeclair/forme/languages/go/config"
	"github.com/milkeclair/forme/languages/go/facts"
)

func TestInterfaceContract(t *testing.T) {
	createModule(t, map[string]string{
		"main.go": `package main

import "go/types"

func use(loader types.ImporterFrom) {}
func main() { use(&registered{}) }
`,
		"loader.go": `package main

import "go/types"

type registered struct{}
type unrelated struct{}

func (*registered) Import(path string) (*types.Package, error) { return nil,nil }
func (*registered) ImportFrom(path, dir string, mode types.ImportMode) (*types.Package, error) { return nil,nil }
func (*registered) Other(first, second, third int) {}
func (*unrelated) ImportFrom(path, dir string, mode types.ImportMode) (*types.Package, error) { return nil,nil }
`,
	})

	report, err := Run(config.Settings{})
	if err != nil {
		t.Fatal(err)
	}

	fixed := map[string]bool{}

	for _, item := range report.Facts {
		if fn, ok := item.(*facts.Function); ok && fn.Parameters == 3 {
			fixed[fn.Key] = fn.HasFixedParameters
		}
	}

	expected := map[string]bool{
		"(*example.org/sample.registered).ImportFrom#0": true,
		"(*example.org/sample.registered).Other#0":      false,
		"(*example.org/sample.unrelated).ImportFrom#0":  false,
	}

	if !maps.Equal(fixed, expected) {
		t.Fatal(fixed)
	}
}
