import specifications.modules
import rules.registry

open Contract

namespace Proof

theorem ancestor : Evidence Specification.ancestor noAncestorImport := by
  refine ⟨rfl, selection _, ?_, ?_⟩
  · refine ⟨#[⟨0, .dependency ⟨⟨none, "a/b", "a", []⟩, false, ⟨false, false⟩, false, false⟩⟩], ?_⟩
    decide +kernel

  · refine ⟨#[⟨0, .dependency ⟨⟨none, "a/b", "b", []⟩, false, ⟨false, false⟩, false, false⟩⟩], ?_⟩
    decide +kernel

theorem privateAccess : Evidence Specification.privateAccess privateImport := by
  refine ⟨rfl, selection _, ?_, ?_⟩
  · refine ⟨#[⟨0, .dependency ⟨⟨none, "a", "b/c", []⟩, false, ⟨false, false⟩, false, false⟩⟩], ?_⟩
    decide +kernel

  · refine ⟨#[⟨0, .dependency ⟨⟨none, "a", "b", []⟩, false, ⟨false, false⟩, false, false⟩⟩], ?_⟩
    decide +kernel

theorem operations : Evidence Specification.operations operationBoundary := by
  refine ⟨rfl, selection _, ?_, ?_⟩
  · refine ⟨#[⟨0, .moduleBoundary ⟨"a", #[], #["error"]⟩⟩], ?_⟩
    decide +kernel

  · refine ⟨#[⟨0, .moduleBoundary ⟨"a", #[], #[]⟩⟩], ?_⟩
    decide +kernel

theorem directory : Evidence Specification.directory directoryLevel := by
  refine ⟨rfl, selection _, ?_, ?_⟩
  · refine ⟨#[⟨0, .directoryIssue ⟨"dir", #[], #["error"]⟩⟩], ?_⟩
    decide +kernel

  · refine ⟨#[⟨0, .moduleBoundary ⟨"dir", #[], #[]⟩⟩], ?_⟩
    decide +kernel

theorem single : Evidence Specification.single singleConsumer := by
  refine ⟨rfl, selection _, ?_, ?_⟩
  · refine ⟨#[⟨0, .helper ⟨none, 10, 2, 1, 200⟩⟩], ?_⟩
    decide +kernel

  · refine ⟨#[⟨0, .helper ⟨none, 10, 2, 1, 201⟩⟩], ?_⟩
    decide +kernel

theorem vague : Evidence Specification.vague vagueName := by
  refine ⟨rfl, selection _, ?_, ?_⟩
  · refine ⟨#[⟨0, .identifier ⟨"tmp", false⟩⟩], ?_⟩
    decide +kernel

  · refine ⟨#[⟨0, .identifier ⟨"x", true⟩⟩], ?_⟩
    decide +kernel

end Proof
