import proofs.structure
import rules.organization.width
import rules.organization.repetition
import rules.organization.ownership
import rules.organization.scattered
import rules.organization.exposure
import rules.organization.aggregation

open Lean

namespace Organization

private structure Entry where
  kind : Structure.Kind
  policy : Policy kind
  detector : Structure.Detector kind

private def policies : List Entry := [
  ⟨.width, directoryWidth, Detectors.width⟩,
  ⟨.repeated, repeatedPrefix, Detectors.repeated⟩,
  ⟨.owners, mixedOwnership, Detectors.owners⟩,
  ⟨.scattered, scatteredUse, Detectors.scattered⟩,
  ⟨.exposed, exposedImplementation, Detectors.exposed⟩,
  ⟨.aggregate, mixedAggregation, Detectors.aggregate⟩
]

def catalog := policies.map fun policy =>
  json% {"rule":$(policy.kind.label), "level":"error", "message":$(policy.policy.message)}

def review (surface : Surface) : Array Json := Id.run do
  let some input := surface.declarations.inventory | return #[]
  let ctx : Context := ⟨graphOf input, input, surface.declarations, surface.separations.getD #[]⟩

  return policies.toArray.flatMap fun policy =>
    let candidates := policy.policy.candidates ctx
    (candidates.filterMap (Structure.select policy.detector)).map fun problem =>
      json% {"rule":$(policy.kind.label),"file":$(problem.file),
             "message":$(problem.message),"evidence":$(problem.evidence)}

end Organization
