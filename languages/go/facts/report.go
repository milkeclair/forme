package facts

type Surface struct {
	Inventory Inventory         `json:"inventory"`
	Inactive  []string          `json:"inactive"`
	Files     []SourceUnit      `json:"files"`
	Functions []*PublicFunction `json:"functions"`
	Selectors [][]string        `json:"selectors"`
}

type PublicFunction struct {
	Name     string   `json:"name"`
	Location string   `json:"location"`
	Entry    bool     `json:"entry"`
	Users    []string `json:"users"`
}

type Report struct {
	Surface Surface `json:"surface"`
	Facts   []Fact  `json:"facts"`
}

type Fact interface {
	kind() string
	Position() *Origin
}

type Origin struct {
	ID   int    `json:"id"`
	Kind string `json:"kind"`
	File string `json:"file"`
}

func (origin *Origin) Position() *Origin { return origin }

func (report *Report) AddFact(location string, fact Fact) {
	// Lean の判定結果は配列内の ID で元の診断位置に結び付ける。
	*fact.Position() = Origin{ID: len(report.Facts), Kind: fact.kind(), File: location}
	report.Facts = append(report.Facts, fact)
}
