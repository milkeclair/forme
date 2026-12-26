import contracts.structure

namespace Structure

def expected : (kind : Kind) → Input kind → Bool
  | .width => fun count => decide (11 ≤ count)
  | .owners => fun count => decide (2 ≤ count)
  | .repeated => fun group => decide (3 ≤ group.count ∧ group.count < group.total ∧
    group.published = false ∧ group.linked = true)
  | .scattered => fun (active, declared) => active != declared
  | .exposed => fun uses => decide (0 < uses.external ∧ uses.shared = uses.external ∧ uses.independent = true)
  | .aggregate => fun path => decide (path.known = true ∧ 0 < path.built ∧ 2 ≤ path.sources ∧ path.types = 1)
  | .levels => fun path => decide (path.different = true ∧ path.sameFile = true ∧
    path.outside = true ∧ path.direct = true)
  | .responsibilities => fun groups => decide (groups.sharedCaller = false ∧
    groups.sharedReceiver = false ∧ groups.dedicated = true)

abbrev Detector (kind : Kind) := Contract.Classifier (expected kind)

structure Candidate (kind : Kind) (Output : Type) where
  observed : Input kind
  render : Unit → Output

def select {kind : Kind} {Output : Type} (detector : Detector kind)
    (item : Candidate kind Output) : Option Output :=
  if detector.check item.observed then some (item.render ()) else none

theorem selected_iff {kind : Kind} {Output : Type} (detector : Detector kind)
    (item : Candidate kind Output) :
    (select detector item).isSome = true ↔ expected kind item.observed = true := by
  rw [select, detector.correct]
  cases expected kind item.observed <;> rfl

end Structure
