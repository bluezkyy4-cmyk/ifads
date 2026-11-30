function summarizeGunEvidenceAttention(rows = []) {
  const pendingRows = (Array.isArray(rows) ? rows : []).filter((row) => (
    row?.dispatchRequired === true
    && !row?.fired
    && (!row?.latest || row?.stale === true || row?.requiresRecheck === true)
  ));
  return {
    attentionRequired: pendingRows.length > 0,
    pendingCount: pendingRows.length,
    staleCount: pendingRows.filter((row) => row?.stale === true || row?.requiresRecheck === true).length,
  };
}

module.exports = { summarizeGunEvidenceAttention };
