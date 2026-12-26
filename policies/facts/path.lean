import facts.subject

def parts (path : String) :=
  ((path.toList.splitOn '/').map String.ofList).filter fun part => part != "" && part != "."

def diverge : List String → List String → List String × List String
  | source :: restSource, target :: restTarget =>
    if source == target then diverge restSource restTarget
    else (source :: restSource, target :: restTarget)

  | source, target => (source, target)

-- 指定がネストした場合は、対象に最も近いグループを優先する。
def boundary (groups : List String) (directory : List String) :=
  let candidates := (groups.map parts).filter (·.isPrefixOf directory)

  candidates.foldl (fun best candidate =>
    match best with
    | none => some candidate
    | some current => if current.length < candidate.length then some candidate else best
  ) none

theorem diverge_common_prefix (parent source target : List String) :
    diverge (parent ++ source) (parent ++ target) = diverge source target := by
  induction parent with
  | nil => rfl

  | cons _ _ ih =>
    simp only [List.cons_append, diverge, BEq.rfl, ↓reduceIte]

    exact ih
