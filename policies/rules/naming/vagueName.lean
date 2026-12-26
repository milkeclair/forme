import facts.subject

private def vagueNames := [
  "data", "state", "obj", "tmp", "temp", "foo",
  "bar", "baz", "val", "res", "arr", "str"
]

private def vague (identifier : IdentifierInfo) : Bool :=
  let name := identifier.name
  let isShortName := identifier.single && name.length == 1

  vagueNames.contains name || (isShortName && name != "x" && name != "y" && name != "_")

def vagueName : Rule :=
  ⟨"naming/vagueName", "役割を表す具体的な名前を付けてください。",
    selectFacts fun
      | .identifier identifier => vague identifier
      | _ => false⟩

theorem coordinates_exempt (name : String) (axis : name = "x" ∨ name = "y")
    (single : Bool) (id : Nat) :
    vagueName.run #[⟨id, .identifier ⟨name, single⟩⟩] = #[] := by
  simp only [vagueName]
  refine reject_single _ ⟨id, .identifier ⟨name, single⟩⟩ ?_
  change vague ⟨name, single⟩ = false
  rcases axis with rfl | rfl <;> cases single <;> decide
