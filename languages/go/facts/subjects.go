package facts

type File struct {
	Origin
	Lines int `json:"lines"`
}

func (File) kind() string { return "file" }

type Identifier struct {
	Origin
	Name   string `json:"name"`
	Single bool   `json:"single"`
}

func (Identifier) kind() string { return "identifier" }

type Function struct {
	Origin
	HasFixedParameters bool   `json:"hasFixedParameters"`
	Key                string `json:"key"`
	Parameters         int    `json:"parameters"`
	Statements         int    `json:"statements"`
	Signature          string `json:"signature"`
	Wrapper            bool   `json:"wrapper"`
}

func (Function) kind() string { return "function" }

type Call struct {
	Origin
	Arguments int  `json:"arguments"`
	Boolean   bool `json:"boolean"`
}

func (Call) kind() string { return "call" }

type Shape struct {
	Origin
	Role       string `json:"role"`
	Properties int    `json:"properties"`
	Unused     int    `json:"unused"`
}

func (Shape) kind() string { return "shape" }

type Forward struct {
	Origin
	Source     string `json:"source"`
	Target     string `json:"target"`
	Properties int    `json:"properties"`
}

func (Forward) kind() string { return "forward" }

type Visibility struct {
	Entry    bool `json:"entry"`
	Declared bool `json:"declared"`
}

type Import struct {
	Origin
	Source     string     `json:"source"`
	Target     string     `json:"target"`
	Groups     []string   `json:"groups"`
	Visibility Visibility `json:"visibility"`
	Test       bool       `json:"test"`
	TypeOnly   bool       `json:"typeOnly"`
}

func (Import) kind() string { return "import" }

type Spacing struct {
	Origin
	Adjacent     bool `json:"adjacent"`
	Insert       int  `json:"insert"`
	Declarations int  `json:"declarations"`
}

func (Spacing) kind() string { return "spacing" }

type Helper struct {
	Origin
	Statements int `json:"statements"`
	Consumers  int `json:"consumers"`
	Lines      int `json:"lines"`
	Merged     int `json:"merged"`
}

func (Helper) kind() string { return "helper" }
