import branches

open Lean Meta

namespace Inspect

private def modulePath (name : Name) (modules : NameSet) : Scan (Option String) := do
  let env ← getEnv
  let some idx := env.getModuleIdxFor? name | return none
  let origin := env.header.moduleNames[idx.toNat]!

  if !modules.contains origin then return none

  return some (origin.toString.replace "." "/" ++ ".lean")

private def recordSlots (expr : Expr) (modules : NameSet) : Scan Unit := do
  let some name := expr.getAppFn.constName? | return
  let env ← getEnv
  let some (.ctorInfo ctor) := env.find? name | return
  if !isStructure env ctor.induct then return

  if expr.getAppNumArgs != ctor.numParams + ctor.numFields then return

  let keys := getStructureFields env ctor.induct
  let args := expr.getAppArgs.extract ctor.numParams
  let file := (← read).path

  for key in keys, arg in args do
    let some symbol := arg.consumeMData.constName? | continue
    let some target ← modulePath symbol modules | continue
    if target == file then continue

    let info ← getConstInfo symbol
    let shape := toString (← ppExpr info.type)
    let slot := json% {"file":$file, "target":$target,"shape":$shape,"slot":$(key.toString)}
    modify fun out => {out with slots := out.slots.push slot}

private def calculated (field : Expr) (modules : NameSet) : Scan Bool := do
  let env ← getEnv

  return (field.find? fun expr => Id.run do
    if !expr.isApp then return false

    let some name := expr.getAppFn.constName? | return false
    let some idx := env.getModuleIdxFor? name | return false

    return modules.contains env.header.moduleNames[idx.toNat]! && !(env.find? name).any (·.isCtor)).isSome

-- 複数の可変変数を持つループは、更新状態を組にまとめて返す。
private def projectState (value : Expr) : Scan (Option (Array Expr)) := do
  let some name := value.getAppFn.constName? | return none

  if name != ``Prod.fst && name != ``Prod.snd then return ← branches value

  if value.getAppNumArgs != 3 then return none

  let loopState := value.appArg!.consumeMData.headBeta

  if loopState.isAppOfArity ``Prod.mk 4 then
    return some #[if name == ``Prod.fst then loopState.appFn!.appArg! else loopState.appArg!]

  let some choices ← branches loopState | return none

  return some (choices.map fun choice => mkApp value.appFn! choice)

private partial def inspectElements (expr : Expr) (modules : NameSet) : Scan Paths := do
  let value := expr.consumeMData.headBeta

  if value.isFVar then return #[{}]

  let some name := value.getAppFn.constName? | return unresolved "生成元の宣言が不明です。"
  let args := value.getAppArgs

  if [``List.nil, ``Array.empty, ``Option.none].contains name then return #[{}]

  if let some choices ← projectState value then
    if choices.isEmpty then return unresolved "分岐の返却先が不明です。"

    let paths ← choices.mapM fun choice => inspectElements choice modules

    return bounded paths.flatten

  if [``List.cons, ``Array.push, ``HAppend.hAppend, ``List.append, ``Array.append].contains name then
    let left ← inspectElements args[args.size - 2]! modules
    let right ← inspectElements args.back! modules

    return combinePaths left right

  let env ← getEnv

  if let some (.ctorInfo ctor) := env.find? name then
    if !isStructure env ctor.induct then return unresolved "構造体以外の値が含まれます。"

    for arg in args.extract ctor.numParams do
      if ← calculated arg modules then return #[{constructed := 1}]

    return #[{}]

  if (← modulePath name modules).isSome then return #[{sources := #[name.toString]}]

  return unresolved s!"{name} の返却経路を追跡できません。"

private def completeness (expr : Expr) (element : Name) : Scan Json := do
  let env ← getEnv
  let hasConstructor := expr.getUsedConstants.any fun name =>
    match env.find? name with
    | some (.ctorInfo ctor) => ctor.induct == element

    | _ => false

  return json% {"construction":$(!hasConstructor),"sources":false,"types":true}

def inspectCollections (expr : Expr) (context : Position × NameSet) : Scan Unit := do
  let (pos, modules) := context
  expr.forEach fun node => do
    if node.isApp then recordSlots node modules

  let result ← inferType expr

  if !result.isAppOf ``List && !result.isAppOf ``Array then return

  let some element := (← whnf result.appArg!).getAppFn.constName? | return
  let file ← location pos
  let isExcluded := element == ``String || !isStructure (← getEnv) element
  let reason := if isExcluded then some "要素型がレコードではありません。" else none
  let paths ← if isExcluded then pure #[] else inspectElements (← zetaReduce expr) modules
  let known ← completeness expr element
  let paths := paths.map fun path =>
    let proof := if path.reason.isSome && path.constructed == 0 then known else Json.null

    json% {"reason":$(path.reason),"known":$proof,"types":[$(element.toString)],
      "sources":$(path.sources),"constructed":$(path.constructed)}
  let item := json% {"location":$file,"paths":$paths,"excluded":$reason}
  modify fun out => {out with aggregates := out.aggregates.push item}

end Inspect
