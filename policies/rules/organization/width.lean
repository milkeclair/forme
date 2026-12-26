import rules.organization.graph

namespace Organization

def directoryWidth : Policy .width :=
  ⟨"ディレクトリ直下のファイル（テストを含む）数が上限を超えています。",
    fun ctx => inFolders ctx.graph.directories fun dir files =>
      #[⟨files.size, fun _ =>
        ⟨dir, s!"直下のファイル（テストを含む）は{files.size}件です。上限は10件です。",
          json% {"count":$(files.size), "limit":10}⟩⟩]⟩

end Organization
