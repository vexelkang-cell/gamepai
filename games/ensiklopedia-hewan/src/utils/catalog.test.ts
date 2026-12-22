import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildWikiCandidates,
  dedupeSpecies,
  filterSpecies,
  formatCommonNameTitle,
  formatConservationStatus,
  formatCountId,
  formatGroupLabel,
  formatHabitatLabel,
  inferHabitatsFromName,
  normalizeText,
  resolveTrilingualNames,
  sanitizeImageUrl,
} from './catalog';
import type { SpeciesRecord } from '../types/species';

const SAMPLE: SpeciesRecord[] = [
  {
    id: 'inat-41967',
    nameId: 'Harimau',
    nameIdVerified: true,
    nameLatin: 'Panthera tigris',
    nameEn: 'Tiger',
    group: 'mamalia',
    habitats: ['darat', 'hutan'],
    imageUrl: 'https://inaturalist-open-data.s3.amazonaws.com/photos/13207883/medium.jpg',
  },
  {
    id: 'inat-39449',
    nameId: 'Komodo',
    nameIdVerified: true,
    nameLatin: 'Varanus komodoensis',
    nameEn: 'Komodo Dragon',
    group: 'reptil',
    habitats: ['darat'],
    imageUrl: 'https://inaturalist-open-data.s3.amazonaws.com/photos/1/medium.jpg',
  },
  {
    id: 'inat-41644',
    nameId: 'Beruang Kutub',
    nameIdVerified: true,
    nameLatin: 'Ursus maritimus',
    nameEn: 'Polar Bear',
    group: 'mamalia',
    habitats: ['kutub', 'laut'],
    imageUrl: 'https://inaturalist-open-data.s3.amazonaws.com/photos/2/medium.jpg',
  },
  {
    id: 'inat-49315',
    nameId: 'Gurita Biasa',
    nameIdVerified: true,
    nameLatin: 'Octopus vulgaris',
    nameEn: 'Common Octopus',
    group: 'moluska',
    habitats: ['laut'],
    imageUrl: 'https://inaturalist-open-data.s3.amazonaws.com/photos/3/medium.jpg',
  },
];

test('formatCountId formats Indonesian dot-separated integers cleanly', () => {
  assert.equal(formatCountId(0), '0');
  assert.equal(formatCountId(576), '576');
  assert.equal(formatCountId(6880), '6.880');
  assert.equal(formatCountId(778194), '778.194');
  assert.equal(formatCountId(-12), '0');
});

test('normalizeText strips diacritics and lowercases', () => {
  assert.equal(normalizeText('Adélie Penguin'), 'adelie penguin');
  assert.equal(normalizeText('  Panthera TIGRIS  '), 'panthera tigris');
});

test('sanitizeImageUrl upgrades http to https and rejects unsafe schemes', () => {
  assert.equal(sanitizeImageUrl('http://example.org/a.jpg'), 'https://example.org/a.jpg');
  assert.equal(sanitizeImageUrl('https://example.org/a.jpg'), 'https://example.org/a.jpg');
  assert.equal(sanitizeImageUrl('javascript:alert(1)'), '');
  assert.equal(sanitizeImageUrl(''), '');
});

test('filterSpecies searches Indonesian, Latin, and English names accurately', () => {
  assert.deepEqual(filterSpecies(SAMPLE, 'Harimau', 'semua').map((s) => s.nameLatin), ['Panthera tigris']);
  assert.deepEqual(filterSpecies(SAMPLE, 'varanus komodo', 'semua').map((s) => s.nameId), ['Komodo']);
  assert.deepEqual(filterSpecies(SAMPLE, 'Common Octopus', 'semua').map((s) => s.nameLatin), ['Octopus vulgaris']);
  assert.deepEqual(filterSpecies(SAMPLE, 'Beruang', 'mamalia').map((s) => s.nameId), ['Beruang Kutub']);
  assert.deepEqual(filterSpecies(SAMPLE, 'Beruang', 'reptil'), []);
});

test('filterSpecies filters by both taxonomy and habitat groups', () => {
  assert.equal(filterSpecies(SAMPLE, '', 'mamalia').length, 2);
  assert.equal(filterSpecies(SAMPLE, '', 'moluska').length, 1);
  assert.deepEqual(filterSpecies(SAMPLE, '', 'laut').map((s) => s.nameLatin), ['Ursus maritimus', 'Octopus vulgaris']);
  assert.deepEqual(filterSpecies(SAMPLE, '', 'kutub').map((s) => s.nameLatin), ['Ursus maritimus']);
});

