import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  isValidMainImageIndex,
  parsePropertySearch,
  propertySort,
} from '../src/validation/property.js';

test('builds safe active-property filters with search, location, and pagination', () => {
  const parsed = parsePropertySearch({
    q: 'Villa.*',
    location: 'Ahmedabad',
    listingType: 'Rent',
    minPrice: '10000',
    maxPrice: '50000',
    amenities: 'parking,lift,parking',
    page: '2',
    limit: '10',
  });

  assert.equal(parsed.success, true);
  if (!parsed.success) return;
  assert.equal(parsed.filter.status, 'active');
  assert.equal(parsed.filter.isDeleted, false);
  assert.equal(parsed.filter.listingType, 'Rent');
  assert.deepEqual(parsed.filter.price, { $gte: 10000, $lte: 50000 });
  assert.deepEqual(parsed.filter.amenities, { $all: ['parking', 'lift'] });
  assert.equal(parsed.filter.$and?.length, 2);
  const titleFilter = parsed.filter.$and?.[0].$or?.[0].title;
  assert.ok(titleFilter instanceof RegExp);
  assert.equal(titleFilter.source, 'Villa\\.\\*');
  assert.equal(parsed.input.page, 2);
  assert.equal(parsed.input.limit, 10);
});

test('rejects reversed price and area ranges without querying the database', () => {
  const price = parsePropertySearch({ minPrice: '500', maxPrice: '100' });
  const area = parsePropertySearch({ minArea: '2000', maxArea: '1000' });

  assert.equal(price.success, false);
  assert.equal(area.success, false);
});

test('rejects unsupported filters and pagination beyond the bounded maximum', () => {
  assert.equal(parsePropertySearch({ listingType: 'Lease' }).success, false);
  assert.equal(parsePropertySearch({ limit: '51' }).success, false);
  assert.equal(parsePropertySearch({ sort: 'random' }).success, false);
});

test('returns the requested stable sort order', () => {
  assert.deepEqual(propertySort('latest'), { createdAt: -1 });
  assert.deepEqual(propertySort('oldest'), { createdAt: 1 });
  assert.deepEqual(propertySort('price_asc'), { price: 1, createdAt: -1 });
  assert.deepEqual(propertySort('price_desc'), { price: -1, createdAt: -1 });
});

test('validates the main image index against an existing or updated gallery', () => {
  assert.equal(isValidMainImageIndex([], 0), true);
  assert.equal(isValidMainImageIndex([], 1), false);
  assert.equal(isValidMainImageIndex(['front.jpg'], -1), false);
  assert.equal(isValidMainImageIndex(['front.jpg', 'living.jpg'], 1), true);
  assert.equal(isValidMainImageIndex(['front.jpg', 'living.jpg'], 2), false);
});
