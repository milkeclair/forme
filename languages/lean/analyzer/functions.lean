import shapes
import collections
open Lean Meta

namespace Inspect

structure Declaration where
  info : ConstantInfo
  syntaxNode : Syntax
  pos : Position

def baseName (name : Name) := name.eraseMacroScopes.getString!

-- 戻り値の関数や section 由来の変数を数えず、宣言に書かれた値引数を数える。
private def explicitNames (cmd : Syntax) : Array Syntax := Id.run do
  let mut result := #[]

  for binder in cmd[1][2][0].getArgs do
    if binder.isIdent then result := result.push binder

    if binder.isOfKind ``Parser.Term.explicitBinder then
      result := result ++ binder[1].getArgs

  return result

-- 引数で選択する全ての分岐を一意に解決できた場合だけ、公開操作の根拠にする。
def selections (cmd : Syntax) (targets : Array String) : Array String := Id.run do
  let some choice := cmd.find? (·.isOfKind `Lean.Parser.Term.match) | return #[]
  let some discr := choice.find? (·.isOfKind `Lean.Parser.Term.matchDiscr) | return #[]
  let name := discr[1]

  if !name.isIdent || !(explicitNames cmd).any (·.getId == name.getId) then return #[]

  let mut result := #[]

  for branch in choice[5][0].getArgs do
    let rhs := branch[3]
    let head := if rhs.isOfKind ``Parser.Term.app then rhs[0] else rhs

    if !head.isIdent then return #[]

    let candidates := targets.toList.filter fun target =>
      target == head.getId.toString || target.endsWith ("." ++ head.getId.toString)
    let [target] := candidates | return #[]
    result := result.push target

  return result.toList.eraseDups.toArray

private partial def statements (node : Syntax) : Nat :=
  let children := node.getArgs.foldl (fun count child => count + statements child) 0
  if [`Lean.Parser.Term.doSeqItem, `Lean.Parser.Term.let].contains node.getKind then children + 1
  else children

private def delegated (body : Expr) (args : Array Expr) : Option Name := do
  let callee ← body.getAppFn.constName?
  guard (!args.isEmpty && body.getAppArgs == args)

  return callee

structure Input where
  binder : Syntax
  value : Expr
  type : Expr

private def parameters (args : Array Expr) (decl : Declaration) : MetaM (Array Input) := do
  let names := explicitNames decl.syntaxNode
  let mut inputs := #[]

  for arg in args do
    let localDecl ← arg.fvarId!.getDecl

    if !localDecl.binderInfo.isExplicit || localDecl.type.isSort then continue

    if ← isProp localDecl.type then continue

    let some binder := names.find? (fun item => item.isIdent &&
      item.getId == localDecl.userName.eraseMacroScopes) | continue
    inputs := inputs.push ⟨binder, arg, localDecl.type⟩

  return inputs

private def measureInput (input : Input) (modules : NameSet × Expr) : Scan Nat := do
  let names ← shape input.type modules.1
  let position ← startOf input.binder
  emitShape position ⟨"input", names.size, 0⟩
  emitShape position ⟨"usage", names.size, unusedFields modules.2 (input.value, names)⟩

  return names.size

structure FunctionScope where
  modules : NameSet
  signature : String

def inspectFunction (decl : Declaration) (scope : FunctionScope) : Scan Nat := do
  let info := decl.info
  let some value := info.value? | return 0
  let count := statements decl.syntaxNode
  let key := info.name.toString
  let isFixed := decl.syntaxNode[1].isOfKind ``Parser.Command.instance
  forallTelescope info.type fun _ result => do
    let fields ← shape result scope.modules
    emitShape decl.pos ⟨"output", fields.size, 0⟩

  lambdaTelescope value fun args expression => do
    inspectCollections expression (decl.pos, scope.modules)
    let inputs ← parameters args decl
    let env ← getEnv
    let target := (delegated expression.consumeMData args).filter fun name =>
      !env.isProjectionFn name && !(env.find? name).any (·.isCtor)

    for input in inputs do
      if input.type.isConstOf ``Bool && decl.syntaxNode[1].isOfKind ``Parser.Command.definition then
        let name := input.binder.getId.toString
        fact (← startOf input.binder) <| json% {"kind":"flag","name":$name}

      let size ← measureInput input (scope.modules, expression)

      if let some callee := target then
        fact decl.pos <| json% {"kind":"forward","source":$key,"target":$(callee.toString),"properties":$size}

    fact decl.pos <| json% {"kind":"function","key":$key,"parameters":$(inputs.size),
      "hasFixedParameters":$isFixed,"statements":$count,"signature":$(scope.signature),
      "wrapper":$(target.isSome && !isFixed)}

    return count

end Inspect
