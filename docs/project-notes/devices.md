# Devices and screen sizes

Laptop first. The game must also play well on a Fire tablet in the Silk browser, and it is played in an iPhone browser held upright.

## Phones
- The narrow layout is the "Narrow screens" section at the end of `src/index.css` (up to 640 px and up to 480 px wide). There the speaker button has its own place in the layout. It must never sit on top of the game. In Volcano run it is placed above the stones.
- `npm test` cannot catch overlaps, because its test browser has no layout. Measure the element boxes in a real browser at phone sizes, in all six games.

## Known gaps
- Phones 320 px wide, and phones held sideways in Egg hatch, Letter train, Dino Battle and Ninja Bip, need scrolling to reach the answers.
- The owner finds the mini games squashed on a phone. Measured at 390x664 (main `c61b399`): Letter train's stop dots are 8x22, Egg hatch's progress eggs 20x38, Volcano run's stones 46-55x93 with Bip's tail cut off, and Fossil dig's wall is cut off on the right.
- Checked only in headless Chromium. Not tried in Safari on a real iPhone, or on a real Fire tablet.
