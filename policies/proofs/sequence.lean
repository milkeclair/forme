import specifications.sequence
import rules.registry

open Contract

namespace Proof

theorem words : Evidence Specification.wordCount wordCount := by
  refine ⟨rfl, selection _, ?_, ?_⟩
  · refine ⟨#[⟨0, .identifier ⟨"oneTwoThreeFour", false⟩⟩], ?_⟩
    decide +kernel

  · refine ⟨#[⟨0, .identifier ⟨"oneTwoThree", false⟩⟩], ?_⟩
    decide +kernel

theorem chains : Evidence Specification.chains passThrough := by
  refine ⟨rfl, ?_, ?_, ?_⟩
  · intro input
    simp only [passThrough, Specification.chains, Array.toList_map, Array.toList_filter]
    rfl

  · refine ⟨#[⟨0, .forward ⟨"a", "b", 3⟩⟩, ⟨1, .forward ⟨"b", "c", 3⟩⟩], ?_⟩
    decide +kernel

  · refine ⟨#[⟨0, .forward ⟨"a", "b", 3⟩⟩], ?_⟩
    decide +kernel

theorem wrapper : Evidence Specification.wrapper redundantWrapper := by
  refine ⟨rfl, ?_, ?_, ?_⟩
  · intro input
    simp only [redundantWrapper, Specification.wrapper, selectFacts, expected, Array.toList_filterMap]
    rfl

  · refine ⟨#[⟨0, .function ⟨"a", 1, false, ⟨1, "", true⟩⟩⟩], ?_⟩
    decide +kernel

  · refine ⟨#[⟨0, .function ⟨"a", 1, false, ⟨1, "", false⟩⟩⟩], ?_⟩
    decide +kernel

private def link (source target : String) : Subject :=
  .dependency ⟨⟨none, source, target, []⟩, false, ⟨false, false⟩, false, false⟩

theorem cycles : Evidence Specification.cycles noCycle := by
  refine ⟨rfl, ?_, ?_, ?_⟩
  · intro input
    simp only [noCycle, _root_.cycles, Specification.cycles, List.toList_toArray]
    rfl

  · refine ⟨#[⟨0, link "a" "b"⟩, ⟨1, link "b" "a"⟩], ?_⟩
    decide +kernel

  · refine ⟨#[⟨0, link "a" "b"⟩], ?_⟩
    decide +kernel

private theorem same_history (items : List (Nat × String)) (seen : Std.HashSet String)
    (prior : List String) (agree : ∀ key, key ∈ seen ↔ key ∈ prior) :
    duplicates seen items = Specification.repeated prior items := by
  induction items generalizing seen prior with
  | nil => rfl

  | cons item rest ih =>
    obtain ⟨id, key⟩ := item
    rw [duplicates, Specification.repeated_cons]
    dsimp only
    by_cases known : key ∈ seen
    · have present : key ∈ prior := (agree key).mp known
      simp only [Std.HashSet.contains_iff_mem, List.contains_iff_mem, known, present, ↓reduceIte,
        List.cons.injEq, true_and]
      apply ih
      intro other
      rw [agree, List.mem_cons]
      constructor
      · exact Or.inr

      · rintro (rfl | member)
        · exact present

        · exact member

    · have missing : key ∉ prior := fun used => known ((agree key).mpr used)
      simp only [Std.HashSet.contains_iff_mem, List.contains_iff_mem, known, missing, ↓reduceIte]
      apply ih
      intro other
      rw [Std.HashSet.mem_insert, agree, List.mem_cons, beq_iff_eq]

      exact or_congr eq_comm Iff.rfl

private def implementation (id : Nat) : Fact := ⟨id, .function ⟨"f", 1, false, ⟨3, "body", false⟩⟩⟩

theorem repeated : Evidence Specification.duplicates duplicateImplementation := by
  refine ⟨rfl, ?_, ?_, ?_⟩
  · intro input
    simp only [duplicateImplementation, Specification.duplicates, List.toList_toArray]
    apply same_history
    intro key
    simp only [Std.HashSet.not_mem_empty, List.not_mem_nil]

  · refine ⟨#[implementation 0, implementation 1], ?_⟩
    decide +kernel

  · refine ⟨#[implementation 0], ?_⟩
    decide +kernel

end Proof
