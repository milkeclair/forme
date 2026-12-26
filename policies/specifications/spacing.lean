import contracts.rule

namespace Specification

open Contract

def functions := criterion "spacing/betweenFunctions" fun
  | .spacing gap => gap.adjacent
  | _ => false

def declarations := criterion "spacing/consecutiveDeclarations" fun
  | .spacing gap => gap.declarations > 5 && gap.declarations % 5 == 1
  | _ => false

def conclusion := criterion "proofs/explicitConclusion" fun
  | .observed (.conclusion count) => count > 1
  | _ => false

def hypothesis := criterion "proofs/explicitIntermediateType" fun
  | .observed (.hypothesis typed) => !typed
  | _ => false

def simplification := criterion "proofs/explicitSimp" fun
  | .observed (.simplify explicit) => !explicit
  | _ => false

def returning := criterion "spacing/beforeReturn" fun
  | .observed (.neighbors pair) => pair.after == .returning
  | _ => false

def control := criterion "spacing/aroundControl" fun
  | .observed (.neighbors pair) => pair.before == .control || pair.after == .control
  | _ => false

def branches := criterion "spacing/betweenCases" fun
  | .observed (.neighbors pair) => pair.before == .branch && pair.after == .branch
  | _ => false

def blanks := criterion "spacing/excessiveBlankLines" fun
  | .observed .extraBlank => true
  | _ => false

def editable (gap : TestFlow.Gap) :=
  gap.confirmed && gap.span.whitespace && gap.span.previous > 0 &&
    gap.span.line == gap.span.previous + 1

def phases := criterion "spacing/testPhases" fun
  | .testGap gap => editable gap && match gap.boundary with
    | .cases => false
    | .phases before after => before != after
  | _ => false

def tests := criterion "spacing/betweenTestCases" fun
  | .testGap gap => editable gap && match gap.boundary with
    | .cases => true
    | .phases .. => false
  | _ => false

def noAxiom := criterion "proofs/noAxiom" fun
  | .observed (.postulate _) => true
  | _ => false

def trustedAxioms := criterion "proofs/trustedAxioms" fun
  | .observed (.proofUses _ dependencies) =>
    dependencies.any fun name => !["propext", "Classical.choice", "Quot.sound"].contains name
  | _ => false

end Specification
