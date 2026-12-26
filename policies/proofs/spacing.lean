import specifications.spacing
import rules.registry

open Contract

namespace Proof

private theorem editable (gap : TestFlow.Gap) :
    gap.insert.isSome = Specification.editable gap := by
  unfold TestFlow.Gap.insert Specification.editable
  split
  · next safe => rw [safe]; rfl

  · next unsafeGap =>
    have invalid : (gap.confirmed && gap.span.whitespace && gap.span.previous > 0 &&
      gap.span.line == gap.span.previous + 1) = false := Bool.eq_false_iff.mpr unsafeGap
    rw [invalid]

    rfl

theorem functions : Evidence Specification.functions betweenFunctions := by
  refine ⟨rfl, selection _, ?_, ?_⟩
  · refine ⟨#[⟨0, .spacing ⟨0, true⟩⟩], ?_⟩
    decide +kernel

  · refine ⟨#[⟨0, .spacing ⟨0, false⟩⟩], ?_⟩
    decide +kernel

theorem declarations : Evidence Specification.declarations consecutiveDeclarations := by
  refine ⟨rfl, selection _, ?_, ?_⟩
  · refine ⟨#[⟨0, .spacing ⟨6, false⟩⟩], ?_⟩
    decide +kernel

  · refine ⟨#[⟨0, .spacing ⟨5, false⟩⟩], ?_⟩
    decide +kernel

theorem conclusion : Evidence Specification.conclusion ProofStyle.proofStyle[0] := by
  refine ⟨rfl, selection _, ?_, ?_⟩
  · refine ⟨#[⟨0, .observed (.conclusion 2)⟩], ?_⟩
    decide +kernel

  · refine ⟨#[⟨0, .observed (.conclusion 1)⟩], ?_⟩
    decide +kernel

theorem hypothesis : Evidence Specification.hypothesis ProofStyle.proofStyle[1] := by
  refine ⟨rfl, selection _, ?_, ?_⟩
  · refine ⟨#[⟨0, .observed (.hypothesis false)⟩], ?_⟩
    decide +kernel

  · refine ⟨#[⟨0, .observed (.hypothesis true)⟩], ?_⟩
    decide +kernel

theorem simplification : Evidence Specification.simplification ProofStyle.proofStyle[2] := by
  refine ⟨rfl, selection _, ?_, ?_⟩
  · refine ⟨#[⟨0, .observed (.simplify false)⟩], ?_⟩
    decide +kernel

  · refine ⟨#[⟨0, .observed (.simplify true)⟩], ?_⟩
    decide +kernel

theorem returning : Evidence Specification.returning SpacingPolicy.spacingRules[0] := by
  refine ⟨rfl, selection _, ?_, ?_⟩
  · refine ⟨#[⟨0, .observed (.neighbors ⟨.plain, .returning⟩)⟩], ?_⟩
    decide +kernel

  · refine ⟨#[⟨0, .observed (.neighbors ⟨.plain, .plain⟩)⟩], ?_⟩
    decide +kernel

theorem control : Evidence Specification.control SpacingPolicy.spacingRules[1] := by
  refine ⟨rfl, selection _, ?_, ?_⟩
  · refine ⟨#[⟨0, .observed (.neighbors ⟨.control, .plain⟩)⟩], ?_⟩
    decide +kernel

  · refine ⟨#[⟨0, .observed (.neighbors ⟨.plain, .plain⟩)⟩], ?_⟩
    decide +kernel

theorem branches : Evidence Specification.branches SpacingPolicy.spacingRules[2] := by
  refine ⟨rfl, selection _, ?_, ?_⟩
  · refine ⟨#[⟨0, .observed (.neighbors ⟨.branch, .branch⟩)⟩], ?_⟩
    decide +kernel

  · refine ⟨#[⟨0, .observed (.neighbors ⟨.branch, .plain⟩)⟩], ?_⟩
    decide +kernel

theorem blanks : Evidence Specification.blanks SpacingPolicy.spacingRules[3] := by
  refine ⟨rfl, selection _, ?_, ?_⟩
  · refine ⟨#[⟨0, .observed .extraBlank⟩], ?_⟩
    decide +kernel

  · refine ⟨#[⟨0, .spacing ⟨0, false⟩⟩], ?_⟩
    decide +kernel

theorem phases : Evidence Specification.phases TestFlow.testPhases := by
  refine ⟨rfl, ?_, ?_, ?_⟩
  · simp only [TestFlow.testPhases, Specification.phases, criterion]
    apply same_decisions
    intro subject
    cases subject <;> try rfl
    rename_i gap
    cases branch : gap.boundary <;>
      simp only [TestFlow.applies, editable, branch, Bool.and_false, Bool.and_eq_false_imp,
        beq_eq_false_iff_ne, ne_eq, reduceCtorEq, not_false_eq_true, implies_true, BEq.rfl, Bool.true_and]

  · refine ⟨#[⟨0, .testGap ⟨.phases .act .consume, true, ⟨1, 2, true⟩, ""⟩⟩], ?_⟩
    decide +kernel

  · refine ⟨#[⟨0, .testGap ⟨.phases .act .consume, false, ⟨1, 2, true⟩, ""⟩⟩], ?_⟩
    decide +kernel

theorem tests : Evidence Specification.tests TestFlow.betweenTestCases := by
  refine ⟨rfl, ?_, ?_, ?_⟩
  · simp only [TestFlow.betweenTestCases, Specification.tests, criterion]
    apply same_decisions
    intro subject
    cases subject <;> try rfl
    rename_i gap
    cases branch : gap.boundary <;>
      simp only [TestFlow.applies, editable, branch, BEq.rfl, Bool.and_true, Bool.and_false,
        Bool.and_eq_false_imp, beq_iff_eq, reduceCtorEq, false_implies, implies_true]

  · refine ⟨#[⟨0, .testGap ⟨.cases, true, ⟨1, 2, true⟩, ""⟩⟩], ?_⟩
    decide +kernel

  · refine ⟨#[⟨0, .testGap ⟨.cases, true, ⟨1, 3, true⟩, ""⟩⟩], ?_⟩
    decide +kernel

theorem noAxiom : Evidence Specification.noAxiom ProofStyle.noAxiom := by
  refine ⟨rfl, selection _, ?_, ?_⟩
  · refine ⟨#[⟨0, .observed (.postulate "assumed")⟩], ?_⟩
    decide +kernel

  · refine ⟨#[⟨0, .observed (.proofUses "proved" [])⟩], ?_⟩
    decide +kernel

theorem trustedAxioms : Evidence Specification.trustedAxioms ProofStyle.trustedAxioms := by
  refine ⟨rfl, selection _, ?_, ?_⟩
  · refine ⟨#[⟨0, .observed (.proofUses "claim" ["propext", "assumed"])⟩], ?_⟩
    decide +kernel

  · refine ⟨#[⟨0, .observed (.proofUses "claim" ["propext", "Classical.choice", "Quot.sound"])⟩], ?_⟩
    decide +kernel

end Proof
