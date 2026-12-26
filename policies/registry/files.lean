import proofs.structure
import rules.files.levels
import rules.files.responsibilities

open Lean

namespace FileRoles

private structure Entry where
  kind : Structure.Kind
  message : String
  candidates : Graph → Std.HashMap String (Structure.Candidate kind Finding)
  detector : Structure.Detector kind

private def entries : List Entry := [
  ⟨.levels, "依存の上位と下位の処理が同居しています。", levels, Detectors.levels⟩,
  ⟨.responsibilities, "専用関数を持つ独立した処理群が同居しています。", responsibilities, Detectors.responsibilities⟩
]

def catalog := entries.map fun entry =>
  json% {"rule":$(entry.kind.label),"message":$(entry.message),"level":"error"}

def review (inventory : Option Inventory) : Array Json := Id.run do
  let some input := inventory | return #[]
  let some calls := input.scope.calls | return #[]
  let tests := Std.HashSet.ofList (input.scope.tests.toList.map (·.path))
  let graph := graphOf calls tests

  return entries.toArray.flatMap fun entry =>
    let candidates := entry.candidates graph
    candidates.keys.mergeSort.toArray.filterMap fun file => do
      let item ← candidates[file]?
      let issue ← Structure.select entry.detector item

      return json% {"rule":$(entry.kind.label),"file":$file,"message":$(issue.message),
        "unknown":$(issue.unknown),"evidence":$(issue.evidence)}

end FileRoles
