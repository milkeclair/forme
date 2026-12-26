import facts.script
import Lean.Data.Json

open Lean

structure Returns where
  count : Nat
  trailingError : Bool
  deriving FromJson

structure ShapePair where
  properties : Nat
  identical : Bool
  exposed : Bool
  deriving FromJson

structure AliasInfo where
  exposed : Bool
  simple : Bool
  generic : Bool
  deriving FromJson

inductive StatementKind where
  | plain | control | returning | branch
  deriving FromJson, DecidableEq

def StatementKind.label : StatementKind → String
  | .plain => "plain"
  | .control => "control"
  | .returning => "returning"
  | .branch => "branch"

structure Adjacency where
  before : StatementKind
  after : StatementKind
  deriving FromJson

inductive Observation where
  | result (output : Returns)
  | flag (name : String)
  | inlineFields (count : Nat)
  | depth (parents : Nat)
  | alias (item : AliasInfo)
  | matching (pair : ShapePair)
  | props (properties : Nat) (repeated : Bool)
  | overlap (source target : Nat)
  | deprecation (message : String)
  | moduleDiff (status : Nat) (diff : String)
  | suppression
  | neighbors (pair : Adjacency)
  | conclusion (depth : Nat)
  | hypothesis (typed : Bool)
  | simplify (onlyFlag : Bool)
  | extraBlank
  | methods (item : MethodUse)
  | renamed (name target : String)
  | moduleFile (name : String) (typeOnly : Bool)
  | contextFactory
  | postulate (name : String)
  | proofUses (name : String) (dependencies : List String)
