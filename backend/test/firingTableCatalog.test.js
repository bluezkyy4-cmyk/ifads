const test = require('node:test');
const assert = require('node:assert/strict');
const { buildFiringTableRangeMeta } = require('../src/services/firingTableCatalog');

test('firing-table catalog range metadata covers low and high curves', () => {
  assert.deepEqual(buildFiringTableRangeMeta([
    { range: 151, curve: 0 },
    { range: 995, curve: 0 },
    { range: 802, curve: 1 },
    { range: 1604, curve: 1 },
  ]), {
    minRange: 151,
    maxRange: 1604,
    rangeLabel: '150 - 1600',
    rangeByCurve: {
      low: { minRange: 151, maxRange: 995, display: '150 - 1000' },
      high: { minRange: 802, maxRange: 1604, display: '800 - 1600' },
    },
  });
});

