package model

import "github.com/StarAurryon/lpedit-lib/model/pod"

type Preset struct {
	Id        int                `json:"id"`
	IdStr     string             `json:"idStr"`
	DTs       [2]DT              `json:"dts"`
	Items     [12]PedalBoardItem `json:"items"`
	Name      string             `json:"name"`
	Parameter []Parameter        `json:"parameters"`
	SetId     int                `json:"setId"`
}

func (Preset) WailsTsType() Preset { return Preset{} }

func ToPresets(src *pod.Set) (ret [pod.PresetPerSet]Preset) {
	for i := range ret {
		preset := src.GetPreset(uint8(i))
		if preset == nil {
			continue
		}
		ret[i] = ToPreset(preset)
	}
	return ret
}

func ToPreset(src *pod.Preset) Preset {
	// Slots 0-3 are the Amp/Cab pairs (Amp A, Cab A, Amp B, Cab B);
	// slots 4-11 are the FX pedal positions. Populate each slot so the
	// frontend can render the full signal chain.
	var items [12]PedalBoardItem
	for id := uint32(0); id < 12; id++ {
		item := src.GetItem(id)
		if item == nil {
			continue
		}
		items[id] = ToPedalBoardItem(item)
	}

	return Preset{
		Id:        int(src.GetID()),
		IdStr:     src.GetID2(),
		DTs:       [2]DT{ToDT(src.GetDT(0)), ToDT(src.GetDT(1))},
		Items:     items,
		Name:      src.GetName(),
		Parameter: ToParameters(src.GetParams()),
		SetId:     int(src.GetSet().GetID()),
	}
}
