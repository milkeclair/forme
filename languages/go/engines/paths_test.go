package engines

import (
	"slices"
	"testing"

	"github.com/milkeclair/forme/languages/go/config"
	"github.com/milkeclair/forme/languages/go/facts"
)

func TestTableWitnesses(t *testing.T) {
	createModule(t, map[string]string{
		"main.go": `package main
func main(){}
func adult(age int) bool {return age >= 18}
func offer(age int) string {
 if !adult(age){return "no"}
 return "yes"
}`,
		"main_test.go": `package main
import check "testing"
func verify(t *check.T, got, want string) {
 if got != want { t.Errorf("got %s", got) }
}
func TestPurchase(t *check.T){
 rows:=[]struct{ age int; want string }{{17,"no"},{age:18,want:"yes"}}
 for _, row:=range rows {
  t.Run(row.want,func(t *check.T){verify(t, offer(row.age), row.want)})
 }
 t.Log(adult(19))
}`,
	})

	report, err := Run(config.Settings{})
	if err != nil {
		t.Fatal(err)
	}

	var observed []string

	for _, fact := range report.Facts {
		call, ok := fact.(*facts.TestCall)
		if ok && call.Target == "example.org/sample.adult" {
			observed = append(observed, call.Inputs[0]+"/"+call.Check+"/"+call.Expected)
		}
	}

	if !slices.Equal(observed, []string{"n:17/equal/false", "n:18/equal/true", "n:19/discard/?"}) {
		t.Fatal(observed)
	}
}

func TestShortCircuit(t *testing.T) {
	createModule(t, map[string]string{"main.go": `package main
func allow(age uint8, member bool) bool { return age >= 18 && member }
func main() { allow(19, true) }`})

	report, err := Run(config.Settings{})
	if err != nil {
		t.Fatal(err)
	}

	var branches []*facts.TestBranch

	for _, fact := range report.Facts {
		if branch, ok := fact.(*facts.TestBranch); ok {
			branches = append(branches, branch)
		}
	}

	const operands = 2

	if len(branches) != operands {
		t.Fatal(branches)
	}

	first, second := branches[0], branches[1]

	if first.Condition.Domain != "uint8" || !slices.Equal(first.Requires, []facts.Guard{second.Condition}) {
		t.Fatal(first)
	}

	if len(first.Guards) != 0 || !slices.Equal(second.Guards, []facts.Guard{first.Condition}) {
		t.Fatal(second)
	}
}
