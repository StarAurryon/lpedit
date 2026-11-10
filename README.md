# LPEdit

LPEdit is a reimplementation of Line6 HD Edit made through usb protocol reverse engineering.

## Supported features (legacy version)

- Reading the preset info when a preset stomp switch is activated on the POD:
  - Pedals parameters value;
  - Pedal Board Items position.
- Reading/Writing FX pedal type;
- Reading/Writing FX pedal parameters;
- Reading tempo info when pressing the TAP switch.

## Editor UI (2026 redesign)

The editor layout follows TonePush's (MIT): a signal-chain board with jacks
(IN with the preset's input sources, OUT L/R), the eight FX slots in device
order, the two parallel amp paths (Amp A/Cab A over Amp B/Cab B) joined by a
mixer, and a block pane below the selected tile. It also adds unsaved-change
tracking with Save/Re-read (Ctrl+S), preset renaming, and master controls
(preset name, input sources, guitar In-Z, tempo).

The mixer block in the chain opens a mixer pane: Main Mix (path A/B level in
dB and pan, live via the pedal's setup command) and Utilities (trails).
L6 Link assignments and the Tempo Sync utility are not implemented yet —
their preset-setting ids are still unknown.

## Features in the TODO LIST

- Implementing the Amp UI
- Implementing position change for the elements
- Implementing setup functions (midi, tempo, etc.)
- Implementing more query messages for the POD.

## Supported hardware

- POD HD 500X
- POD HD Pro / Pro X

## Hardware that we want to support

- POD HD 500
- POD HD 400
- POD HD 300

## Manual building

Requirements :

- NodeJS v18 minimum
- Golang 1.22
- Wails `go install github.com/wailsapp/wails/v2/cmd/wails@latest`

Running in dev mode `wails dev`

Building the binary `wails build`

## Known bugs

- The software may crash when starting to listen to the POD events;
- The software may crash when stopping a POD and restarting it;

## Screenshots (legacy version)

![Alt text](/screenshots/Preset.png?raw=true "Preset management")
