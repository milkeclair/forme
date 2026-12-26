import facts.subject
import Std.Data.HashSet

private def minStatements := 3

private def signature (fact : Fact) : Option (Nat × String) := do
  let .function info := fact.subject | none
  let body := info.implementation
  guard (body.signature != "" && body.statements >= minStatements)

  return (fact.id, body.signature)

private abbrev Seen := Std.HashSet String

-- 先頭の宣言を残し、同じ実装が既に現れた位置だけを報告する。
private def duplicates (seen : Seen) : List (Nat × String) → List Nat
  | [] => []
  | (id, key) :: rest =>
    if seen.contains key then id :: duplicates seen rest
    else duplicates (seen.insert key) rest

def duplicateImplementation : Rule :=
  ⟨"functions/duplicateImplementation", "同じ実装の関数をまとめてください。", fun facts =>
    (duplicates {} (facts.toList.filterMap signature)).toArray⟩

private theorem prior_signature (items : List (Nat × String)) (seen : Seen)
    (id : Nat) (hit : id ∈ duplicates seen items) :
    ∃ before key after, items = before ++ (id, key) :: after ∧
      (key ∈ seen ∨ ∃ other, (other, key) ∈ before) := by
  induction items generalizing seen with
  | nil => simp only [duplicates, List.not_mem_nil] at hit

  | cons item rest ih =>
    obtain ⟨current, value⟩ := item
    rw [duplicates] at hit
    split at hit
    · next known =>
      rcases List.mem_cons.mp hit with same | later
      · subst current
        have member : value ∈ seen := Std.HashSet.contains_iff_mem.mp known

        exact ⟨[], value, rest, rfl, Or.inl member⟩

      · obtain ⟨before, key, after, splitAt, prior⟩ := ih seen later
        refine ⟨(current, value) :: before, key, after, ?_, ?_⟩
        · rw [splitAt, List.cons_append]

        · apply prior.imp_right
          rintro ⟨other, member⟩

          exact ⟨other, List.mem_cons_of_mem _ member⟩

    · obtain ⟨before, key, after, splitAt, prior⟩ := ih (seen.insert value) hit
      refine ⟨(current, value) :: before, key, after, ?_, ?_⟩
      · rw [splitAt, List.cons_append]

      · rcases prior with member | ⟨other, member⟩
        · rcases Std.HashSet.mem_insert.mp member with same | earlier
          · rw [beq_iff_eq] at same
            subst key

            exact Or.inr ⟨current, List.mem_cons_self⟩

          · exact Or.inl earlier

        · right

          exact ⟨other, List.mem_cons_of_mem _ member⟩

theorem duplicate_has_predecessor (facts : Array Fact) (id : Nat)
    (hit : id ∈ duplicateImplementation.run facts) :
    ∃ before key after, facts.toList.filterMap signature = before ++ (id, key) :: after ∧
      ∃ other, (other, key) ∈ before := by
  simp only [duplicateImplementation, List.mem_toArray] at hit
  obtain ⟨before, key, after, splitAt, prior⟩ := prior_signature _ {} id hit
  simp only [Std.HashSet.not_mem_empty, false_or] at prior

  exact ⟨before, key, after, splitAt, prior⟩
