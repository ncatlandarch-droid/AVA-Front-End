// scripts/count-emails.mjs — Privacy Audit Tool
// Reports aggregate counts of records holding email addresses without logging any personal data.
// Read-only; performs zero mutations, zero deletions, and deploys no security rules.

async function runAudit() {
  try {
    const configResp = await fetch('https://thinkava.app/.netlify/functions/firebase-config');
    if (!configResp.ok) throw new Error(`Failed to load Firebase config: HTTP ${configResp.status}`);
    const cfg = await configResp.json();
    const projectId = cfg.projectId || 'ava-sites-tool';

    console.log(`[Privacy Audit] Auditing Firestore project: ${projectId} (Read-only count)`);

    // 1. Audit 'designs' collection
    const designsResp = await fetch(`https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/designs?pageSize=200`);
    const designsData = await designsResp.json();
    const designDocs = designsData.documents || [];
    let designEmailCount = 0;

    for (const doc of designDocs) {
      const email = doc.fields?.authorEmail?.stringValue;
      if (email && email.trim().length > 0) {
        designEmailCount++;
      }
    }

    // 2. Audit 'contributions' collection
    const contribsResp = await fetch(`https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/contributions?pageSize=200`);
    const contribsData = await contribsResp.json();
    const contribDocs = contribsData.documents || [];
    let contribEmailCount = 0;

    for (const doc of contribDocs) {
      const email = doc.fields?.authorEmail?.stringValue;
      if (email && email.trim().length > 0) {
        contribEmailCount++;
      }
    }

    console.log('\n--- Privacy Audit Summary ---');
    console.log(`• Designs collection: ${designEmailCount} of ${designDocs.length} records hold an email address.`);
    console.log(`• Contributions collection: ${contribEmailCount} of ${contribDocs.length} records hold an email address.`);
    console.log('• Total records containing emails: ' + (designEmailCount + contribEmailCount));
    console.log('• Status: Zero emails logged or exposed; count-only audit complete.\n');
  } catch (err) {
    console.error('[Privacy Audit Error]:', err.message);
  }
}

runAudit();
