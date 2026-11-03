package model

import "github.com/StarAurryon/lpedit-lib/model/pod"

// PedalBoardItem is a single slot in a preset's board: an Amp, a Cab, or a
// Pedal (FX) block. Kind discriminates the concrete type, the rest is the
// data the UI needs to render the chain and edit parameters.
type PedalBoardItem struct {
	Id     uint32      `json:"id"`
	Name   string      `json:"name"`
	Type   uint32      `json:"type"`
	Active bool        `json:"active"`
	Pos    uint16      `json:"pos"`
	PosType uint8      `json:"posType"`
	Kind   string      `json:"kind"` // "amp" | "cab" | "pedal" | "none"
	Params []Parameter `json:"params"`
}

func (PedalBoardItem) WailsTsType() PedalBoardItem { return PedalBoardItem{} }

// itemKind maps a PedalBoardItem to a stable kind string used by the UI.
func itemKind(it pod.PedalBoardItem) string {
	switch it.(type) {
	case *pod.Amp:
		return "amp"
	case *pod.Cab:
		return "cab"
	case *pod.Pedal:
		return "pedal"
	default:
		return "none"
	}
}

func ToPedalBoardItem(src pod.PedalBoardItem) PedalBoardItem {
	pos, posType := src.GetPos()
	return PedalBoardItem{
		Id:      src.GetID(),
		Name:    src.GetName(),
		Type:    src.GetType(),
		Active:  src.GetActive(),
		Pos:     pos,
		PosType: posType,
		Kind:    itemKind(src),
		Params:  ToParameters(src.GetParams()),
	}
}

func ToPedalBoardItems(src []pod.PedalBoardItem) []PedalBoardItem {
	ret := make([]PedalBoardItem, len(src))
	for i := range ret {
		if src[i] != nil {
			ret[i] = ToPedalBoardItem(src[i])
		}
	}
	return ret
}