test('dedupeSpecies prefers verified Indonesian names and merges habitats', () => {
  const result = dedupeSpecies([
    {
      id: 'raw-1',
      nameId: 'Tiger',
      nameIdVerified: false,
      nameLatin: 'Panthera tigris',
      nameEn: 'Tiger',
      group: 'mamalia',
      habitats: ['darat'],
      imageUrl: 'https://example.org/old.jpg',
    },
    {
      id: 'inat-41967',
      nameId: 'Harimau',
      nameIdVerified: true,
      nameLatin: 'panthera tigris',
      nameEn: 'Tiger',
      group: 'mamalia',
      habitats: ['hutan'],
      imageUrl: 'https://example.org/new.jpg',
    },
  ]);
  assert.equal(result.length, 1);
  assert.equal(result[0].nameId, 'Harimau');
  assert.equal(result[0].nameIdVerified, true);
  assert.deepEqual(result[0].habitats.sort(), ['darat', 'hutan']);
});

test('inferHabitatsFromName avoids substring false positives like Kalimantan->manta or vulgaris->gar', () => {
  const orangutan = inferHabitatsFromName('mamalia', 'Bornean Orangutan', 'Pongo pygmaeus');
  assert.equal(orangutan.includes('laut'), false);
  assert.equal(orangutan.includes('hutan'), true);

  const octopus = inferHabitatsFromName('moluska', 'Common Octopus', 'Octopus vulgaris');
  assert.equal(octopus.includes('laut'), true);
  assert.equal(octopus.includes('air_tawar'), false);
});

test('resolveTrilingualNames never marks raw Latin title as verified Indonesian name', () => {
  const verified = resolveTrilingualNames({
    nameLatin: 'Panthera tigris',
    nameIdCandidate: 'Harimau (hewan)',
    nameEnCandidate: 'Tiger',
  });
  assert.equal(verified.nameId, 'Harimau');
  assert.equal(verified.nameIdVerified, true);

  const unverified = resolveTrilingualNames({
    nameLatin: 'Harmonia axyridis',
    nameIdCandidate: 'Harmonia axyridis',
    nameEnCandidate: 'Asian Lady Beetle',
  });
  assert.equal(unverified.nameId, 'Asian Lady Beetle');
  assert.equal(unverified.nameIdVerified, false);
});

test('formatCommonNameTitle normalizes Wikipedia sentence case while preserving reduplicated nouns', () => {
  assert.equal(formatCommonNameTitle('Kodok amerika'), 'Kodok Amerika');
  assert.equal(formatCommonNameTitle('Cangak biru besar'), 'Cangak Biru Besar');
  assert.equal(formatCommonNameTitle('kupu-kupu raja'), 'Kupu-kupu Raja');
  assert.equal(formatCommonNameTitle('laba-laba taman kuning hitam'), 'Laba-laba Taman Kuning Hitam');
  assert.equal(formatCommonNameTitle('harimau dari sumatra'), 'Harimau dari Sumatra');
});

test('detail modal helpers format labels, conservation status, and Wikipedia title order', () => {
  assert.equal(formatGroupLabel('mamalia'), 'Mamalia');
  assert.equal(formatHabitatLabel('air_tawar'), 'Air Tawar');
  assert.deepEqual(formatConservationStatus('EN'), { code: 'EN', label: 'Terancam (EN)' });
  assert.deepEqual(formatConservationStatus(undefined, 'least concern'), {
    code: 'LC',
    label: 'Risiko Rendah (LC)',
  });
  assert.equal(formatConservationStatus(undefined, ''), undefined);
  assert.deepEqual(
    buildWikiCandidates({
      nameId: 'Harimau',
      nameIdVerified: true,
      nameLatin: 'Panthera tigris',
      nameEn: 'Tiger',
    }),
    {
      idTitles: ['Harimau', 'Panthera tigris'],
      enTitles: ['Panthera tigris', 'Tiger'],
    }
  );
  assert.deepEqual(
    buildWikiCandidates({
      nameId: 'Asian Lady Beetle',
      nameIdVerified: false,
      nameLatin: 'Harmonia axyridis',
      nameEn: 'Asian Lady Beetle',
    }),
    {
      idTitles: ['Harmonia axyridis'],
      enTitles: ['Harmonia axyridis', 'Asian Lady Beetle'],
    }
  );
});
