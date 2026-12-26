# 06b: Photo page controls

**What to build:** Visitors can find their way around without the controls competing with the Photo or its title. Design the full set together, then put Previous and Next into use.

**Spec:** Visitor requirements 3, 4, 7 and 9–12, [Photo page controls](../../spec.md#photo-page-controls), [Quality bars](../../spec.md#quality-bars)

**Blocked by:** 06

**Status:** ready-for-agent

- [ ] Compare at least two layouts on a computer and phone using the same bright and dark Photos. Try fine symbols with short labels, a translucent group of controls, or navigation beside the caption.
- [ ] Show Previous, Next, Still, Room view, Night index and Share together in each design. Include a long title and a phone turned sideways.
- [ ] Record the chosen layout and states in this ticket for 08–12. Show how Still stays visible, how controls recede during Sleep and return on waking, and how visitors leave Room view.
- [ ] Implement the shared controls with Previous and Next. Keep the other actions out of the live page until their tickets land.
- [ ] The Photo and title draw the eye first. Controls use only black, white and colors from the Photo's light.
- [ ] Hover, press, keyboard focus and an active choice are distinguishable. Each control has an accessible name and a visible focus ring.
- [ ] Touch targets are at least 44 pixels tall, clear of notches and the home bar, and never cover the title.
- [ ] Browser tests show that both buttons stay in place and respond during a melt. Keyboard navigation and swipes still work.
- [ ] **Owner:** approve the layout on a Vercel preview on a computer and a phone. The controls are easy to find and the Photo still draws the eye first.
