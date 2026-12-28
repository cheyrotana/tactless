# Tactless

Read `PLAN.md` first. The design to follow is Midnight in `mockups/12-blocks.html`: a dark side panel at the right edge of the screen.

## Design rules

- The app is one side panel of blocks. Press a block to turn it on, or its arrow to open its real control: a record player, a dial, a gauge. No settings lists.
- The panel is never white.
- No gimmicks: a tool has to be useful on an ordinary day.
- Most tools can also be put on the island (`ON_ISLAND` in `src/shared/types.ts`).
- Colour means on. A tool that is off goes dark.
- Animations show the real state: the record spins only while music plays.
- Think like Tidy: huge titles, solid blocks, chunky pictures, a small bounce. Don't copy Tidy's folder theme or its green and yellow.
- Buttons are icon only, with a tooltip. Keep text to a title and the data.
- Respect reduced motion, and make every control work with the keyboard.

## Code rules

- No code comments unless removing one would let someone break something.
