import rules.organization.graph

namespace Organization

private def limit := 10

private def tooWide (files : Names) := decide (files.size > limit)

def directoryWidth : Policy :=
  ⟨"modules/directoryWidth", "ディレクトリ直下のファイル（テストを含む）数が上限を超えています。",
    fun ctx => inFolders ctx.graph.directories fun dir files =>
      if tooWide files then
        #[⟨dir, s!"直下のファイル（テストを含む）は{files.size}件です。上限は{limit}件です。",
          json% {"count":$(files.size), "limit":$limit}⟩]
      else #[]⟩

private theorem width_limit (files : Names) : tooWide files = true ↔ 11 ≤ files.size := by
  simp only [tooWide, limit, gt_iff_lt, decide_eq_true_eq]

  exact Nat.succ_le_iff.symm

end Organization
