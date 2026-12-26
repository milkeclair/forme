import specifications.limits
import facts.edges

namespace Specification

open Contract Siblings

def wordCount := criterion "naming/wordCount" fun
  | .identifier item => countWords item.name.toList ' ' > words
  | _ => false

private def forwards (input : Array Fact) :=
  input.filterMap fun fact => do
    let .forward edge := fact.subject | none
    guard (edge.properties ≥ 3)

    return Forwarding.mk edge fact.id

private def headOfChain (edges : Array Forwarding) (edge : Forwarding) :=
  !edges.toList.any (·.target == edge.source) && edges.toList.any (·.source == edge.target)

def chains : Contract.Specification :=
  ⟨"functions/passThrough", fun input =>
    let edges := forwards input
    (edges.toList.filter (headOfChain edges)).map (·.id)⟩

def wrapper : Contract.Specification :=
  ⟨"functions/redundantWrapper", fun input =>
    let edges := forwards input
    expected (fun
      | .function info => info.implementation.wrapper &&
        !edges.toList.any (fun edge => edge.source == info.key && headOfChain edges edge)
      | _ => false) input⟩

def method (fact : Fact) : Option (Nat × String) := do
  let .function info := fact.subject | none
  let body := info.implementation
  guard (body.signature != "" && body.statements ≥ 3)

  return (fact.id, body.signature)

-- 仕様ではハッシュ表を使わず、それまでに出現した署名の列を参照する。
def repeated (prior : List String) (items : List (Nat × String)) : List Nat :=
  let collect := items.foldr (fun (id, key) (next : List String → List Nat) (seen : List String) =>
    let later := next (key :: seen)
    if seen.contains key then id :: later else later) (fun _ => [])
  collect prior

theorem repeated_cons (prior : List String) (pair : Nat × String) (tail : List (Nat × String)) :
    repeated prior (pair :: tail) =
      (if prior.contains pair.2 then pair.1 :: repeated (pair.2 :: prior) tail
       else repeated (pair.2 :: prior) tail) := by
  rfl

def duplicates : Contract.Specification :=
  ⟨"functions/duplicateImplementation", fun input => repeated [] (input.toList.filterMap method)⟩

def cycles : Contract.Specification :=
  ⟨"modules/noCycle", fun input =>
    let edges := siblingEdges input
    let closes := fun (edge : Edge) =>
      let peers := edges.filter (·.scope == edge.scope)
      let bound := (peers.map (·.source)).eraseDups.length
      (reachable peers [edge.target] bound).contains edge.source
    (edges.filter closes).map (·.id)⟩

end Specification
