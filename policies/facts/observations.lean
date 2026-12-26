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

structure Adjacency where
  returning : Bool
  control : Bool
  branch : Bool
  deriving FromJson

inductive Observation where
  | result (output : Returns)
  | depth (parents : Nat)
  | alias (item : AliasInfo)
  | matching (pair : ShapePair)
  | props (properties : Nat) (repeated : Bool)
  | overlap (source target : Nat)
  | deprecation
  | suppression
  | neighbors (pair : Adjacency)
