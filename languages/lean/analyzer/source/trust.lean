import source.model

open Lean Meta

namespace Inspect

-- 構文上の axiom だけでは、import 先の仮定を使った証明を識別できない。
def observeTrust (moduleName : Name) : Scan Unit := do
  let env ← getEnv
  let some index := env.getModuleIdx? moduleName | throwError "module missing: {moduleName}"

  for symbol in env.header.moduleData[index.toNat]!.constNames do
    let some info := env.find? symbol | continue
    let label := privateToUserName symbol
    let some range ← findDeclarationRanges? symbol | continue
    let pos := range.selectionRange.pos

    if let .axiomInfo _ := info then
      fact pos <| json% {"kind":"postulate","name":$(label.toString)}
      continue

    if label.isInternal || !(info.isTheorem || (← isProp info.type)) then continue

    let dependencies ← collectAxioms symbol

    if dependencies.isEmpty then continue

    fact pos <| json% {"kind":"proofUses","name":$(label.toString),
      "dependencies":$(dependencies.map (·.toString))}

end Inspect
