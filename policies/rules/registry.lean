import rules.typescript
import rules.proofs
import rules.spacing.adjacency
import rules.functions.limits
import rules.types.comparison
import rules.go
import rules.organization.review
import rules.modules.directoryLevel
import rules.files.lineCount
import rules.functions.parameterObject
import rules.functions.booleanArgument
import rules.spacing.testPhases
import rules.spacing.betweenFunctions
import rules.spacing.consecutiveDeclarations
import rules.types.propertyCount
import rules.functions.excessiveInput
import rules.modules.singleConsumer
import rules.modules.operationBoundary
import rules.naming.vagueName
import rules.naming.wordCount
import rules.functions.duplicateImplementation
import rules.functions.passThrough
import rules.functions.redundantWrapper
import rules.modules.imports.privateImport
import rules.modules.imports.noAncestorImport
import rules.modules.noCycle

import rules.unused.reachability

def goRules := [unusedPackages, unusedFunctions, testOnly, Limits.returnCount,
  Limits.nesting, redundantAlias, duplicateShape, deprecatedApi, noSuppression, dependencyDiff]

def leanRules := ProofStyle.proofStyle ++ SpacingPolicy.spacingRules

def typescriptRules := [overlappingShape, inlineProps, duplicateShape, deprecatedApi] ++ Script.checks

def additional := [overlappingShape, inlineProps] ++ Script.checks ++ leanRules

def rules : List Rule := [
  lineCount,
  parameterObject,
  booleanArgument,
  betweenFunctions,
  TestFlow.testPhases,
  TestFlow.betweenTestCases,
  consecutiveDeclarations,
  propertyCount,
  excessiveInput,
  singleConsumer,
  operationBoundary,
  directoryLevel,
  vagueName,
  wordCount,
  duplicateImplementation,
  passThrough,
  redundantWrapper,
  privateImport,
  noAncestorImport,
  noCycle
]
