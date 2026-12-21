# Counter Studio

[Open the workshop](https://mauriciabad.github.io/counter-studio/)

Build a set of magnetic tabletop counters and a matching two-sided case. All geometry and files are generated in your browser. Download individual plates as 3MF, binary STL or OBJ. The ZIP contains all plates in the chosen format and a JSON settings file. Import the JSON in Workshop settings to edit a design later.

## First print

Choose Test pair. Use 0.20 mm layers and a 0.4 mm nozzle. The 4.2 mm counter has a 3.4 mm body and 0.8 mm details. Insert four axial 3 × 2 mm magnets from the underside after printing. Four small printed caps per piece are included. Dry fit before permanently bonding the discs and caps. Keep the two leading poles alike and reverse both at the trailing edge. Repeat for every piece. Magnets pose a serious ingestion hazard. Keep away from children and pets.

The case has two rows with one to seven stacks each. Its tapered keys print flat. Check the fit and adjust key width in Advanced geometry. The case is a prototype. Test retention before carrying. Printer choices set rectangular bed and slicing hints. Inspect your actual machine profile and filament assignment in the slicer.

## Development

Use Node 22.12 or later. Run `npm ci`, `npm run dev`, `npm test` and `npm run build`. GitHub Pages serves the committed docs directory. The generated JSON meshes are checked in. To rebuild with Python 3.12 install the dependencies in tools/requirements.txt, then run `python tools/models.py` and `python tools/glyphs.py`. The latter builds glyph meshes from Atkinson Hyperlegible Bold.

## Rights

Original code and designs are dedicated under [CC0 1.0 Universal](LICENSE). Fonts and third-party packages retain their licenses in [NOTICE](public/NOTICE.txt). No third-party STL files, game art, card scans or publisher logos are included. Independent fan project, unaffiliated with Wizards of the Coast.
