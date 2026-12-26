import source.model

open Lean

namespace Inspect

-- 積の右結合だけをたどる。括弧でまとめた積と型別名は1要素として扱う。
private partial def arity (node : Syntax) : Nat :=
  if node.isOfKind `«term_×_» then 1 + arity node[2] else 1

def observeResult (cmd : Syntax) : Scan Unit := do
  let result := cmd[1][2][1][0][1]

  if result.isOfKind `«term_×_» then
    fact (← startOf result) <| json% {"kind":"result","count":$(arity result),"trailingError":false}

def observeOption (node : Syntax) : Scan Unit := do
  if !node.isOfKind ``Parser.Command.set_option then return

  if node[1].getId.getRoot == `linter && node[3].getAtomVal == "false" then
    fact (← startOf node) <| json% {"kind":"suppression"}

structure Depth where
  parents : Nat := 1
  argument : Bool := false

-- 引数として渡すラムダだけを新しい段とする。連続した fun は同じ段に残す。
partial def observeDepth (node : Syntax) (scope : Depth) : Scan Unit := do
  if node.isAtom || node.isIdent || node.isMissing || node.isOfKind ``Parser.Term.byTactic then return

  if node.getKind.toString.startsWith "Lean.Parser.Term.quot" then return

  if node.isOfKind ``Parser.Term.app then
    observeDepth node[0] {parents := scope.parents}

    for arg in node[1].getArgs do
      observeDepth arg {scope with argument := true}

    return

  let nested := scope.argument && node.isOfKind ``Parser.Term.fun

  if nested then
    fact (← startOf node) <| json% {"kind":"depth","parents":$(scope.parents)}

  let parents := scope.parents + nested.toNat
  let argument := scope.argument && node.isOfKind ``Parser.Term.paren

  for child in node.getArgs do
    observeDepth child ⟨parents, argument⟩

end Inspect
