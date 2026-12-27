# Plan

## Status

Design only. The next step is version 1.

## Versions

1. **The look:** app window with the panel, the island, music with its desktop widget, timer, Mac mode
2. **The signature:** Ports and Clean screens, modes, other desktop widgets, trackpad control pad
3. **Daily tools:** repo launcher, clipboard history, workspaces
4. **Extras:** theft alarm, knock commands, auto dark mode, Wi-Fi walk

## Decisions

- **Stack:** Electron, React, TypeScript and Tailwind, the same as Tidy (`D:\Projects\mega-slop-project`), so its components can be reused. A small Windows helper covers what Electron can't do, such as music controls and the trackpad.
- **Hidden tools:** a tool the PC can't use is not shown.
- **Island:** a pill at the top of the screen, above other windows. Small when quiet, bigger when something happens.
- **Widgets:** any block can also sit on the desktop.
- **Clean:** reuses Tidy's scanner (`src/main/engine/space.ts` and `caches.ts`). Tidy has no swiping, so the swipe screen is new. Files go to the Recycle Bin.
- **Ports:** shows device names, USB speed, monitor details, charging speed and battery health. Windows usually can't tell which side a port is on or the charger's full wattage, so the user places the ports once by plugging something into each.

## Mac mode

- First press of the red button: only the Tactless window turns into a Mac window.
- Second press: the whole screen gets a fake menu bar, notch, dock and wallpaper, drawn on top. Other apps keep their Windows look.
- The red dot or Esc brings everything back. It must also undo itself if the app closes or crashes.
- Windows system files are never changed. A pear is used instead of Apple's logo.

## Check early

- Trackpad pad: can the pointer be held still while a key is down? Test on a real laptop before building version 2. The main PC is a desktop with no touchpad or battery.
