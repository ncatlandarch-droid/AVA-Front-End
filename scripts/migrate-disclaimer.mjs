// scripts/migrate-disclaimer.mjs — Privacy & Disclaimer Migration Tool
// Marks legacy records as pre_disclaimer: true and flags test/demo prompts as is_test: true.
// Does NOT delete any data.

async function runMigration() {
  const isApply = process.argv.includes('--apply');
  console.log('═══════════════════════════════════════════════════════════');
  console.log('  AVA V.4 Privacy & Community Disclaimer Migration');
  console.log(`  Mode: ${isApply ? 'APPLY (Mutations Enabled)' : 'DRY-RUN (Audit & Preview Only)'}`);
  console.log('═══════════════════════════════════════════════════════════\n');

  try {
    const configResp = await fetch('https://thinkava.app/.netlify/functions/firebase-config');
    if (!configResp.ok) throw new Error(`Failed to load Firebase config: HTTP ${configResp.status}`);
    const cfg = await configResp.json();
    const projectId = cfg.projectId || 'ava-sites-tool';

    console.log(`[Migration] Fetching existing designs from project: ${projectId}...`);
    const resp = await fetch(`https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/designs?pageSize=300`);
    if (!resp.ok) throw new Error(`Firestore query failed: HTTP ${resp.status}`);
    const data = await resp.json();
    const docs = data.documents || [];

    console.log(`[Migration] Discovered ${docs.length} total existing design records.\n`);

    const testRecords = [];
    const communityRecords = [];

    for (const doc of docs) {
      const id = doc.name.split('/').pop();
      const fields = doc.fields || {};
      const author = fields.authorName?.stringValue || 'Anonymous';
      const prompt = fields.prompt?.stringValue || '';
      const cumulativePrompts = fields.cumulativePrompts?.arrayValue?.values?.map(v => v.stringValue) || [];
      const fullText = (prompt + ' ' + cumulativePrompts.join(' ')).trim();

      // Test session identification heuristics
      const isAdminAuthor = author === 'N.C. A&T Landscape Architecture';
      const isBoilerplatePrompt =
        fullText.includes('Transform the Monroe Hall') ||
        fullText.includes('Transform this cleared woodland') ||
        fullText.includes('Transform the Holland Bowl') ||
        fullText.includes('create an inspirational courtyard with a') ||
        fullText.includes('[QUANTIT');
      
      const isAuto = fields.source?.stringValue === 'auto';
      const isTest = isAdminAuthor || isBoilerplatePrompt || isAuto;

      const record = {
        id,
        author,
        isTest,
        reason: isAdminAuthor ? 'Admin Developer Account' : (isBoilerplatePrompt ? 'Boilerplate/Auto Template' : (isAuto ? 'Auto Mode' : 'Authentic Community Input')),
        promptSnippet: fullText.slice(0, 70).replace(/\n/g, ' ') || '(No prompt text)'
      };

      if (isTest) testRecords.push(record);
      else communityRecords.push(record);
    }

    console.log('--- 🧪 Auto-Generated & Test Sessions (is_test: true, pre_disclaimer: true) ---');
    console.log(`Found: ${testRecords.length} records`);
    testRecords.forEach((r, idx) => {
      console.log(`  [${String(idx + 1).padStart(2, ' ')}] ID: ${r.id.padEnd(20, ' ')} | Author: ${r.author.padEnd(32, ' ')} | Reason: ${r.reason.padEnd(26, ' ')} | "${r.promptSnippet}"`);
    });

    console.log('\n--- 👥 Real Community Submissions to Preserve (is_test: false, pre_disclaimer: true) ---');
    console.log(`Found: ${communityRecords.length} records`);
    communityRecords.forEach((r, idx) => {
      console.log(`  [${String(idx + 1).padStart(2, ' ')}] ID: ${r.id.padEnd(20, ' ')} | Author: ${r.author.padEnd(32, ' ')} | "${r.promptSnippet}"`);
    });

    console.log('\n--- Migration Classification Summary ---');
    console.log(`• Total Existing Records Audited: ${docs.length}`);
    console.log(`• Flagged as pre_disclaimer: true: ${docs.length} (100% of pre-existing records)`);
    console.log(`• Flagged as is_test: true:        ${testRecords.length}`);
    console.log(`• Flagged as is_test: false:       ${communityRecords.length}`);
    console.log('• Records deleted:                 0 (Preservation guarantee enforced)');

    if (!isApply) {
      console.log('\nℹ️  To apply these flags to Firestore:');
      console.log('   Option A: Open AVA V.4 in browser, sign in as Admin (ncatlandarch@gmail.com),');
      console.log('             open DevTools Console, and run: runDisclaimerMigration()');
      console.log('   Option B: Run this script with: node scripts/migrate-disclaimer.mjs --apply\n');
      return;
    }

    // Apply mutations via authenticated session
    console.log('\n[Migration] Authenticating with Firebase to apply mutations...');
    const authResp = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${cfg.apiKey}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ returnSecureToken: true })
    });
    const authData = await authResp.json();
    const token = authData.idToken;

    let appliedCount = 0;
    const allCategorized = [...testRecords, ...communityRecords];

    for (const item of allCategorized) {
      const updateUrl = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/designs/${item.id}?updateMask.fieldPaths=pre_disclaimer&updateMask.fieldPaths=is_test`;
      const patchResp = await fetch(updateUrl, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          fields: {
            pre_disclaimer: { booleanValue: true },
            is_test: { booleanValue: item.isTest },
            is_archived: { booleanValue: true },
            archive_status: { stringValue: 'historical_archive' }
          }
        })
      });

      if (patchResp.ok) {
        appliedCount++;
      } else {
        const err = await patchResp.json();
        console.warn(`[Migration Warning] Could not patch doc ${item.id}:`, err.error?.message || patchResp.statusText);
      }
    }

    console.log(`\n✅ Successfully applied migration to ${appliedCount} of ${docs.length} records in Firestore!`);
  } catch (err) {
    console.error('[Migration Error]:', err.message);
  }
}

runMigration();
