import source.model

open Lean Meta

namespace Inspect

structure LetKind where
  exempt : Bool
  flag : Bool

structure LocalNames where
  proofs : NameSet := {}
  types : NameSet := {}
  values : NameSet := {}
  lets : NameMap (List LetKind) := {}

structure Binders where
  locals : LocalNames := {}
  letOrder : Option (IO.Ref (NameMap (List LetKind))) := none
  parameters : NameSet := {}
  theoremArgs : Bool := false

-- 構造体は関数本体を持たないので、型パラメータも宣言の型から調べる。
private def exemptParameters (type : Expr) : MetaM NameSet := do
  forallTelescope type fun args _ => do
    let mut result := (∅ : NameSet)

    for arg in args do
      let binder ← arg.fvarId!.getDecl

      if binder.type.isSort || (← isProp binder.type) then
        result := result.insert binder.userName.eraseMacroScopes

    return result

private def register (names : LocalNames) (binder : LocalDecl) : MetaM LocalNames := do
  let name := binder.userName.eraseMacroScopes
  let proof ← isProp binder.type
  let isType := binder.type.isSort
  let mut result := names

  if proof then
    result := {names with proofs := names.proofs.insert name}
  else if isType then
    result := {names with types := names.types.insert name}
  else
    result := {names with values := names.values.insert name}

  if binder.isLet (allowNondep := true) then
    let kinds := names.lets.getD name []
    result := {result with lets := names.lets.insert name (kinds ++ [⟨proof || isType, binder.type.isConstOf ``Bool⟩])}

  return result

private def localKinds (body : Expr) : MetaM LocalNames := do
  let names ← IO.mkRef ({} : LocalNames)
  let seen ← IO.mkRef (∅ : FVarIdSet)

  -- 引数と同名のローカル変数まで、引数の型によって免除しない。
  lambdaTelescope body fun args value => do
    for arg in args do
      seen.modify (·.insert arg.fvarId!)

    Meta.forEachExpr value fun _ => do
      for binder in ← getLCtx do
        if (← seen.get).contains binder.fvarId then continue

        seen.modify (·.insert binder.fvarId)
        names.set (← register (← names.get) binder)

  return ← names.get

def binderKinds (info : ConstantInfo) : MetaM Binders := do
  let parameters ← exemptParameters info.type
  let locals ← match info.value? (allowOpaque := true) with
    | some body => localKinds body
    | none => pure {}

  return ⟨locals, some (← IO.mkRef locals.lets), parameters, info.isTheorem⟩

private def identifier (node : Syntax) (isSingle : Bool) : Scan Unit := do
  if !node.isIdent || !node.getId.isAtomic || node.getPos?.isNone then return

  let name := node.getId.eraseMacroScopes.toString

  if name != "_" then
    fact (← startOf node) <| json% {"kind":"identifier","name":$name,"single":$isSingle}

private def variableName (node : Syntax) (locals : LocalNames) : Scan Unit := do
  let name := node.getId.eraseMacroScopes
  let isShortAllowed := locals.proofs.contains name || locals.types.contains name
  identifier node (!isShortAllowed)

-- 同じ宣言で have h と let h を使う場合も、証明と値を個別に扱う。
private def letName (node : Syntax) (ctx : Binders) : Scan Unit := do
  let some order := ctx.letOrder | return ← variableName node ctx.locals
  let name := node.getId.eraseMacroScopes
  let some (kind :: rest) := (← order.get).find? name | return ← variableName node ctx.locals
  order.modify (·.insert name rest)
  identifier node (!kind.exempt)

  if kind.flag && !ctx.theoremArgs && name.toString != "_" then
    fact (← startOf node) <| json% {"kind":"flag","name":$(name.toString)}

-- パターンの先頭の構築子、型注釈、既存のフィールド名は宣言に含めない。
private partial def patternNames (node : Syntax) (ctx : Binders) : Scan Unit := do
  if node.isIdent then
    let name := node.getId.eraseMacroScopes

    if ctx.locals.values.contains name || ctx.locals.proofs.contains name ||
        ctx.locals.types.contains name || ctx.parameters.contains name then
      variableName node ctx.locals

    return

  let kind := node.getKind

  if kind == ``Parser.Term.dotIdent || kind == ``Parser.Term.inaccessible then return

  if kind == ``Parser.Term.app || kind == ``Parser.Term.typeAscription then
    return ← patternNames node[1] ctx

  if kind == ``Parser.Term.structInstField then
    let field := if node[1].getNumArgs == 0 then node[0][0] else node[1][0][2]

    return ← patternNames field ctx

  for child in node.getArgs do
    patternNames child ctx

private def parameterNames (binders : Syntax) (ctx : Binders) : Scan Unit := do
  for binder in binders.getArgs do
    if binder.isIdent then
      identifier binder (!ctx.theoremArgs && !ctx.parameters.contains binder.getId)

    if [``Parser.Term.explicitBinder, ``Parser.Term.implicitBinder,
        ``Parser.Term.strictImplicitBinder].contains binder.getKind then
      for name in binder[1].getArgs do
        if name.isIdent then
          let isExempt := ctx.theoremArgs || ctx.parameters.contains name.getId
          identifier name (!isExempt)

private def fieldName (node : Syntax) := identifier node (isSingle := false)

def checkBinding (node : Syntax) (ctx : Binders) : Scan Unit := do
  let kind := node.getKind

  if kind == ``Parser.Command.structSimpleBinder then
    fieldName node[1]
  else if [``Parser.Command.structExplicitBinder, ``Parser.Command.structImplicitBinder,
      ``Parser.Command.structInstBinder].contains kind then
    for field in node[2].getArgs do
      fieldName field
  else if kind == ``Parser.Command.declSig || kind == ``Parser.Command.optDeclSig then
    parameterNames node[0] ctx
  else if kind == ``Parser.Term.letIdDecl then
    letName node[0][0] ctx
    parameterNames node[1] {parameters := ctx.locals.proofs.union ctx.locals.types}
  else if kind == ``Parser.Term.doIdDecl then
    variableName node[0] ctx.locals
  else if kind == ``Parser.Term.basicFun then
    let locals := {ctx.locals with types := ctx.locals.types.union ctx.parameters}
    patternNames node[0] {ctx with locals}
  else if [``Parser.Term.doPatDecl, ``Parser.Term.letPatDecl].contains kind then
    patternNames node[0] ctx
  else if kind == ``Parser.Term.doLetElse then
    patternNames node[3] ctx
  else if kind == ``Parser.Term.matchAlt || kind == ``Parser.Term.doForDecl then
    patternNames node[1] ctx

end Inspect
