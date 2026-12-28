import facts.observations
import facts.tests
import facts.surface

open Lean

structure FileSize where
  lines : Nat
  deriving FromJson

structure IdentifierInfo where
  name : String
  single : Bool
  deriving FromJson

-- HTTPServer の S は直前も大文字だが、次が小文字なので別の単語が始まる。
def startsWord (current : Char) (neighbors : Char × Char) : Bool :=
  let (previous, next) := neighbors
  if current.isLower then !(previous.isLower || previous.isUpper)
  else current.isUpper && (!previous.isUpper || next.isLower)

def countWords : List Char → Char → Nat
  | [], _ => 0
  | current :: rest, previous =>
    let start := startsWord current (previous, rest.headD ' ')

    (if start then 1 else 0) + countWords rest current

structure Implementation where
  statements : Nat
  signature : String
  wrapper : Bool
  deriving FromJson

structure FunctionInfo where
  key : String
  parameters : Nat
  hasFixedParameters : Bool
  implementation : Implementation

structure CallInfo where
  arguments : Nat
  boolean : Bool
  deriving FromJson

structure Spacing where
  declarations : Nat
  adjacent : Bool
  deriving FromJson

inductive ShapeRole where
  | model | input | output | usage
  deriving FromJson, DecidableEq

structure Shape where
  role : ShapeRole
  properties : Nat
  unused : Nat
  deriving FromJson

structure Transfer where
  source : String
  target : String
  properties : Nat
  deriving FromJson

structure Forwarding extends Transfer where
  id : Nat

structure Visibility where
  entry : Bool
  declared : Bool
  deriving FromJson

structure FileLink where
  source : String
  target : String
  deriving FromJson

structure ImportPath where
  files : Option FileLink
  source : String
  target : String
  groups : List String
  deriving FromJson

structure Dependency where
  path : ImportPath
  sourceGenerated : Bool
  visibility : Visibility
  test : Bool
  typeOnly : Bool

structure HelperScope where
  file : String
  consumer : String
  groups : List String
  deriving FromJson

structure Helper where
  scope : Option HelperScope
  lines : Nat
  statements : Nat
  consumers : Nat
  merged : Nat
  deriving FromJson

structure Reachability where
  production : Bool
  tests : Bool
  deriving FromJson

structure PackageUsage where
  imports : Reachability
  deriving FromJson

structure FunctionUsage where
  owner : Reachability
  calls : Reachability
  exported : Bool
  deriving FromJson

inductive Subject where
  | script (usage : ScriptUsage)
  | observed (info : Observation)
  | testBranch (branch : TestPath.Branch)
  | testCall (call : TestPath.Invocation)
  | testPaths (requirements : List TestPath.Requirement)
  | testLine (row : TestFlow.Statement)
  | testGap (gap : TestFlow.Gap)
  | directoryIssue (issue : BoundaryDecision)
  | moduleBoundary (decision : BoundaryDecision)
  | packageUsage (info : PackageUsage)
  | functionUsage (info : FunctionUsage)
  | file (size : FileSize)
  | identifier (binding : IdentifierInfo)
  | function (info : FunctionInfo)
  | call (info : CallInfo)
  | spacing (gap : Spacing)
  | shape (info : Shape)
  | forward (edge : Transfer)
  | dependency (edge : Dependency)
  | helper (info : Helper)

structure Fact where
  id : Nat
  subject : Subject

structure Rule where
  name : String
  message : String
  run : Array Fact → Array Nat

def selectFacts (check : Subject → Bool) (facts : Array Fact) : Array Nat :=
  facts.filterMap fun fact =>
    if check fact.subject then some fact.id else none

theorem selected_iff (check : Subject → Bool) (facts : Array Fact) (id : Nat) :
    id ∈ selectFacts check facts ↔
      ∃ f ∈ facts, check f.subject = true ∧ f.id = id := by
  simp only [selectFacts, Array.mem_filterMap, Option.ite_none_right_eq_some, Option.some.injEq]

theorem reject_single (check : Subject → Bool) (item : Fact)
    (rejected : check item.subject = false) : selectFacts check #[item] = #[] := by
  simp only [selectFacts, List.size_toArray, List.length_cons, List.length_nil, Nat.zero_add,
    List.filterMap_toArray', rejected, Bool.false_eq_true, ↓reduceIte, List.filterMap_cons_none,
    List.filterMap_nil]
