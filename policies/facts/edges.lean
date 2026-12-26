import facts.path

namespace Siblings

-- 同名の子ディレクトリと、テスト専用の依存が別の循環に混ざるのを防ぐ。
structure Scope where
  parent : List String
  test : Bool
  deriving BEq

structure Edge where
  id : Nat
  scope : Scope
  source : String
  target : String

def siblingEdge (fact : Fact) : Option Edge := do
  let .dependency dependency := fact.subject | none
  guard (!dependency.typeOnly)

  let source := parts dependency.path.source
  let target := parts dependency.path.target
  let (sourceSuffix, targetSuffix) := diverge source target
  let parent := source.take (source.length - sourceSuffix.length)

  -- 親子間の参照では片方の残りパスが空になるため、兄弟間の辺を作らない。
  return {
    id := fact.id
    scope := ⟨parent, dependency.test⟩
    source := ← sourceSuffix.head?
    target := ← targetSuffix.head?
  }

def siblingEdges (facts : Array Fact) :=
  (facts.filterMap siblingEdge).toList.eraseDupsBy fun left right =>
    left.scope == right.scope && left.source == right.source && left.target == right.target

def step (edges : List Edge) (seen : List String) :=
  let next := edges.filterMap fun edge =>
    if edge.source ∈ seen ∧ edge.target ∉ seen then some edge.target else none

  seen ++ next.eraseDups

def reachable (edges : List Edge) (seen : List String) : Nat → List String
  | 0 => seen
  | remaining + 1 =>
    let next := step edges seen

    if next.length == seen.length then seen else reachable edges next remaining

end Siblings
