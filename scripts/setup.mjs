/**
 * Zillions one-time setup script — Storage Buckets only.
 *
 * Run this if the Supabase migration (005_storage_buckets_and_gildan.sql)
 * was applied but storage.buckets isn't accessible via SQL in your plan,
 * OR as a local alternative to running the migration.
 *
 *   node scripts/setup.mjs
 *
 * Products and print areas are seeded via SQL migrations 003–005.
 */

import { createClient } from "@supabase/supabase-js";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "https://paiooahgaalwhhdwocel.supabase.co";
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SERVICE_ROLE_KEY) {
  console.error("Missing SUPABASE_SERVICE_ROLE_KEY env var. Add it to .env.local and source it first:");
  console.error("  export $(grep -v '^#' .env.local | xargs) && node scripts/setup.mjs");
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
});

const BUCKETS = [
  {
    id: "design-uploads",
    fileSizeLimit: 50 * 1024 * 1024,
    allowedMimeTypes: [
      "image/png",
      "image/jpeg",
      "image/gif",
      "image/svg+xml",
      "application/pdf",
      "application/postscript",
      "image/vnd.adobe.photoshop",
    ],
  },
  {
    id: "canvas-renders",
    fileSizeLimit: 10 * 1024 * 1024,
    allowedMimeTypes: ["image/png"],
  },
];

async function main() {
  console.log("Zillions Storage Bucket Setup");
  console.log(`Project: ${SUPABASE_URL}\n`);

  for (const bucket of BUCKETS) {
    const { data: existing } = await supabase.storage.getBucket(bucket.id);
    if (existing) {
      console.log(`✓ ${bucket.id} already exists`);
      continue;
    }

    const { error } = await supabase.storage.createBucket(bucket.id, {
      public: false,
      fileSizeLimit: bucket.fileSizeLimit,
      allowedMimeTypes: bucket.allowedMimeTypes,
    });

    if (error) {
      console.error(`✗ ${bucket.id}: ${error.message}`);
    } else {
      const mb = bucket.fileSizeLimit / 1024 / 1024;
      console.log(`✓ ${bucket.id} created — private, ${mb} MB max`);
    }
  }

  console.log("\nDone.");
}

main().catch((err) => {
  console.error("Setup failed:", err);
  process.exit(1);
});
