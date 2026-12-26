import facts.subject

def deprecatedApi : Rule :=
  ⟨"deprecated/api", "は非推奨です。",
    selectFacts fun
      | .observed (.deprecation _) => true
      | _ => false⟩

def noSuppression : Rule :=
  ⟨"comments/noSuppression", "コメントで診断を抑制できません。",
    selectFacts fun
      | .observed .suppression => true
      | _ => false⟩

def dependencyDiff : Rule :=
  ⟨"dependencies/tidy", "go.mod と go.sum に未反映の差分があります。",
    selectFacts fun
      | .observed (.moduleDiff status diff) => status != 0 && !diff.isEmpty
      | _ => false⟩

theorem tidy_reports (status : Nat) (diff : String) (id : Nat) :
    id ∈ dependencyDiff.run #[⟨id, .observed (.moduleDiff status diff)⟩] ↔
      status ≠ 0 ∧ diff.isEmpty = false := by
  simp only [dependencyDiff, selected_iff, List.mem_toArray, List.mem_cons,
    List.not_mem_nil, or_false, exists_eq_left, Bool.and_eq_true, bne_iff_ne, Bool.not_eq_true', and_true]
