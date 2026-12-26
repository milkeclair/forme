import specifications.limits
import facts.tree

namespace Specification

open Contract

def ancestor := criterion "modules/noAncestorImport" fun
  | .dependency edge =>
    let source := parts edge.path.source
    let target := parts edge.path.target
    !edge.sourceGenerated && (target.length < source.length && target.isPrefixOf source)
  | _ => false

def privateAccess := criterion "modules/privateImport" fun
  | .dependency edge => Id.run do
    if edge.sourceGenerated || edge.visibility.entry || edge.visibility.declared then return false

    let source := parts edge.path.source
    let target := parts edge.path.target
    let groups := edge.path.groups

    match boundary groups target with
    | none => return (diverge source target).2.length > 1
    | some root =>
      let owner := target.take (root.length + 1)

      return target != owner && !(owner.isPrefixOf source && boundary groups source == some root)
  | _ => false

def operations := criterion "modules/operationBoundary" fun
  | .moduleBoundary decision => !decision.errors.isEmpty
  | _ => false

def directory := criterion "modules/directoryLevel" fun
  | .directoryIssue _ => true
  | _ => false

private def withinOwner (scope : HelperScope) : Bool := Id.run do
  if scope.groups.isEmpty then return true

  let source := directoryOf scope.file
  let target := directoryOf scope.consumer
  let some group := boundary scope.groups source | return false
  let owner := source.take (group.length + 1)

  return source != owner && owner.isPrefixOf target && boundary scope.groups target == some group

def single := criterion "modules/singleConsumer" fun
  | .helper info => info.scope.all withinOwner && info.consumers == 1 &&
    info.lines <= 20 && info.statements <= 3 && info.merged <= lines
  | _ => false

def vague := criterion "naming/vagueName" fun
  | .identifier item =>
    let name := item.name
    let isShort := item.single && name.length == 1
    ["data", "state", "obj", "tmp", "temp", "foo", "bar", "baz", "val", "res", "arr", "str"].contains name ||
      (isShort && name != "x" && name != "y" && name != "_")
  | _ => false

end Specification
