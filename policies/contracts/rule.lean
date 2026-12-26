import facts.subject

namespace Contract

abbrev Result := Array Fact → List Nat

-- 出力列の一致には、報告漏れ・誤報・重複・順序がすべて含まれる。
def expected (condition : Subject → Bool) (input : Array Fact) : List Nat :=
  input.toList.filterMap fun fact => if condition fact.subject then some fact.id else none

structure Specification where
  name : String
  reports : Result

def criterion (name : String) (condition : Subject → Bool) : Specification :=
  ⟨name, expected condition⟩

structure Evidence (spec : Specification) (rule : Rule) : Prop where
  identity : rule.name = spec.name
  correct : ∀ input, (rule.run input).toList = spec.reports input
  violation : ∃ input, spec.reports input ≠ []
  accepted : ∃ input, input.size > 0 ∧ spec.reports input = []

theorem selection (condition : Subject → Bool) (input : Array Fact) :
    (selectFacts condition input).toList = expected condition input := by
  simp only [selectFacts, expected, Array.toList_filterMap]

theorem sound_complete {spec : Specification} {rule : Rule} (proof : Evidence spec rule)
    (input : Array Fact) (id : Nat) : id ∈ rule.run input ↔ id ∈ spec.reports input := by
  rw [← proof.correct, Array.mem_toList_iff]

end Contract

theorem Contract.same_decisions {candidate specification : Subject → Bool}
    (matchesAll : ∀ item, candidate item = specification item)
    (input : Array Fact) :
    (selectFacts candidate input).toList = Contract.expected specification input := by
  rw [funext matchesAll]

  exact Contract.selection specification input
