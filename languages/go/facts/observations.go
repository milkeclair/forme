package facts

type Results struct {
	Origin
	Count         int  `json:"count"`
	TrailingError bool `json:"trailingError"`
}

func (Results) kind() string { return "result" }

type Depth struct {
	Origin
	Parents int `json:"parents"`
}

func (Depth) kind() string { return "depth" }

type Alias struct {
	Origin
	Exposed bool `json:"exposed"`
	Simple  bool `json:"simple"`
	Generic bool `json:"generic"`
}

func (Alias) kind() string { return "alias" }

type Conversion struct {
	Origin
	Properties int  `json:"properties"`
	Exposed    bool `json:"exposed"`
	Identical  bool `json:"identical"`
}

func (Conversion) kind() string { return "matching" }

type Deprecation struct {
	Origin
	Name string `json:"name"`
}

func (Deprecation) kind() string { return "deprecation" }

type Suppression struct{ Origin }

func (Suppression) kind() string { return "suppression" }

type Flag struct {
	Origin
	Name string `json:"name"`
}

func (Flag) kind() string { return "flag" }

type InlineFields struct {
	Origin
	Count int `json:"count"`
}

func (InlineFields) kind() string { return "inlineFields" }

type Neighbors struct {
	Origin
	Line   int    `json:"line"`
	Before string `json:"before"`
	After  string `json:"after"`
}

func (Neighbors) kind() string { return "neighbors" }
