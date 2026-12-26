import source.model

open Lean Meta

namespace Inspect

structure Elements where
  reason : Option String := none
  sources : Array String := #[]
  constructed : Nat := 0
  deriving Inhabited

abbrev Paths := Array Elements

def unresolved (message : String) : Paths := #[{reason := some message}]

def bounded (paths : Paths) : Paths :=
  if paths.size > 64 then unresolved "分岐の組み合わせが多すぎます。" else paths

private def combine (first second : Elements) : Elements :=
  let reason := first.reason.orElse (fun _ => second.reason)
  ⟨reason, first.sources ++ second.sources, first.constructed + second.constructed⟩

def combinePaths (left right : Paths) : Paths :=
  bounded <| left.flatMap fun first => right.map (combine first)

private def unpack (expr : Expr) : Scan Expr :=
  lambdaTelescope expr fun _ body => zetaReduce body

private def iteration (args : Array Expr) : Scan (Array Expr) := do
  let initial := args[args.size - 2]!
  let step := args.back!.consumeMData

  if !step.isLambda then return #[]

  let function := step.bindingBody!.consumeMData

  if !function.isLambda then return #[]

  -- ループ変数は生成元に含めず、更新先の配列だけに初期値を代入する。
  let body := function.bindingBody!.instantiate1 (initial.liftLooseBVars 0 1)
  let action := step.updateLambdaE! step.bindingDomain! body

  return #[initial, ← unpack action]

private def mapped (expr : Expr) : Scan Expr := do
  let args := expr.getAppArgs
  -- Array.filterMap は配列の後に走査範囲も取る。
  let callback := args[2]!

  if !callback.isLambda then return callback

  lambdaTelescope callback fun params body => do
    let result ← zetaReduce body

    if params[0]? == some result then return args[3]!

    return result

def branches (expr : Expr) : Scan (Option (Array Expr)) := do
  let some name := expr.getAppFn.constName? | return none
  let args := expr.getAppArgs

  if name == ``ite || name == ``dite then
    return some (← (args.extract (args.size - 2)).mapM unpack)

  if let some matcher ← matchMatcherApp? expr then
    if !matcher.remaining.isEmpty then return some #[]

    return some (← matcher.alts.mapM unpack)

  if name == ``ForIn.forIn then return some (← iteration args)

  if name == ``Bind.bind then
    let action := args[args.size - 2]!
    let continuation := args.back!

    if !continuation.isLambda then return some #[]

    return some #[← zetaReduce (continuation.bindingBody!.instantiate1 action)]

  if [``Array.map, ``List.map, ``Array.flatMap, ``List.flatMap, ``Array.filterMap,
      ``List.filterMap].contains name then
    return some #[← mapped expr]

  if name == ``Array.filter then return some #[args[2]!]

  if [``Array.toList, ``List.filter, ``List.eraseDupsBy, ``Id.run, ``Pure.pure,
      ``ForInStep.yield, ``ForInStep.done, ``Option.some, ``List.toArray, ``Array.mk].contains name then
    return some #[args.back!]

  return none

end Inspect
