// Fails when the env file used for a release build has a non-https API_BASE_URL.
const fs = require('fs');
const file = process.argv[2] || '.env.production';
const m = fs.readFileSync(file, 'utf8').match(/^API_BASE_URL=(.*)$/m);
if (!m || !/^https:\/\//i.test(m[1].trim())) {
  console.error(`${file}: API_BASE_URL must be set and use https`);
  process.exit(1);
}
console.log(`${file}: API_BASE_URL ok`);
