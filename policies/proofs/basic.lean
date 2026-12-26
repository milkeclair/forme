import specifications.basic
import rules.registry

open Contract

namespace Proof

theorem lineBound : UpperBound Specification.lines (fun size => decide (size > fileLineLimit)) := by
  refine ⟨by decide, by decide, ?_⟩
  intro smaller larger sorted hit
  simp only [gt_iff_lt, decide_eq_true_eq] at hit ⊢

  exact Nat.lt_of_lt_of_le hit sorted

theorem files : Evidence Specification.fileSize lineCount := by
  refine ⟨rfl, ?_, ?_, ?_⟩
  · intro input

    exact selection _ input

  · refine ⟨#[⟨0, .file ⟨201⟩⟩], ?_⟩
    decide +kernel

  · refine ⟨#[⟨0, .file ⟨200⟩⟩], ?_⟩
    decide +kernel

theorem arguments : Evidence Specification.arguments parameterObject := by
  refine ⟨rfl, selection _, ?_, ?_⟩
  · refine ⟨#[⟨0, .function ⟨"", 3, false, ⟨0, "", false⟩⟩⟩], ?_⟩
    decide +kernel

  · refine ⟨#[⟨0, .function ⟨"", 3, true, ⟨0, "", false⟩⟩⟩], ?_⟩
    decide +kernel

theorem boolean : Evidence Specification.boolean booleanArgument := by
  refine ⟨rfl, selection _, ?_, ?_⟩
  · refine ⟨#[⟨0, .call ⟨2, true⟩⟩], ?_⟩
    decide +kernel

  · refine ⟨#[⟨0, .call ⟨1, true⟩⟩], ?_⟩
    decide +kernel

theorem depth : Evidence Specification.depth Limits.nesting := by
  refine ⟨rfl, selection _, ?_, ?_⟩
  · refine ⟨#[⟨0, .observed (.depth 3)⟩], ?_⟩
    decide +kernel

  · refine ⟨#[⟨0, .observed (.depth 2)⟩], ?_⟩
    decide +kernel

theorem results : Evidence Specification.results Limits.returnCount := by
  refine ⟨rfl, selection _, ?_, ?_⟩
  · refine ⟨#[⟨0, .observed (.result ⟨3, false⟩)⟩], ?_⟩
    decide +kernel

  · refine ⟨#[⟨0, .observed (.result ⟨3, true⟩)⟩], ?_⟩
    decide +kernel

theorem properties : Evidence Specification.properties propertyCount := by
  refine ⟨rfl, selection _, ?_, ?_⟩
  · refine ⟨#[⟨0, .shape ⟨.model, 8, 0⟩⟩], ?_⟩
    decide +kernel

  · refine ⟨#[⟨0, .shape ⟨.model, 7, 0⟩⟩], ?_⟩
    decide +kernel

theorem unusedInput : Evidence Specification.unusedInput excessiveInput := by
  refine ⟨rfl, selection _, ?_, ?_⟩
  · refine ⟨#[⟨0, .shape ⟨.usage, 4, 3⟩⟩], ?_⟩
    decide +kernel

  · refine ⟨#[⟨0, .shape ⟨.usage, 3, 3⟩⟩], ?_⟩
    decide +kernel

theorem matching : Evidence Specification.matching duplicateShape := by
  refine ⟨rfl, selection _, ?_, ?_⟩
  · refine ⟨#[⟨0, .observed (.matching ⟨3, true, false⟩)⟩], ?_⟩
    decide +kernel

  · refine ⟨#[⟨0, .observed (.matching ⟨2, true, false⟩)⟩], ?_⟩
    decide +kernel

theorem aliasType : Evidence Specification.aliasType redundantAlias := by
  refine ⟨rfl, selection _, ?_, ?_⟩
  · refine ⟨#[⟨0, .observed (.alias ⟨false, true, false⟩)⟩], ?_⟩
    decide +kernel

  · refine ⟨#[⟨0, .observed (.alias ⟨true, true, false⟩)⟩], ?_⟩
    decide +kernel

theorem contained : Evidence Specification.contained overlappingShape := by
  refine ⟨rfl, selection _, ?_, ?_⟩
  · refine ⟨#[⟨0, .observed (.overlap 5 3)⟩], ?_⟩
    decide +kernel

  · refine ⟨#[⟨0, .observed (.overlap 6 3)⟩], ?_⟩
    decide +kernel

theorem props : Evidence Specification.props inlineProps := by
  refine ⟨rfl, selection _, ?_, ?_⟩
  · refine ⟨#[⟨0, .observed (.props 4 false)⟩], ?_⟩
    decide +kernel

  · refine ⟨#[⟨0, .observed (.props 4 true)⟩], ?_⟩
    decide +kernel

theorem inlineShape : Evidence Specification.inlineObject inlineObject := by
  refine ⟨rfl, selection _, ?_, ?_⟩
  · refine ⟨#[⟨0, .observed (.inlineFields 5)⟩], ?_⟩
    decide +kernel

  · refine ⟨#[⟨0, .observed (.inlineFields 4)⟩], ?_⟩
    decide +kernel

theorem booleanName : Evidence Specification.booleanName booleanPrefix := by
  refine ⟨rfl, selection _, ?_, ?_⟩
  · refine ⟨#[⟨0, .observed (.flag "ready")⟩], ?_⟩
    decide +kernel

  · refine ⟨#[⟨0, .observed (.flag "isReady")⟩], ?_⟩
    decide +kernel

end Proof
