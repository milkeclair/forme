package declarations

import (
	"regexp"
	"strings"

	"github.com/milkeclair/forme/languages/go/facts"
)

var suppressionPattern = regexp.MustCompile(`^(nolint\b|lint:(file-)?ignore\b|#nosec\b|revive:disable\b)`)

func checkSuppressions(file facts.Source) {
	for _, group := range file.File.Comments {
		for _, item := range group.List {
			text := strings.TrimSpace(strings.TrimLeft(item.Text, "/*"))
			if suppressionPattern.MatchString(text) {
				file.AddFact(file.Location(item.Pos()), &facts.Suppression{})
			}
		}
	}
}
