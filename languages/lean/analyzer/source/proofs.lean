import source.model

open Lean Meta

namespace Inspect

private partial def depth (node : Syntax) : Nat :=
  let inner := node.getArgs.foldl (fun total child => max total (depth child)) 0
  if node.isOfKind ``Parser.Term.app then inner + 1 else inner

private def needsType (node : Syntax) (names : NameSet) : Bool := Id.run do
  let some decl := node.find? (·.isOfKind ``Parser.Term.letIdDecl) | return false
  let name := if decl[0][0].isIdent then decl[0][0].getId else `this
  let annotation := decl[2]

  return names.contains name && (annotation.getNumArgs == 0 ||
    annotation[0][1].isOfKind ``Parser.Term.hole)

private def hasOnly (node : Syntax) : Bool :=
  node.getArgs.any fun part =>
    part.getArgs.any (fun token => token.isAtom && token.getAtomVal == "only")

def checkProof (node : Syntax) (names : NameSet) : Scan Unit := do
  let kind := node.getKind

  if kind == ``Parser.Tactic.exact then
    fact (← startOf node) <| json% {"kind":"conclusion","depth":$(depth node[1])}

  if node[0].isAtom && node[0].getAtomVal == "have" then
    fact (← startOf node) <| json% {"kind":"hypothesis","typed":$(!needsType node names)}

  if [``Parser.Tactic.simp, ``Parser.Tactic.simpAll, ``Parser.Tactic.simpa].contains kind then
    let params := if kind == ``Parser.Tactic.simpa then node[3] else node

    fact (← startOf node) <| json% {"kind":"simplify","onlyFlag":$(hasOnly params)}

end Inspect
