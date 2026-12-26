import source.signatures
import source.bindings
import source.proofs
import source.spacing

open Lean Meta

namespace Inspect

private def booleanArgument (term : Syntax) : Bool :=
  term.isIdent && [`true, `false].contains term.getId

private def isSequence (node : Syntax) : Bool :=
  node.isOfKind `null && node.getArgs.any (fun item =>
    item.isOfKind `Lean.Parser.Term.doSeqItem || item.isOfKind `Lean.cdot ||
    item.isOfKind `Lean.Parser.Term.matchAlt || item.getKind.toString.startsWith "Lean.Parser.Tactic.")

structure Context where
  binders : Binders
  runtime : Bool

partial def visitSyntax (node : Syntax) (ctx : Context) : Scan Unit := do
  if node.isAtom || node.isIdent || node.isMissing then return

  if node.getKind.toString.startsWith "Lean.Parser.Term.quot" then return

  observeOption node
  checkBinding node ctx.binders
  checkProof node ctx.binders.locals.proofs
  let runtime := ctx.runtime && !node.isOfKind ``Parser.Term.byTactic

  if isSequence node then sequence node.getArgs

  if runtime && node.isOfKind ``Parser.Term.app && node[1].getArgs.any booleanArgument then
    let size := node[1].getNumArgs
    fact (← startOf node) <| json% {"kind":"call","arguments":$size,"boolean":true}

  for child in node.getArgs do
    visitSyntax child {ctx with runtime}

def parse (source : Source) (env : Environment) : IO (Array Syntax × Array Name) := do
  let input := Parser.mkInputContext source.text.source source.path
  let (header, initial, messages) ← Parser.parseHeader input
  let mut parser := initial
  let mut commands := #[]

  repeat
    let (cmd, next, log) := Parser.parseCommand input {env, options := {}} parser messages

    if log.hasErrors then
      let message ← log.toList.head!.toString
      throw <| IO.userError message

    if Parser.isTerminalCommand cmd then break

    commands := commands.push cmd
    parser := next

  return (commands, (Elab.headerToImports header (includeInit := false)).map (·.module))

end Inspect
