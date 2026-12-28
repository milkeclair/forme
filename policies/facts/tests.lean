import Lean.Data.Json

open Lean

namespace TestFlow

structure CallForm where
  chained : Bool
  inlineCall : Bool
  hasInput : Bool
  conditional : Bool
  errorGuard : Bool
  deriving FromJson, Inhabited

structure Use where
  origins : Array Nat
  helpers : Array Nat
  form : CallForm
  deriving FromJson, Inhabited

def Use.sources (item : Use) := if item.origins.isEmpty then item.helpers else item.origins

structure Span where
  previous : Nat
  line : Nat
  whitespace : Bool
  deriving FromJson, Inhabited

structure Statement where
  span : Span
  subtest : Bool
  use : Option Use
  bindings : Array Nat
  deriving FromJson, Inhabited

inductive Phase where
  | arrange | act | consume
  deriving BEq, DecidableEq, ToJson, Inhabited

inductive Boundary where
  | cases
  | phases (before after : Phase)

structure Gap where
  boundary : Boundary
  confirmed : Bool
  span : Span
  reason : String

def Gap.insert (gap : Gap) : Option Nat :=
  if gap.confirmed && gap.span.whitespace && gap.span.previous > 0 &&
      gap.span.line == gap.span.previous + 1 then some gap.span.line else none

end TestFlow

namespace TestPath

structure Guard where
  slot : Nat
  op : String
  value : String
  truth : Bool
  domain : String
  deriving FromJson

structure Branch where
  owner : String
  condition : Guard
  requires : Option (List Guard)
  guards : List Guard
  effect : String
  deriving FromJson

structure Invocation where
  target : String
  inputs : Array String
  check : String
  expected : String
  guards : List Guard
  deriving FromJson

inductive Certainty where
  | no | possible | yes
  deriving DecidableEq, Inhabited

structure Witness where
  reaches : Certainty
  verifies : Certainty

structure Requirement where
  label : String
  feasible : Certainty
  calls : List Witness
  uncertainty : String

end TestPath
