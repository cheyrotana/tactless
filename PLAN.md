# Plan

## Status

Version 1 works: the panel, the island, music and timer with desktop widgets, volume, keep awake, system and Mac mode. From version 2, Clean works too. The island can be hidden and dragged, and so can the widgets. Also done: Repos, Clipboard history and Modes. Next: Ports, on a laptop.

- `npm run dev` starts it, `npm run smoke` presses every control in the real app.
- `helper/Helper.cs` is the Windows helper (music, volume, full-screen apps, pinning widgets to the desktop). The compiler that comes with Windows builds it, so nothing extra is installed.
- Not tried yet: the installer (`npm run build:win`), a laptop, and more than one monitor.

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
- **Clean:** reuses Tidy's scanner (`src/main/engine/space.ts` and `caches.ts`). Tidy has no swiping, so the swipe screen is new. Files go to the Recycle Bin, and only when the bin button is pressed: a swipe just marks them. It looks in Downloads, Desktop, temp and known caches, because nothing else is ever offered, and a full scan of both drives took over a minute. The user's own folders are read only to find which copy to keep.
- **Ports:** shows device names, USB speed, monitor details, charging speed and battery health. Windows usually can't tell which side a port is on or the charger's full wattage, so the user places the ports once by plugging something into each.

- **Clipboard:** kept in memory only and gone when Tactless quits, because what people copy is often private. Copies that a password manager marks as secret are skipped.
- **Repos:** found by looking five folders deep on every fixed drive, at most once an hour. Only found repos can be opened.
- **Modes:** Everyday puts the volume back to what it was before the first mode. Changing the volume or keep awake by hand leaves the mode.
- **Shortcuts:** Ctrl+Alt+V searches the clipboard and pastes into the window that was in front. Ctrl+Alt+R searches repos.

## Mac mode

- First press of the red button: only the Tactless window turns into a Mac window.
- Second press: the whole screen gets a fake menu bar, notch, dock and wallpaper, drawn on top. Other apps keep their Windows look.
- The red dot or Esc brings everything back. It must also undo itself if the app closes or crashes.
- Windows system files are never changed. A pear is used instead of Apple's logo.

## Check early

- Trackpad pad: can the pointer be held still while a key is down? Test on a real laptop before building version 2. The main PC is a desktop with no touchpad or battery.
