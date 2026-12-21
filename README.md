# Counter Forge

[Open the workshop](https://mauriciabad.github.io/counter-forge/)

Build a set of magnetic tabletop counters and a matching two-sided case. All geometry and files are generated in your browser. Download individual plates as 3MF, binary STL or OBJ. The ZIP contains all plates in the chosen format and a JSON settings file. Import the JSON in Workshop settings to edit a design later.

## First print

Choose Test pair. Use 0.20 mm layers and a 0.4 mm nozzle. The 4.2 mm counter has a 3.4 mm body and 0.8 mm details. Each counter takes four axial Ø4 × 2 mm discs by default. Insert at the pause after layer 14, before the first roof at layer 15. Creality Hi 0.4 mm 3MF projects include a pause marker. Always verify in Preview and add it manually if missing. The black seal is three layers thick. White details begin at layer 18. Keep the two leading poles alike and reverse both at the trailing edge. Repeat for every piece. Magnets pose a serious ingestion hazard. Keep away from children and pets.

Watchwyrm is the default open tray. The two horned heads, cheek scales and dorsal crest print as part of the tray in a single color. Leave the heads flat on the bed. Check the short bridges under the neck joints in your slicer. At four columns and six counters high it measures about 194 × 44 × 46 mm. Reduce columns if necessary. Transport counters separately. Choose Table tray for the original open model, or use one of the covered designs. Older settings retain their original case.

Choose an open tray, a lift-off lid without slots, or a lid with printed friction keys. Choose Front pair (default), Rear pair, All four or any individual base holes. Each pattern repeats for every stack and rotates with the counters in the opposite row. For the standard polarity, the front magnets nearest the divider are north up and the rear magnets nearest the open edges are south up. Use Inspect base to check before printing. All models have two rows with one to seven stacks each. Each enabled divider level uses two south-up discs per stack. Level 1 is the lowest counter. New sets use the base and wall level 4. For stacks six counters high at 0.20 mm, the default case pauses before layers 15 and 95. Select Clear for no wall pockets. Check each pause in Preview. Tapered keys print flat and rely on friction alone. They can loosen and slide out. Check the fit and adjust key width in Advanced geometry. The pocket wall defaults to 0.45 mm. Inspect a sliced test pair for continuous walls. Try 0.60 mm if thin walls are not reliable. Use one wall setting for all counters and matching trays. Both center pairs lie on the normals through the shared sloped edges. With a 4.20 mm diameter pocket and a 0.45 mm wall, each magnet center is 2.55 mm in from the edge. Nested centers are 5.10 mm apart. A centered 4 mm disc leaves 1.10 mm to its neighbor.

The case is a prototype. Test retention before carrying. Printer choices set rectangular bed and slicing hints. Inspect your actual machine profile and filament assignment in the slicer.

## Development

Use Node 22.12 or later. Run `npm ci`, `npm run dev`, `npm test` and `npm run build`. GitHub Pages serves the committed docs directory. The generated JSON meshes are checked in. To rebuild with Python 3.12 install the dependencies in tools/requirements.txt, then run `python tools/models.py` and `python tools/glyphs.py`. Run `python tools/dragon.py` separately to regenerate the Watchwyrm head. The glyph script builds glyph meshes from Atkinson Hyperlegible Bold.

## Rights

Original code and designs are dedicated under [CC0 1.0 Universal](LICENSE). Fonts and third-party packages retain their licenses in [NOTICE](public/NOTICE.txt). No third-party STL files, game art, card scans or publisher logos are included. Independent fan project, unaffiliated with Wizards of the Coast.
