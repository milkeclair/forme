import Lean
import main

open Lean

private def trusted := [`propext, `Classical.choice, `Quot.sound]

private def checkImports (name : Name) (imports : Array Import) : Elab.Command.CommandElabM Unit := do
  let root := name.getRoot
  let layers := [`contracts, `specifications, `facts]
  if !layers.contains root then return

  for item in imports do
    let dependency := item.module.getRoot
    if [`Init, `Std, `Lean, `facts, root].contains dependency then continue
    if root == `specifications && dependency == `contracts then continue

    throwError "proofs/independentSpec: {name} → {item.module}"

run_cmd do
  let env ← getEnv
  let mut count := 0
  for index in [:env.header.moduleNames.size] do
    let name := env.header.moduleNames[index]!
    let part := env.header.moduleData[index]!
    let root := name.getRoot
    if ![`contracts, `specifications, `facts, `rules, `proofs, `registry, `protocol, `main].contains root then continue

    checkImports name part.imports
    for symbol in part.constNames do
      let some info := env.find? symbol | continue
      if let .axiomInfo _ := info then
        throwError "proofs/noAxiom: {symbol}"

      if (privateToUserName symbol).isInternal || !(info.isTheorem || root == `registry || root == `specifications) then continue

      let invalid := (← collectAxioms symbol).filter (!trusted.contains ·)
      unless invalid.isEmpty do
        throwError "proofs/trustedAxioms: {symbol} depends on {invalid}"

      count := count + 1

  IO.println s!"checked declarations: {count}"
