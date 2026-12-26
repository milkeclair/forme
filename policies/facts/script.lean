import Lean.Data.Json

open Lean

structure SourceUse where
  shipped : Bool
  support : Bool
  tested : Bool
  deriving FromJson

structure ExportUse where
  name : String
  shipped : Bool
  published : Bool
  referenced : Bool
  tested : Bool
  deriving FromJson

structure PackageUse where
  name : String
  imported : Bool
  typeUse : Bool
  configured : Bool
  command : Bool
  deriving FromJson

structure MethodUse where
  names : Array String
  selections : Array (Array String)
  published : Bool
  deriving FromJson

inductive ScriptUsage where
  | source (use : SourceUse)
  | binding (use : ExportUse)
  | member (use : ExportUse)
  | packageRef (use : PackageUse)
