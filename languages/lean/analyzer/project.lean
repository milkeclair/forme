import functions
import source.syntaxChecks
import source.trust

open Lean Meta

namespace Inspect

structure References where
  targets : Array String := #[]
  calls : Array String := #[]
  values : Array String := #[]
  callable : Bool := false
  deriving ToJson, Inhabited

structure Link where
  name : String
  key : String
  location : String
  visible : Bool
  refs : References
  selections : Array String
  statements : Nat
  deriving ToJson

structure FileReport where
  path : String
  lines : Nat
  imports : Array String
  bindings : Array Link
  output : Output
  helper : Bool
  deriving ToJson

private def declarations (moduleName : Name) : MetaM (Std.HashMap (Nat × Nat × String) ConstantInfo) := do
  let env ← getEnv
  let some idx := env.getModuleIdx? moduleName | throwError "module missing: {moduleName}"
  let mut found : Std.HashMap (Nat × Nat × String) ConstantInfo := {}

  for name in env.header.moduleData[idx.toNat]!.constNames do
    let some range ← findDeclarationRanges? name | continue
    let some info := env.find? name | continue
    if !(info.isDefinition || info.isTheorem || isStructure env name) then continue

    if (privateToUserName name).isInternal || env.isProjectionFn name then continue

    let pos := range.selectionRange.pos
    found := found.insert (pos.line, pos.column, baseName (privateToUserName name)) info

  return found

-- 適用の途中の式を重ねて数えると、直接呼び出しまで関数値の受け渡しになる。
private partial def applications (expr : Expr) (arity : Std.HashMap Name Nat) :
    StateM References Unit := do
  match expr with
  | .lam _ _ body _ | .mdata _ body | .proj _ _ body => applications body arity
  | .letE _ _ value body _ =>
    applications value arity
    applications body arity
  | .app .. | .const .. =>
    let head := expr.getAppFn

    if let some name := head.constName? then
      if let some required := arity[name]? then
        if expr.getAppNumArgs >= required then
          modify fun refs => {refs with calls := refs.calls.push name.toString}
        else
          modify fun refs => {refs with values := refs.values.push name.toString}
    else
      applications head arity

    for arg in expr.getAppArgs do
      applications arg arity
  | _ => pure ()

private def references (info : ConstantInfo) (modules : NameSet) : MetaM References := do
  let some value := info.value? | return {}
  let env ← getEnv
  let mut targets := #[]
  let mut arity : Std.HashMap Name Nat := {}

  for target in value.getUsedConstants do
    let some idx := env.getModuleIdxFor? target | continue

    if !modules.contains env.header.moduleNames[idx.toNat]! || target == info.name then continue

    targets := targets.push target.toString
    let some item := env.find? target | continue

    if item.type.isForall then arity := arity.insert target item.type.getForallArity

  let initial : References := {targets, callable := info.type.isForall}

  return ((applications value arity).run initial).2

private def inspectDecl (decl : Declaration) (scope : FunctionScope) : Scan (Option Link) := do
  let info := decl.info
  let name := info.name
  let sourceName := privateToUserName name
  let pos := decl.pos
  let label := baseName sourceName
  fact pos <| json% {"kind":"identifier","name":$label,"single":false}

  if isStructure (← getEnv) name then
    let items ← fields name
    emitShape pos ⟨"model", items.size, 0⟩

    return none

  if info.isTheorem || (← isProp info.type) || info.type.isSort then return none

  if decl.syntaxNode[1].isOfKind ``Parser.Command.definition then
    observeResult decl.syntaxNode
    observeDepth decl.syntaxNode[1][3] {}

  let count ← inspectFunction decl scope
  let refs ← references info scope.modules

  return some ⟨label, name.toString, ← location pos, !isPrivateName name,
    refs, selections decl.syntaxNode refs.targets, count⟩

structure Project where
  modules : NameSet
  signatures : IO.Ref (Std.HashMap Expr Nat)

private def signature (project : Project) (info : ConstantInfo) : IO String := do
  let some value := info.value? | return ""
  let table ← project.signatures.get
  let key := table.getD value table.size
  project.signatures.set (table.insert value key)

  return toString key

private def inspectCommands (commands : Array Syntax) (project : Project) : Scan (Array Link) := do
  let source ← read
  observeTrust source.moduleName
  let table ← declarations source.moduleName
  let mut previous := Syntax.missing
  let mut cursor := 0
  let mut links := #[]

  for cmd in commands do
    between previous cmd
    previous := cmd
    cursor ← blankLines cmd cursor
    let mut binders : Binders := {}

    if declaration cmd && cmd[1][1][0].isIdent then
      let id := cmd[1][1][0]
      let pos ← startOf id

      if let some info := table[(pos.line, pos.column, baseName id.getId)]? then
        binders ← binderKinds info

        let scope := FunctionScope.mk project.modules (← signature project info)

        if let some item ← inspectDecl ⟨info, cmd, pos⟩ scope then
          links := links.push item

    visitSyntax cmd ⟨binders, !cmd[1].isOfKind ``Parser.Command.theorem⟩

  checkGap cursor (source.lines.size + 1)

  return links

def inspectFile (source : Source) (project : Project) : MetaM FileReport := do
  let (commands, imports) ← parse source (← getEnv)
  let (bindings, out) ← ((inspectCommands commands project).run source).run {}
  let deps := imports.filterMap fun name =>
    if project.modules.contains name then some (name.toString.replace "." "/" ++ ".lean") else none

  let isHelper := (commands.filter declaration).size == 1 && bindings.size == 1

  return ⟨source.path, source.lines.size, deps, bindings, out, isHelper⟩

end Inspect
