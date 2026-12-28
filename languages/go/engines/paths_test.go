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

func TestStructInputs(t *testing.T) {
	createModule(t, map[string]string{
		"main.go": `package main
type User struct{ Age uint8; Enabled bool }
type Team struct{ User }
func main() {}
func adult(user User)bool{return user.Age>=18 && user.Enabled}
func promoted(team Team)bool{if team.Enabled{return true};return false}
func shadow(user User)bool{if user:= (User{});user.Enabled{return true};return false}`,
		"main_test.go": `package main
import "testing"
func TestUser(t *testing.T){
 if !adult(User{Enabled:true,Age:18}){t.Fatal()}
 if adult(User{Age:18}){t.Fatal()}
 user:=User{Age:17,Enabled:true}
 user.Age++
 if !adult(user){t.Fatal()}
}`,
	})

	report, err := Run(config.Settings{})
	if err != nil {
		t.Fatal(err)
	}

	var properties, inputs []string

	for _, fact := range report.Facts {
		switch item := fact.(type) {
		case *facts.TestBranch:
			properties = append(properties, item.Condition.Property)

		case *facts.TestCall:
			inputs = append(inputs, item.Inputs[0])
		}
	}

	if !slices.Equal(properties, []string{"Age", "Enabled", "", ""}) {
		t.Fatal(properties)
	}

	if !slices.Equal(inputs, []string{`object:{"Age":"n:18","Enabled":"true"}`, `object:{"Age":"n:18"}`, "?"}) {
		t.Fatal(inputs)
	}
}
