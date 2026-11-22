---
paths:
  - "**/*.test.ts"
---

# Tests
Tests are the owner's safety net: they review the code lightly and trust a green run.

- **Never touch the network.** Provider code is tested against recorded responses in
  `tests/fixtures/<provider>/`; a test that needs live data is a fixture you record once.
- **Every data transform has a test** (normalize, team identity, trends, importance, TV
  resolution, highlight matching), run against fixture JSON, not hand-built objects alone.
- **A fixture is a real response, trimmed**: keep the fields the code reads, drop the rest,
  never edit values to make a test pass.
- **Fix the clock**: pass "now" in as an argument (or `vi.setSystemTime`); never depend on
  today's date. Assert displayed times in `Atlantic/Madeira`, on both sides of a DST change.
- **Derive counts** from the fixture (`rows.length`); don't hard-code them.
- **A threshold or weight from config is read, not restated**: build the edge case from
  the config value so a retune doesn't break the test.
- Read `Test Files`, not just `Tests`: a file that fails to compile isn't counted.
