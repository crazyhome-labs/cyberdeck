# Cyberdeck

[![HACS Custom](https://img.shields.io/badge/HACS-Custom-41BDF5)](https://hacs.xyz/)

**Neon HUD cards for Home Assistant** — a dark, glowing control-room look for your thermostats, covers and energy flows. Built for wall tablets: light, fast, and touch-friendly.

<a href="https://buymeacoffee.com/crazyhomelabs"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me a Coffee" height="50"></a>

![Cyberdeck in motion](docs/demo.gif)

## One-click dashboard

Add the **Cyberdeck Setup** card anywhere (card picker → *Cyberdeck Setup*) and press **Create my Cyberdeck dashboard**. A new dashboard called *Cyberdeck* appears in the sidebar, built from your own rooms and devices:

- one thermostat per climate entity (a virtual thermostat that drives a real unit replaces it),
- one covers card for shutters and blinds (split into cards of 20 in very large homes), another one for gates and garage doors,
- an energy card if a grid power sensor is found (solar and home power from the same meter when available).

Your existing dashboards are never modified. The Cyberdeck dashboard follows your home automatically: add a device and it shows up. Prefer YAML? Create an empty dashboard and set its raw configuration to:

```yaml
strategy:
  type: custom:cyberdeck
  exclude_entities:        # optional
    - climate.car
```

Want to customise it by hand? Use *Edit dashboard → Take control* to turn it into a normal dashboard.

Good to know: entities defined in YAML without a `unique_id` are not in Home Assistant's entity registry, so the generator does not see them. Add them by hand with the cards below.

## Free cards

| Card | What it shows |
|------|---------------|
| `custom:cyberdeck-thermostat` | Arc gauge, live state (HEATING / COOLING / preset), − / + target buttons, heat / cool / off buttons, one-tap boost |
| `custom:cyberdeck-covers` | One neon tube per cover with position, status and finger-sized ▲ ■ ▼, plus open-all / close-all |
| `custom:cyberdeck-energy` | Solar / grid / home flows (import or export, clearly labelled) with self-sufficiency |
| `custom:cyberdeck-setup` | One button that creates the Cyberdeck dashboard |

All three have a visual editor and speak English and French.

## Install

**HACS** → ⋮ → *Custom repositories* → add `https://github.com/crazyhome-labs/cyberdeck` (type *Dashboard*) → install **Cyberdeck** → reload the browser.

Manual: copy `cyberdeck.js` from the latest release to `/config/www/cyberdeck/` and add the resource `/local/cyberdeck/cyberdeck.js` (JavaScript module).

Requires Home Assistant 2026.10 or newer.

## Examples

```yaml
type: custom:cyberdeck-thermostat
entity: climate.living_room
temperature_sensor: sensor.living_room_temperature   # optional, more accurate than the unit's own
boost_return_preset: comfort                          # preset used when you tap boost again
```

```yaml
type: custom:cyberdeck-covers
title: Covers
confirm_close_all: true
entities:
  - cover.kitchen
  - entity: cover.office
    name: Office
```

Tap a tube to toggle, long-press it for details.

```yaml
type: custom:cyberdeck-energy
solar_power: sensor.solar_power
grid_power: sensor.grid_power        # import positive, export negative
home_power: sensor.home_power        # optional, computed if missing
grid_export_negative: true           # set false if your meter reports export as positive
animate: true                        # moving dots, faster when power is higher (set false to freeze)
```

## Performance

Each card redraws only when one of its own entities changes and uses plain SVG. Motion is GPU-friendly (opacity, transforms, dash offsets) and turns off by itself when your device asks for reduced motion.

## Cyberdeck Pro (coming soon)

House façade with live windows, robot and camera rooms, whole-house climate, battery / EV / tariff in the energy card, extra themes and a one-click dashboard generator.

## Support

If Cyberdeck makes your wall tablet look great, you can support the work ☕

<a href="https://buymeacoffee.com/crazyhomelabs"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me a Coffee" height="50"></a>

MIT © crazyhome-labs
