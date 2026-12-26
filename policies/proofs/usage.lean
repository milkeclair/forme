import specifications.usage
import rules.registry

open Contract

namespace Proof

theorem packages : Evidence Specification.packages unusedPackages := by
  refine ⟨rfl, ?_, ?_, ?_⟩
  · simp only [unusedPackages, Specification.packages, criterion]
    apply same_decisions
    intro subject
    cases subject <;> try rfl
    rename_i item
    obtain ⟨⟨prod, test⟩⟩ := item
    cases prod <;> cases test <;> rfl

  · refine ⟨#[⟨0, .packageUsage ⟨⟨false, false⟩⟩⟩], ?_⟩
    decide +kernel

  · refine ⟨#[⟨0, .packageUsage ⟨⟨false, true⟩⟩⟩], ?_⟩
    decide +kernel

theorem callable : Evidence Specification.callable unusedFunctions := by
  refine ⟨rfl, ?_, ?_, ?_⟩
  · simp only [unusedFunctions, Specification.callable, criterion]
    apply same_decisions
    intro subject
    cases subject <;> try rfl
    rename_i item
    obtain ⟨⟨prod, test⟩, ⟨called, used⟩, exported⟩ := item
    cases prod <;> cases test <;> cases called <;> cases used <;> cases exported <;> rfl

  · refine ⟨#[⟨0, .functionUsage ⟨⟨true, false⟩, ⟨false, false⟩, true⟩⟩], ?_⟩
    decide +kernel

  · refine ⟨#[⟨0, .functionUsage ⟨⟨true, false⟩, ⟨true, false⟩, true⟩⟩], ?_⟩
    decide +kernel

theorem testOnly : Evidence Specification.testOnly testOnly := by
  refine ⟨rfl, ?_, ?_, ?_⟩
  · simp only [Specification.testOnly, criterion]
    apply same_decisions
    intro subject
    cases subject <;> try rfl
    rename_i item
    obtain ⟨⟨prod, test⟩, ⟨called, used⟩, exported⟩ := item
    cases prod <;> cases test <;> cases called <;> cases used <;> cases exported <;> rfl

  · refine ⟨#[⟨0, .functionUsage ⟨⟨true, false⟩, ⟨false, true⟩, true⟩⟩], ?_⟩
    decide +kernel

  · refine ⟨#[⟨0, .functionUsage ⟨⟨false, true⟩, ⟨false, true⟩, true⟩⟩], ?_⟩
    decide +kernel

theorem source : Evidence Specification.source Script.usageRules[0] := by
  refine ⟨rfl, selection _, ?_, ?_⟩
  · refine ⟨#[⟨0, .script (.source ⟨true, true, true⟩)⟩], ?_⟩
    decide +kernel

  · refine ⟨#[⟨0, .script (.source ⟨false, true, true⟩)⟩], ?_⟩
    decide +kernel

theorem binding : Evidence Specification.binding Script.usageRules[1] := by
  refine ⟨rfl, selection _, ?_, ?_⟩
  · refine ⟨#[⟨0, .script (.binding ⟨"f", true, false, false, false⟩)⟩], ?_⟩
    decide +kernel

  · refine ⟨#[⟨0, .script (.binding ⟨"f", true, true, false, false⟩)⟩], ?_⟩
    decide +kernel

theorem member : Evidence Specification.member Script.usageRules[2] := by
  refine ⟨rfl, selection _, ?_, ?_⟩
  · refine ⟨#[⟨0, .script (.member ⟨"x", true, false, false, false⟩)⟩], ?_⟩
    decide +kernel

  · refine ⟨#[⟨0, .script (.member ⟨"x", true, false, true, false⟩)⟩], ?_⟩
    decide +kernel

theorem dependencies : Evidence Specification.dependencies Script.usageRules[3] := by
  refine ⟨rfl, selection _, ?_, ?_⟩
  · refine ⟨#[⟨0, .script (.packageRef ⟨"tool", false, false, false, false⟩)⟩], ?_⟩
    decide +kernel

  · refine ⟨#[⟨0, .script (.packageRef ⟨"tool", false, false, false, true⟩)⟩], ?_⟩
    decide +kernel

theorem deprecated : Evidence Specification.deprecated deprecatedApi := by
  refine ⟨rfl, selection _, ?_, ?_⟩
  · refine ⟨#[⟨0, .observed (.deprecation "old")⟩], ?_⟩
    decide +kernel

  · refine ⟨#[⟨0, .file ⟨1⟩⟩], ?_⟩
    decide +kernel

theorem suppression : Evidence Specification.suppression noSuppression := by
  refine ⟨rfl, selection _, ?_, ?_⟩
  · refine ⟨#[⟨0, .observed .suppression⟩], ?_⟩
    decide +kernel

  · refine ⟨#[⟨0, .file ⟨1⟩⟩], ?_⟩
    decide +kernel

theorem tidy : Evidence Specification.tidy dependencyDiff := by
  refine ⟨rfl, selection _, ?_, ?_⟩
  · refine ⟨#[⟨0, .observed (.moduleDiff 1 "diff")⟩], ?_⟩
    decide +kernel

  · refine ⟨#[⟨0, .observed (.moduleDiff 0 "")⟩], ?_⟩
    decide +kernel

theorem methodGroup : Evidence Specification.methodGroup Script.checks[4] := by
  refine ⟨rfl, selection _, ?_, ?_⟩
  · refine ⟨#[⟨0, .observed (.methods ⟨#["a", "b"], #[#["a"], #["b"]], false⟩)⟩], ?_⟩
    decide +kernel

  · refine ⟨#[⟨0, .observed (.methods ⟨#["a", "b"], #[#["a"], #["b"]], true⟩)⟩], ?_⟩
    decide +kernel

theorem renamed : Evidence Specification.renamed Script.checks[5] := by
  refine ⟨rfl, selection _, ?_, ?_⟩
  · refine ⟨#[⟨0, .observed (.renamed "useList" "list")⟩], ?_⟩
    decide +kernel

  · refine ⟨#[⟨0, .observed (.renamed "useList" "useItems")⟩], ?_⟩
    decide +kernel

theorem typesOnly : Evidence Specification.typesOnly Script.checks[6] := by
  refine ⟨rfl, selection _, ?_, ?_⟩
  · refine ⟨#[⟨0, .observed (.moduleFile "contracts.ts" false)⟩], ?_⟩
    decide +kernel

  · refine ⟨#[⟨0, .observed (.moduleFile "contracts.ts" true)⟩], ?_⟩
    decide +kernel

theorem contextFactory : Evidence Specification.contextFactory Script.checks[7] := by
  refine ⟨rfl, selection _, ?_, ?_⟩
  · refine ⟨#[⟨0, .observed .contextFactory⟩], ?_⟩
    decide +kernel

  · refine ⟨#[⟨0, .file ⟨1⟩⟩], ?_⟩
    decide +kernel

end Proof
