import facts.tree
import rules.files.lineCount

private def maxHelperLines := 20

private def maxStatements := 3

private def sameOwner (scope : HelperScope) : Bool := Id.run do
  if scope.groups.isEmpty then return true

  let source := directoryOf scope.file
  let target := directoryOf scope.consumer
  let some group := boundary scope.groups source | return false
  let owner := source.take (group.length + 1)

  -- 公開入口の統合や、別のモジュールへの移動は提案しない。
  return source != owner && owner.isPrefixOf target && boundary scope.groups target == some group

private def canMerge (helper : Helper) : Bool :=
  helper.scope.all sameOwner &&
  helper.consumers == 1 &&
  helper.lines <= maxHelperLines &&
  helper.statements <= maxStatements &&
  helper.merged <= fileLineLimit

def singleConsumer : Rule :=
  ⟨"modules/singleConsumer", "小さな専用ヘルパーは唯一の利用元にまとめてください。",
    selectFacts fun
      | .helper helper => canMerge helper
      | _ => false⟩

theorem merge_respects_limit (helper : Helper) (allowed : canMerge helper = true)
    (id : Nat) : lineCount.run #[⟨id, .file ⟨helper.merged⟩⟩] = #[] := by
  simp only [canMerge, Bool.and_eq_true, beq_iff_eq, decide_eq_true_eq] at allowed
  simp only [lineCount, Nat.toString_eq_repr, gt_iff_lt, selectFacts, List.size_toArray,
      List.length_cons, List.length_nil, Nat.zero_add, List.filterMap_toArray', Array.mk.injEq,
      List.filterMap_eq_nil_iff, List.mem_cons, List.not_mem_nil, or_false, ite_eq_right_iff,
      reduceCtorEq, imp_false, Bool.not_eq_true, forall_eq, decide_eq_false_iff_not, Nat.not_lt]

  exact allowed.2

private theorem merge_conditions (helper : Helper) (allowed : canMerge helper = true) :
    helper.scope.all sameOwner = true ∧ helper.consumers = 1 ∧
      helper.lines ≤ maxHelperLines ∧ helper.statements ≤ maxStatements ∧ helper.merged ≤ fileLineLimit := by
  simp only [canMerge, Bool.and_eq_true, beq_iff_eq, decide_eq_true_eq] at allowed
  obtain ⟨⟨⟨⟨scope, unique⟩, lines⟩, statements⟩, merged⟩ := allowed

  exact ⟨scope, unique, lines, statements, merged⟩
