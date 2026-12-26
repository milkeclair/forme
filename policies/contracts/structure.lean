import contracts.classifier

namespace Structure

inductive Kind where
  | width | repeated | owners | scattered | exposed | aggregate | levels | responsibilities
  deriving DecidableEq

def Kind.label : Kind → String
  | .width => "modules/directoryWidth"
  | .repeated => "modules/repeatedPrefix"
  | .owners => "modules/mixedOwnership"
  | .scattered => "modules/scatteredUse"
  | .exposed => "modules/exposedImplementation"
  | .aggregate => "functions/mixedAggregation"
  | .levels => "files/mixedLevels"
  | .responsibilities => "files/mixedResponsibilities"

structure PrefixGroup where
  count : Nat
  total : Nat
  published : Bool
  linked : Bool

structure DoubleUse where
  external : Nat
  shared : Nat
  independent : Bool

structure Construction where
  known : Bool
  built : Nat
  sources : Nat
  types : Nat

structure Route where
  different : Bool
  sameFile : Bool
  outside : Bool
  direct : Bool

structure Groups where
  sharedCaller : Bool
  sharedReceiver : Bool
  dedicated : Bool

abbrev Input : Kind → Type
  | .width | .owners => Nat
  | .repeated => PrefixGroup
  | .scattered => Bool × Bool
  | .exposed => DoubleUse
  | .aggregate => Construction
  | .levels => Route
  | .responsibilities => Groups

end Structure
