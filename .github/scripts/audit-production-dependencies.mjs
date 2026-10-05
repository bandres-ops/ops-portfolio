import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const policy = JSON.parse(readFileSync(path.join(repoRoot, '.github/security/dependency-audit-baseline.json'), 'utf8'));
const ranks = { low: 1, moderate: 2, high: 3, critical: 4 };
const projects = Object.keys(policy.packages);

export const findNewBlockingAdvisories = (audit, known = {}) => {
  const changes = [];
  for (const [packageName, vulnerability] of Object.entries(audit.vulnerabilities || {})) {
    for (const advisory of vulnerability.via || []) {
      if (typeof advisory === 'string' || !['high', 'critical'].includes(advisory.severity)) continue;
      const id = advisory.url?.match(/GHSA-[\w-]+/)?.[0];
      if (!id) {
        changes.push({ packageName, id: 'unidentified advisory', severity: advisory.severity });
        continue;
      }
      const baselineSeverity = known[id];
      if (!baselineSeverity || ranks[advisory.severity] > ranks[baselineSeverity]) {
        changes.push({ packageName, id, severity: advisory.severity });
      }
    }
  }
  return changes;
};

const selfTest = () => {
  const known = { 'GHSA-known-1234-abcd': 'high' };
  const makeAudit = (severity, url) => ({
    vulnerabilities: { sample: { via: [{ severity, url }] } },
  });
  if (findNewBlockingAdvisories(makeAudit('high', 'https://github.com/advisories/GHSA-known-1234-abcd'), known).length) {
    throw new Error('Known HIGH baseline should pass.');
  }
  if (!findNewBlockingAdvisories(makeAudit('high', 'https://github.com/advisories/GHSA-new-1234-abcd'), known).length) {
    throw new Error('A new HIGH advisory should fail.');
  }
  if (!findNewBlockingAdvisories(makeAudit('critical', 'https://github.com/advisories/GHSA-critical-1234-abcd'), known).length) {
    throw new Error('A new CRITICAL advisory should fail.');
  }
  if (!findNewBlockingAdvisories(makeAudit('critical', 'https://github.com/advisories/GHSA-known-1234-abcd'), known).length) {
    throw new Error('Severity escalation from HIGH to CRITICAL should fail.');
  }
  console.log('Dependency audit policy self-test passed: known baseline accepted; new HIGH/CRITICAL and severity escalation rejected.');
};

if (process.argv.includes('--self-test')) {
  selfTest();
  process.exit(0);
}

let failed = false;
for (const directory of projects) {
  const result = spawnSync('npm', ['audit', '--omit=dev', '--audit-level=high', '--json'], {
    cwd: path.join(repoRoot, directory),
    encoding: 'utf8',
    maxBuffer: 20 * 1024 * 1024,
  });
  let audit;
  try {
    audit = JSON.parse(result.stdout);
  } catch {
    console.error(`Dependency audit failed for ${directory}: npm did not return valid audit JSON (exit ${result.status ?? 'signal'}).`);
    failed = true;
    continue;
  }

  if (!audit.metadata?.vulnerabilities || result.error || (result.status !== 0 && result.status !== 1)) {
    console.error(`Dependency audit failed for ${directory}: registry or npm error (exit ${result.status ?? 'signal'}).`);
    failed = true;
    continue;
  }

  const known = policy.packages[directory];
  const newAdvisories = findNewBlockingAdvisories(audit, known);
  const counts = audit.metadata.vulnerabilities;
  console.log(`${directory}: ${counts.high || 0} HIGH, ${counts.critical || 0} CRITICAL; ${newAdvisories.length} new/escalated blocking advisories.`);
  for (const finding of newAdvisories) {
    console.error(`  ${finding.severity.toUpperCase()} ${finding.id} in ${finding.packageName}`);
  }
  if (newAdvisories.length) failed = true;
}

if (failed) process.exit(1);
