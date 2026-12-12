package main

import "testing"

func TestStudioPlacement(t *testing.T) {
	bed := footprint{1.6, 2.1, "bed"}
	wall := footprint{0.72, 0.08, "wall"}
	cases := []struct {
		name string
		item footprint
		at   position
		fits bool
	}{
		{"touch boundary", bed, position{2.7, 0, 0}, true},
		{"rotated outside", bed, position{2.7, 0, 90}, false},
		{"over kitchen", bed, position{-2.1, 1, 0}, false},
		{"over bathroom", bed, position{-1.1, -1, 0}, false},
		{"right wall", wall, position{3.46, 1, 270}, true},
		{"front wall", wall, position{1, 2.46, 180}, true},
		{"entrance door", wall, position{-2.1, 2.46, 180}, false},
		{"freestanding print", wall, position{1, 0, 180}, false},
		{"wrong wall angle", wall, position{3.46, 1, 90}, false},
	}
	for _, test := range cases {
		if got := test.item.fits(test.at, nil); got != test.fits {
			t.Errorf("%s: fits = %v, want %v", test.name, got, test.fits)
		}
	}
}
