package engines

import (
	"slices"
	"testing"

	"github.com/milkeclair/forme/languages/go/config"
	"github.com/milkeclair/forme/languages/go/facts"
)

func TestDeprecatedUses(t *testing.T) {
	createModule(t, map[string]string{
		"options.go": `package main

// Legacy option names.
//
// Deprecated: use NewOption.
const (
 OldOption = 1
 OtherOption = 2
)

// CurrentOption is supported.
// Deprecated: this is not a new paragraph.
const CurrentOption = 3
`,
		"main.go": `package main
func main() {
 println(OldOption, OtherOption, CurrentOption)
 OldOption := 4
 println(OldOption)
}
`,
	})

	report, err := Run(config.Settings{})
	if err != nil {
		t.Fatal(err)
	}

	var positions []string

	for _, issue := range report.Facts {
		if item, ok := issue.(*facts.Deprecation); ok {
			positions = append(positions, item.File)
		}
	}

	if !slices.Equal(positions, []string{"main.go:3:10", "main.go:3:21"}) {
		t.Fatal(report.Facts)
	}
}
