package engines

import (
	"os"
	"path/filepath"
	"testing"

	"github.com/milkeclair/forme/languages/go/config"
	"github.com/milkeclair/forme/languages/go/facts"
)

func TestSupportDependencies(t *testing.T) {
	createModule(t, map[string]string{
		"main.go": "package main\nfunc main(){}",
		"main_test.go": `package main_test
import (
 "testing"
 "example.org/sample/support"
)
func TestRun(t *testing.T){ support.Prepare() }
`,
	})

	for name, source := range map[string]string{
		"support": `package support
import "example.org/sample/fixture"
func Prepare(){ fixture.Load() }`,
		"fixture": "package fixture\nfunc Load(){}\nfunc Orphan(){}",
	} {
		if err := os.Mkdir(name, 0o700); err != nil {
			t.Fatal(err)
		}

		if err := os.WriteFile(filepath.Join(name, "lib.go"), []byte(source), 0o600); err != nil {
			t.Fatal(err)
		}
	}

	report, err := Run(config.Settings{})
	if err != nil {
		t.Fatal(err)
	}

	used := map[string]bool{}

	for _, item := range report.Facts {
		if fn, ok := item.(*facts.FunctionUsage); ok && fn.Owner.Tests && !fn.Owner.Production {
			used[fn.Name] = fn.Calls.Tests
		}
	}

	if isOrphan, isPresent := used["Orphan"]; !isPresent || isOrphan || !used["Prepare"] || !used["Load"] {
		t.Fatal(used)
	}
}
