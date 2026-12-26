# 08b: Bring Liquid light to life

**What to build:** The light around a Photo feels like it comes from the stage. A bright beam draws a current of color across the page. In the shadows the light barely stirs. That movement carries through as one Photo melts into the next.

**Spec:** Visitor requirements 1–4, 6 and 12, [Quality bars](../../spec.md#quality-bars), [Testing](../../spec.md#testing), [ADR 0001](../../adr/0001-one-hand-written-light-stage.md)

**Blocked by:** 06, 07, 08

**Status:** ready-for-agent

- [ ] Check that the real `LightStage` draws in a browser before judging the look.
- [ ] Currents of color appear to flow from the brightest parts of the Photo. Dark areas stay quieter.
- [ ] With no input, the light continues to move gently. Its direction, speed and scale vary across the page.
- [ ] A pointer or finger stirs the light locally. After it stops, the disturbance travels a little farther and settles back into the surrounding flow.
- [ ] The light blends through a melt without a visible restart, sudden color change or gap, even when Next interrupts a melt.
- [ ] The Photo stays sharp, complete and dominant between melts. Both Grey photos get the same movement from Borrowed light without tinting the Photo.
- [ ] Still stops motion immediately, including during a melt. Changing Photos in Still is immediate. The motionless wash still works without WebGL2.
- [ ] Repeat the browser checks for contrast, brightness changes and flashes from 03, including a change of Photo. Drawing still stops in a hidden tab.
- [ ] Record frame rates before and after on the same device with the same browser, viewport, Photos and gestures. Include the setup and results in the pull request.
- [ ] Include short before-and-after recordings in the pull request showing the light moving on its own, a gesture and a melt. Use the same sequence in both recordings.
- [ ] **Owner:** compare both versions on a computer and a phone using Vercel previews and the Photos below. The light feels connected to each stage and the Photo is still the first thing you notice.

## Photos to compare

| Photo | What to look for |
| --- | --- |
| Meduza (`meduza-2024-12-29`) | White beams stand out against intense red haze without washing out the crowd. |
| Chris Stussy (`chris-stussy-2024-10-25`) | Red lasers and teal lamps give rise to distinct currents. |
| Phish at Sphere (`phish-2024-04-21`) | A broad wash of color moves gently beyond the screen in the Photo. |
| Widespread Panic (`widespread-panic-2019-08-02`) | The lamps carry light into the dark without brightening the whole page. |
| ARC (`arc-music-festival-2024-09-01`) | Borrowed light moves around the Grey photo while the Photo keeps its own colors. |
| Phish at Sphere (`phish-2024-04-21-3`) | Borrowed light fills the space beside a portrait Photo on a wide display. |
