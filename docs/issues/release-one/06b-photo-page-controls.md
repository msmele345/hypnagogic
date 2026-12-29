# 06b: Photo page controls

**What to build:** Visitors can find their way around without the controls competing with the Photo or its title. Design the full set together, then put Previous and Next into use.

**Spec:** Visitor requirements 3, 4, 7 and 9–12, [Photo page controls](../../spec.md#photo-page-controls), [Quality bars](../../spec.md#quality-bars)

**Blocked by:** 06

**Status:** ready-for-agent

- [x] Compare at least two layouts on a computer and phone using the same bright and dark Photos. Try fine symbols with short labels, a translucent group of controls, or navigation beside the caption.
- [x] Show Previous, Next, Still, Room view, Night index and Share together in each design. Include a long title and a phone turned sideways.
- [x] Record the chosen layout and states in this ticket for 08–12. Show how Still stays visible, how controls recede during Sleep and return on waking, and how visitors leave Room view.
- [x] Implement the shared controls with Previous and Next. Keep the other actions out of the live page until their tickets land.
- [x] The Photo and title draw the eye first. Controls use only black, white and colors from the Photo's light.
- [x] Hover, press, keyboard focus and an active choice are distinguishable. Each control has an accessible name and a visible focus ring.
- [x] Touch targets are at least 44 pixels tall, clear of notches and the home bar, and never cover the title.
- [x] Browser tests show that both buttons stay in place and respond during a melt. Keyboard navigation and swipes still work.
- [ ] **Owner:** approve the layout on a Vercel preview on a computer and a phone. The controls are easy to find and the Photo still draws the eye first.

## Layout for 08–12

Choose **A, one strip**. Both studies used the bright Meduza Photo (`meduza-2024-12-29`) and the dark Widespread Panic Photo (`widespread-panic-2019-08-02`) in Chromium at 1280 × 800, 390 × 844 and 667 × 375. The long title wraps beside the Photo on the sideways phone.

| Study | Order from left to right | What stood out |
| --- | --- | --- |
| A | **Previous · Next** / Still · Room view / Night index · Share | A single translucent black strip keeps the arrows together. The fine white edge locates the group even where Widespread Panic fades to black. |
| B | **Previous** … Still · Room view · Night index · Share … **Next** | The arrows sit under opposite thumbs on a phone. On a computer, reversing direction means crossing the screen. The separate buttons draw more attention over Meduza's red light. |

Center the strip below the caption, above the home bar. Keep it outside the melt. Let a long caption scroll in its own space. In 06b, the two equal buttons keep their words and arrows at every width. Add the other actions only as their tickets land.

With all six actions, separate the three pairs with fine rules. Use 15 px Familjen Grotesk, white line symbols and 46 px tall targets. When space runs short, use arrows, a four-square symbol for Night index and an upward arrow leaving a box for Share. Keep Still and Room view labeled under their symbols, with room for “Room view” on one line. Keep the full accessible names and the same order for Tab.

| State | Appearance and behavior |
| --- | --- |
| Hover, press, focus | Hover adds a faint white fill. Press turns the button white with black type. Keyboard focus adds a white ring backed by black, visible even while pressing. |
| 08 · Still | Keep Still in both views. Replace the pause bars with a check and underline Still while on. Set `aria-pressed`. Keep the mark after focus or the Photo changes. |
| 09 · Sleep and wake | Fade the other symbols and words to a quarter opacity as the title melts. Keep Still and the Room view exit at full strength. The first input only wakes the page, except a press from assistive technology, which also works. Restore all controls in place within 0.5 seconds. Keyboard focus, an open Night index, a hidden tab and Still prevent Sleep. |
| 10 · Room view | Keep the strip in the same place. Replace the outward corners with inward corners and “Exit” (accessible name “Exit Room view”). That button, F or Escape returns to the same Photo and restores focus. |
| 11 · Night index | Use a link. Carry the type, spacing and two-tone focus ring through to the Night index. |
| 12 · Share | Use the device share menu when available. After a successful copy, show “Link copied” above the strip and announce it without moving focus or resizing the strip. |

## Verification

Playwright checks both buttons at their original coordinates during a melt in each direction, plus arrow keys, Space, swipes and focus after Retry. Phone checks include a simulated 34 px home bar in portrait and a 44 px side inset with a 21 px bottom inset in landscape. The six-action studies and state comparisons are design work. Only Previous and Next are live. The owner's device review remains open.
