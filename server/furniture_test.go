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

func TestStudioSurfaces(t *testing.T) {
	fridge := position{-3.2, 0, 0}
	counter := position{-3.15, 1.2, 90}
	hob := position{-3.15, 1.82, 180}
	for _, item := range []footprint{{.32, .24, "shelf"}, {.35, .35, "lamp"}, {.45, .45, "plant"}} {
		for _, at := range []position{fridge, counter, hob} {
			if !item.fits(at, nil) || item.fits(at, []occupiedSpot{{item.bounds(at), item.slot}}) {
				t.Errorf("%s must fit only on an empty surface at %v", item.slot, at)
			}
		}
		if item.fits(position{-3.15, .62, 0}, nil) || item.fits(position{-2.9, 1.8, 0}, nil) {
			t.Errorf("%s accepted over sink or edge", item.slot)
		}
	}
	if (footprint{.5, .5, "chair"}).fits(fridge, nil) {
		t.Error("a chair cannot be placed on the fridge")
	}
	cabinet := occupiedSpot{rectangle{-.6, .6, -.21, .21}, "cabinet"}
	if !(footprint{.35, .35, "lamp"}).fits(position{}, []occupiedSpot{cabinet}) ||
		(footprint{.45, .45, "plant"}).fits(position{}, []occupiedSpot{cabinet}) {
		t.Error("cabinet must support the full footprint")
	}
}
