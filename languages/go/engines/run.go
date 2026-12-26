package engines

import (
	"fmt"

	"github.com/milkeclair/forme/languages/go/config"
	"github.com/milkeclair/forme/languages/go/engines/analyzer"
	"github.com/milkeclair/forme/languages/go/facts"
	"github.com/milkeclair/forme/languages/go/rules"
	"golang.org/x/tools/go/packages"
)

func Run(settings config.Settings) (*facts.Report, error) {
	options := &packages.Config{
		Mode:       packages.LoadAllSyntax | packages.NeedForTest | packages.NeedModule,
		Tests:      true,
		BuildFlags: []string{"-mod=readonly"},
	}

	loaded, err := packages.Load(options, "./...")
	if err != nil {
		return nil, err
	}

	if packages.PrintErrors(loaded) > 0 {
		return nil, fmt.Errorf("対象の Go モジュールを解析できません")
	}

	report := &facts.Report{Facts: []facts.Fact{}}

	files, err := analyzer.ProjectSources(loaded, report)
	if err != nil {
		return nil, err
	}

	project := facts.Project{Loaded: loaded, Files: files}

	report.Surface, err = rules.Analyze(project, settings)
	if err != nil {
		return nil, err
	}

	return report, nil
}
