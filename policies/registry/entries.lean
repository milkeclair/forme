import registry.verified
import proofs.basic
import proofs.paths
import proofs.modules
import proofs.sequence
import proofs.spacing
import proofs.usage

namespace Registry

def common : List Verified := [
  verified Proof.files,
  verified Proof.arguments,
  verified Proof.boolean,
  verified Proof.functions,
  verified Proof.phases,
  verified Proof.tests,
  verified Proof.declarations,
  verified Proof.properties,
  verified Proof.unusedInput,
  verified Proof.single,
  verified Proof.operations,
  verified Proof.directory,
  verified Proof.vague,
  verified Proof.words,
  verified Proof.repeated,
  verified Proof.chains,
  verified Proof.wrapper,
  verified Proof.privateAccess,
  verified Proof.ancestor,
  verified Proof.cycles
]

private def goOnly : List Verified := [
  verified Proof.packages, verified Proof.callable, verified Proof.testOnly,
  verified Proof.results, verified Proof.depth, verified Proof.aliasType, verified Proof.matching,
  verified Proof.deprecated, verified Proof.suppression, verified Proof.tidy
]

private def leanOnly : List Verified := [
  verified Proof.conclusion, verified Proof.hypothesis, verified Proof.simplification,
  verified Proof.returning, verified Proof.control, verified Proof.branches, verified Proof.blanks,
  verified Proof.noAxiom, verified Proof.trustedAxioms
]

private def script : List Verified := [
  verified Proof.methodGroup, verified Proof.renamed, verified Proof.typesOnly, verified Proof.contextFactory
]

private def references : List Verified := [
  verified Proof.source, verified Proof.binding, verified Proof.member, verified Proof.dependencies
]

private def types : List Verified := [verified Proof.contained, verified Proof.props]

private def shared := [verified Proof.paths, verified Proof.inlineShape, verified Proof.booleanName]

def go := goOnly ++ shared ++ [verified Proof.branches]

def lean := leanOnly ++ [
  verified Proof.suppression, verified Proof.depth, verified Proof.results, verified Proof.booleanName
]

def typescript := types ++ [
  verified Proof.paths, verified Proof.matching, verified Proof.deprecated, verified Proof.suppression,
  verified Proof.results, verified Proof.branches
] ++ references ++ script

def allRules := common ++ goOnly ++ types ++ references ++ script ++ leanOnly ++ shared

theorem registered_names :
    allRules.map (·.rule.name) = Specification.catalog.map (·.name) := by
  decide +kernel

theorem unique_names : (allRules.map (·.rule.name)).Nodup := by
  decide +kernel

end Registry
