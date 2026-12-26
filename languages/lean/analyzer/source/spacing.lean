import source.model
open Lean

namespace Inspect

private def control (node : Syntax) : Bool :=
  [`Lean.Parser.Term.doIf, `Lean.Parser.Term.doUnless, `Lean.Parser.Term.doFor,
   `Lean.Parser.Term.doWhile, `Lean.Parser.Term.doRepeat, `Lean.Parser.Term.doMatch,
   `Lean.Parser.Tactic.induction, `Lean.Parser.Tactic.cases].contains node.getKind

private def branch (node : Syntax) : Bool :=
  [`Lean.cdot, `Lean.Parser.Tactic.inductionAlt, `Lean.Parser.Tactic.case].contains node.getKind

private def binding (node : Syntax) : Bool :=
  [`Lean.Parser.Term.doLet, `Lean.Parser.Term.doLetElse, `Lean.Parser.Tactic.tacticHave__,
   `Lean.Parser.Tactic.tacticLet__].contains node.getKind

private def category (node : Syntax) : String := Id.run do
  if branch node then return "branch"

  if node.isOfKind ``Parser.Tactic.exact || node.isOfKind `Lean.Parser.Term.doReturn then
    return "returning"

  return if control node then "control" else "plain"

-- 同一行の式や区切り記号の内側には改行を挿入しない。
def sequence (items : Array Syntax) : Scan Unit := do
  let mut previous := Syntax.missing
  let mut count := 0

  for item in items do
    let current := if item.isOfKind `Lean.Parser.Term.doSeqItem then item[0] else item

    if current.isAtom || current.isNone then continue

    let pos ← startOf current
    let last ← endOf previous
    let isAdjacent := !previous.isMissing && last.line + 1 == pos.line
    count := if binding current then (if isAdjacent then count + 1 else 1) else 0

    if isAdjacent then
      fact pos <| json% {"kind":"neighbors","before":$(category previous),"after":$(category current)}

      if count > 1 then
        fact pos <| json% {"kind":"spacing","declarations":$count,"adjacent":false}

    previous := current

def between (before after : Syntax) : Scan Unit := do
  if !declaration before || !declaration after then return

  let position ← startOf after
  let last ← endOf before
  let lines := (← read).lines
  let gap := lines.extract last.line (position.line - 1)

  if last.line < position.line && !gap.any (·.trimAscii.isEmpty) then
    fact ⟨last.line+1, 0⟩ <| json% {"kind":"spacing","declarations":0,"adjacent":true}

def checkGap (previous first : Nat) : Scan Unit := do
  let lines := (← read).lines

  if first > previous + 2 then
    let gap := lines.extract previous (first - 1)

    if gap.all (·.trimAscii.isEmpty) then
      for line in [previous+2:first] do
        fact ⟨line,0⟩ <| json% {"kind":"extraBlank"}

-- トークン間の空白だけを見る。文字列・コメント内の空行は値の一部として保つ。
partial def blankLines (node : Syntax) (previous : Nat) : Scan Nat := do
  if node.isAtom || node.isIdent then
    let first := (← startOf node).line
    let last := (← endOf node).line
    checkGap previous first

    return last

  let mut cursor := previous

  for child in node.getArgs do
    cursor ← blankLines child cursor

  return cursor

end Inspect
