/** @type {import('@expo/fingerprint').Config} */
module.exports = {
  // The Gradle flags (e.g. target ABIs) live in the workflow, so a change there
  // must also produce a new native build.
  extraSources: [
    { type: 'file', filePath: '.github/workflows/ci.yml', reasons: ['native build flags'] },
  ],
};
