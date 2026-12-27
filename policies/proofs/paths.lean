import rules.tests.coverage
import specifications.usage

open Contract TestPath

namespace Proof

private theorem impossible (call : Witness) :
    (strength call == .no) = (call.reaches == .no || call.verifies == .no) := by
  cases call with
  | mk reach check => cases reach <;> cases check <;> rfl

private theorem absent (path : Requirement) : missing path = Specification.uncovered path := by
  simp only [missing, Specification.uncovered, impossible]

theorem paths : Evidence Specification.pathCoverage coverage := by
  refine ⟨rfl, ?_, ?_, ?_⟩
  · simp only [coverage, Specification.pathCoverage, criterion]
    apply same_decisions
    intro subject
    cases subject <;> try rfl
    rw [funext absent]

  · refine ⟨#[⟨0, .testPaths [⟨"x", .yes, [⟨.yes, .no⟩], ""⟩]⟩], ?_⟩
    decide +kernel

  · refine ⟨#[⟨0, .testPaths [⟨"x", .yes, [⟨.yes, .yes⟩], ""⟩]⟩], ?_⟩
    decide +kernel

private theorem completeCall (call : Witness) :
    strength call = .yes ↔ call.reaches = .yes ∧ call.verifies = .yes := by
  cases call with
  | mk reach check => cases reach <;> cases check <;> decide

theorem sameCall (path : Requirement) :
    confirmed path = true ↔ path.feasible = .yes ∧
      ∃ call ∈ path.calls, call.reaches = .yes ∧ call.verifies = .yes := by
  simp only [confirmed, Bool.and_eq_true, beq_iff_eq, List.any_eq_true, completeCall]

theorem stable (left right : List Witness) (same : ∀ x, x ∈ left ↔ x ∈ right)
    (path : Requirement) :
    confirmed {path with calls := left} = confirmed {path with calls := right} ∧
    missing {path with calls := left} = missing {path with calls := right} := by
  constructor
  · apply Bool.eq_iff_iff.mpr
    simp only [sameCall, same]

  · apply Bool.eq_iff_iff.mpr
    simp only [missing, Bool.and_eq_true, List.all_eq_true, same]

theorem uncertain (path : Requirement) (call : Witness) (member : call ∈ path.calls)
    (partialCall : strength call = .possible) : missing path = false := by
  apply Bool.eq_false_iff.mpr
  intro violation
  simp only [missing, Bool.and_eq_true, List.all_eq_true] at violation
  have absentCall : (strength call == .no) = true := violation.2 call member
  rw [partialCall] at absentCall

  exact Bool.false_ne_true absentCall

theorem unavailable (path : Requirement) (unresolved : path.feasible ≠ .yes) :
    confirmed path = false ∧ missing path = false := by
  have blocked : (path.feasible == .yes) = false := beq_eq_false_iff_ne.mpr unresolved
  simp only [confirmed, missing, blocked, Bool.false_and, and_self]

theorem ignored (path : Requirement) (reach : Certainty) :
    confirmed {path with calls := ⟨reach, .no⟩ :: path.calls} = confirmed path ∧
    missing {path with calls := ⟨reach, .no⟩ :: path.calls} = missing path := by
  cases reach <;> exact ⟨rfl, rfl⟩

end Proof
