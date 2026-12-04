'use strict';

/**
 * Compare generated and committed license inventories without treating the
 * commit that happened to carry the inventory as reproducible content.
 *
 * source.commit is provenance metadata and can legitimately change when a PR
 * is squash-merged. The SBOM's content identity remains enforced separately
 * by verify-sbom.js through source.gitBlobSha == HEAD:<sbom path>, plus the
 * committed/working-tree blob checks. Every other inventory field is exact.
 */
function normalizedInventory(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('SBOM_INVENTORY_OBJECT_INVALID');
  }
  const copy = structuredClone(value);
  if (!copy.source || typeof copy.source !== 'object' || Array.isArray(copy.source)) {
    throw new Error('SBOM_INVENTORY_SOURCE_INVALID');
  }
  if (typeof copy.source.commit !== 'string' || !/^[a-f0-9]{40}$/.test(copy.source.commit)) {
    throw new Error('SBOM_INVENTORY_SOURCE_COMMIT_INVALID');
  }
  copy.source.commit = '<SOURCE_COMMIT_SHA>';
  return JSON.stringify(copy, null, 2) + '\n';
}

function inventoryBytesEqualIgnoringSourceCommit(committedBytes, regeneratedBytes) {
  let committed;
  let regenerated;
  try {
    committed = JSON.parse(Buffer.from(committedBytes).toString('utf8'));
    regenerated = JSON.parse(Buffer.from(regeneratedBytes).toString('utf8'));
  } catch {
    return false;
  }
  try {
    return normalizedInventory(committed) === normalizedInventory(regenerated);
  } catch {
    return false;
  }
}

module.exports = { normalizedInventory, inventoryBytesEqualIgnoringSourceCommit };
