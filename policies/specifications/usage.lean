import contracts.rule

namespace Specification

open Contract

def packages := criterion "unused/packages" fun
  | .packageUsage item => !item.imports.production && !item.imports.tests
  | _ => false

def callable := criterion "unused/functions" fun
  | .functionUsage item => (item.owner.production || item.owner.tests) &&
    !item.calls.production && !item.calls.tests && item.exported
  | _ => false

def testOnly := criterion "unused/testOnly" fun
  | .functionUsage item => item.owner.production && !item.calls.production && item.calls.tests
  | _ => false

def source := criterion "unused/files" fun
  | .script (.source item) => if item.shipped then item.support else !(item.support && item.tested)
  | _ => false

def binding := criterion "unused/exports" fun
  | .script (.binding item) => item.shipped && !item.published && !item.referenced
  | _ => false

def member := criterion "unused/exportMembers" fun
  | .script (.member item) => item.shipped && !item.published && !item.referenced
  | _ => false

def dependencies := criterion "unused/dependencies" fun
  | .script (.packageRef item) =>
    !["@biomejs/biome", "typescript", "@milkeclair/forme"].contains item.name && !item.imported &&
      (if item.name.startsWith "@types/" then !item.typeUse else !item.configured && !item.command)
  | _ => false

def deprecated := criterion "deprecated/api" fun
  | .observed (.deprecation _) => true
  | _ => false

def suppression := criterion "comments/noSuppression" fun
  | .observed .suppression => true
  | _ => false

def tidy := criterion "dependencies/tidy" fun
  | .observed (.moduleDiff status diff) => status != 0 && !diff.isEmpty
  | _ => false

def methodGroup := criterion "exports/groupedFunctions" fun
  | .observed (.methods item) =>
    let groups := item.selections.filter (!·.isEmpty)
    let count := groups.toList.flatMap (·.toList) |>.eraseDups.length
    !item.published && count > 1 && groups.size > 1 && groups.any (·.size < count)
  | _ => false

private def hook (name : String) :=
  name.startsWith "use" && ((name.drop 3).front?.all fun char => char.isUpper || char.isDigit)

def renamed := criterion "naming/hookAlias" fun
  | .observed (.renamed name target) => hook name && !hook target
  | _ => false

def typesOnly := criterion "modules/typeOnlyContract" fun
  | .observed (.moduleFile name typeOnly) => name == "contracts.ts" && !typeOnly
  | _ => false

def contextFactory := criterion "react/noContext" fun
  | .observed .contextFactory => true
  | _ => false

def uncovered (path : TestPath.Requirement) : Bool :=
  path.feasible == .yes && path.calls.all fun call =>
    call.reaches == .no || call.verifies == .no

def pathCoverage := criterion "tests/pathCoverage" fun
  | .testPaths paths => paths.any uncovered
  | _ => false

end Specification
