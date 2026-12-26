import facts.subject

private def minProperties := 3

def transfers (facts : Array Fact) : Array Forwarding :=
  facts.filterMap fun fact => do
    let .forward edge := fact.subject | none
    guard (edge.properties >= minProperties)

    return ⟨edge, fact.id⟩

-- 中継する関数すべてに同じ指摘を出さず、転送を始めた箇所を示す。
def startsChain (edges : Array Forwarding) (edge : Forwarding) : Bool :=
  let hasPredecessor := edges.toList.any (·.target == edge.source)
  let hasSuccessor := edges.toList.any (·.source == edge.target)

  !hasPredecessor && hasSuccessor

def passThrough : Rule :=
  ⟨"functions/passThrough", "入力を使わずに複数の関数で転送しています。", fun facts =>
    let edges := transfers facts

    (edges.filter (startsChain edges)).map (·.id)⟩

theorem chain_iff (edges : Array Forwarding) (edge : Forwarding) :
    startsChain edges edge = true ↔
    (∀ e ∈ edges, e.target ≠ edge.source) ∧ ∃ e ∈ edges, e.source = edge.target := by
  simp only [startsChain, Bool.and_eq_true, Bool.not_eq_true']
  simp only [List.any_eq_false, List.any_eq_true, Array.mem_toList_iff, beq_iff_eq]
