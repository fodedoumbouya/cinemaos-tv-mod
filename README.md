# cinemaos-tv-mod

TizenBrew module for cinemaos.live on Samsung Tizen TVs.

- **Remote navigation:** arrows move a red focus ring, OK clicks, Return goes back.
- **Ad blocker:** runs before the page loads; drops ad scripts, iframes and
  requests, blocks pop-ups / pop-unders, hides ad boxes.
- **Faster:** removes backdrop blur (slow on TV GPUs), checks only items near
  the screen, no animated scrolling.

## Install

In TizenBrew: **Add module** → `gh/fodedoumbouya/cinemaos-tv-mod` → open **CinemaOS**.

## Remote keys

| Key | Action |
|---|---|
| Arrows | Move the focus ring |
| OK | Click / play-pause in the player |
| Left / Right (full-screen video) | Seek -10 s / +10 s |
| Return | Close / go back; press twice on home to exit |
| Play, Pause, FF, RW | Control the video |
| Red | Remove the overlay in the middle of the screen |
| Green | Turn the ad blocker off / on (reloads the page) |
| Yellow | Show what is on screen (for fixing ad rules) |

## Updates

The script updates itself: on each start it checks GitHub, saves a newer
version on the TV and reloads the page (never while a video plays).
Release a new version with `scripts/release.sh <version> "<message>"`.
