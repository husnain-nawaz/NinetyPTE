import { getMockPresetPlans } from '../../shared/mockPresetPlans.js';

// Setup drafts predate the deterministic presets. Match their original IDs and state,
// so a test a staff member has edited or published is not mistaken for a sample.
const setupDrafts = [
  ['55ac7f61-859b-49ae-88cb-4e3e6cf544ae', 'Full Mock - Easy'],
  ['d1808f5b-0c4e-421c-86bb-b8edbff58db1', 'Full Mock - Medium'],
  ['7383154b-19ef-494b-afec-ecc855a77999', 'Full Mock - Difficult'],
  ['f79dc5ae-078c-41ab-91a1-49521a5277c0', 'Full Mock · Medium'],
  ['d10d57d4-bde0-4b7d-9c01-035f98a787de', 'Speaking Sectional - Medium'],
  ['ec85e181-979f-4f02-8f48-d8098cf6f032', 'Writing Sectional - Medium'],
  ['4acd399b-e26c-4f46-9c72-00c6d4e17b21', 'Reading Sectional - Medium'],
  ['b3d6fde3-32d8-4bdf-87ee-e341a510d0f1', 'Listening Sectional - Medium'],
  ['6fbcbe38-5885-40cf-86a4-4a1e260472d4', 'Speaking Timed Sectional - Medium'],
  ['7c02bdf0-363c-4382-923e-c8fe0557de2b', 'Writing Timed Sectional - Medium'],
  ['3c4154fa-3f1a-4ec7-92de-51e91ca6df06', 'Reading Timed Sectional - Medium'],
  ['07d56974-0cb7-4e91-b4e5-de16c8107f55', 'Listening Timed Sectional - Medium'],
];

export async function retireMockSamples(source) {
  const presets = ['core', 'academic'].flatMap(getMockPresetPlans);
  const samples = [
    ...presets.map(({ blueprintCode, title }) => [blueprintCode, title, 3]),
    ...setupDrafts.map(([id, title]) => [`apex-mock-${id}`, `PTE Core ${title}`, 1]),
  ];
  await source.query(`UPDATE mock_blueprints SET archived_at = UTC_TIMESTAMP(), is_active = 0
    WHERE archived_at IS NULL AND (
      blueprint_code IN ('core-full-free', 'academic-full-free')
      OR (${samples.map(([, , revision]) => `(blueprint_code = ? AND BINARY title = ? AND
        CASE WHEN JSON_VALID(sections_json) THEN CAST(JSON_UNQUOTE(JSON_EXTRACT(sections_json, '$.revision')) AS UNSIGNED) END = ?${revision === 1 ? ' AND is_active = 0' : ''})`).join(' OR ')})
    )`, samples.flat());
}
