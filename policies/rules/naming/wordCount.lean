import facts.subject

private def wordLimit := 3

def wordCount : Rule :=
  ⟨"naming/wordCount", s!"識別子は{wordLimit}単語以内にしてください。",
    selectFacts fun
      | .identifier identifier => countWords identifier.name.toList ' ' > wordLimit
      | _ => false⟩

theorem acronym_boundary (previous current next : Char)
    (upper : current.isUpper = true) (notLower : current.isLower = false)
    (nextLower : next.isLower = true) :
    startsWord current (previous, next) = true := by
  simp only [startsWord, notLower, Bool.false_eq_true, ↓reduceIte, upper, nextLower, Bool.or_true,
      Bool.and_self]

theorem wordCount_reports (identifier : IdentifierInfo) (id : Nat) :
    id ∈ wordCount.run #[⟨id, .identifier identifier⟩] ↔
      4 ≤ countWords identifier.name.toList ' ' := by
  simp only [wordCount, wordLimit, Nat.toString_eq_repr, ↓Char.isValue, gt_iff_lt, selected_iff,
      List.mem_toArray, List.mem_cons, List.not_mem_nil, or_false, exists_eq_left,
      decide_eq_true_eq, and_true]

  exact Nat.succ_le_iff.symm
