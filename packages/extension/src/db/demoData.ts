// ============================================================
// Demo Data Seeder — Pre-populates the Library with sample
// bundles so Edge reviewers can explore without capturing
// ============================================================

import type { ToffeeBundle } from '@toffee/shared';
import { db, type StoredBundle } from './database';
import { v4 as uuid } from 'uuid';
import { gzipString, uint8ArrayToBase64 } from '../core/compression';

// ── Demo Bundle IDs (fixed so we can clean them up) ──────────

const DEMO_PREFIX = 'demo-';

interface DemoBundleSeed extends Omit<StoredBundle, 'id' | 'bundleData'> {
  bundleDataJson: ToffeeBundle;
}

const DEMO_BUNDLES_RAW: DemoBundleSeed[] = [
  {
    displayName: 'React Architecture Deep Dive',
    sourcePlatform: 'chatgpt',
    sourceModel: 'gpt-4o',
    compressionProfile: 'standard',
    tokenCountOriginal: 18420,
    tokenCountBundle: 4210,
    compressionRatio: 0.228,
    tags: ['react', 'architecture', 'frontend'],
    bundleDataJson: {
      schema_version: '1.0.0',
      bundle_id: '11111111-1111-4111-8111-111111111101',
      created_at: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
      source_platform: 'chatgpt',
      source_model: 'gpt-4o',
      capture_method: 'dom_scrape',
      summary: {
        conversation_goal: 'Design a React 19 Server Components architecture with streaming SSR and minimal client state.',
        key_decisions: [
          'Adopt RSC for all data-fetching pages',
          'Use Zustand only for client-side UI state',
          'Implement streaming SSR for initial page loads',
        ],
        ongoing_tasks: ['Evaluate tRPC vs server actions for mutations'],
        user_preferences_inferred: 'Technical, architecture-focused with concrete patterns',
        critical_context: 'Discussion about React 19 Server Components architecture, streaming SSR patterns, and the transition from client-side state management to server-first data fetching. Key decisions: use React Server Components for data-heavy pages, maintain client components for interactive elements, implement optimistic updates via useOptimistic hook.',
        suggested_continuation: 'Decide between tRPC and Next.js Server Actions for mutation handlers.',
        knowledge_gaps: ['Whether to use tRPC or server actions for mutations'],
      },
      topics: ['react', 'server-components', 'streaming-ssr'],
      snippet_count: 4,
      token_count_original: 18420,
      token_count_bundle: 4210,
      compression_ratio: 0.228,
      compression_profile: 'standard',
      hmac_sha256: '0'.repeat(64),
      display_name: 'React Architecture Deep Dive',
      version: 1,
    },
    hmacSignature: 'demo-signature-001',
    version: 1,
    createdAt: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(), // 2 hours ago
    updatedAt: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
  },
  {
    displayName: 'Python ML Pipeline Design',
    sourcePlatform: 'claude',
    sourceModel: 'claude-3.5-sonnet',
    compressionProfile: 'standard',
    tokenCountOriginal: 24650,
    tokenCountBundle: 5180,
    compressionRatio: 0.21,
    tags: ['python', 'machine-learning', 'data-pipeline'],
    bundleDataJson: {
      schema_version: '1.0.0',
      bundle_id: '11111111-1111-4111-8111-111111111102',
      created_at: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
      source_platform: 'claude',
      source_model: 'claude-3.5-sonnet',
      capture_method: 'dom_scrape',
      summary: {
        conversation_goal: 'Design an end-to-end ML pipeline for time-series forecasting using PyTorch and FastAPI.',
        key_decisions: [
          'PyTorch Lightning over raw PyTorch for training loop',
          'ONNX export for production inference',
          'Kafka for real-time data ingestion',
        ],
        ongoing_tasks: ['Benchmark GPU vs CPU inference latency at scale'],
        user_preferences_inferred: 'Production ML engineering depth with concrete stack recommendations',
        critical_context: 'Designed an end-to-end ML pipeline for time-series forecasting using PyTorch. Architecture: data ingestion (Apache Kafka) -> feature engineering (Pandas + NumPy) -> model training (PyTorch Lightning) -> serving (FastAPI + ONNX Runtime). Key insight: use sliding window approach with 30-day lookback for feature generation.',
        suggested_continuation: 'Define ONNX Runtime batching parameters and FastAPI worker concurrency.',
        knowledge_gaps: ['GPU vs CPU trade-off for inference at scale'],
      },
      topics: ['python', 'pytorch', 'time-series', 'onnx'],
      snippet_count: 6,
      token_count_original: 24650,
      token_count_bundle: 5180,
      compression_ratio: 0.21,
      compression_profile: 'standard',
      hmac_sha256: '0'.repeat(64),
      display_name: 'Python ML Pipeline Design',
      version: 1,
    },
    hmacSignature: 'demo-signature-002',
    version: 1,
    createdAt: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(), // 1 day ago
    updatedAt: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
  },
  {
    displayName: 'Kubernetes Cluster Optimization',
    sourcePlatform: 'gemini',
    sourceModel: 'gemini-1.5-pro',
    compressionProfile: 'full',
    tokenCountOriginal: 31200,
    tokenCountBundle: 6840,
    compressionRatio: 0.219,
    tags: ['kubernetes', 'devops', 'infrastructure'],
    bundleDataJson: {
      schema_version: '1.0.0',
      bundle_id: '11111111-1111-4111-8111-111111111103',
      created_at: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString(),
      source_platform: 'gemini',
      source_model: 'gemini-1.5-pro',
      capture_method: 'dom_scrape',
      summary: {
        conversation_goal: 'Optimize a 200+ pod production Kubernetes cluster to reduce cost and P99 latency.',
        key_decisions: [
          'VPA + HPA combo for intelligent autoscaling',
          'Containerd as container runtime',
          'Istio service mesh for traffic management',
        ],
        ongoing_tasks: ['Plan migration timeline for remaining stateless workloads to spot instances'],
        user_preferences_inferred: 'DevOps and SRE focus with measurable cost/latency goals',
        critical_context: 'Optimized a production K8s cluster running 200+ pods. Key changes: implemented Vertical Pod Autoscaler (VPA) alongside HPA, configured resource quotas per namespace, migrated from Docker to containerd runtime, set up Prometheus + Grafana monitoring stack. Reduced infrastructure costs by 40% while improving P99 latency.',
        suggested_continuation: 'Draft PodDisruptionBudgets and fallback node pools for spot instance workloads.',
        knowledge_gaps: ['Migration timeline for remaining workloads to spot instances'],
      },
      topics: ['kubernetes', 'autoscaling', 'observability'],
      snippet_count: 8,
      token_count_original: 31200,
      token_count_bundle: 6840,
      compression_ratio: 0.219,
      compression_profile: 'full',
      hmac_sha256: '0'.repeat(64),
      display_name: 'Kubernetes Cluster Optimization',
      version: 1,
    },
    hmacSignature: 'demo-signature-003',
    version: 1,
    createdAt: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString(), // 3 days ago
    updatedAt: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString(),
  },
];

/**
 * Seed the database with demo bundles if none with the demo prefix exist.
 * Safe to call multiple times — will not duplicate.
 */
export async function seedDemoBundles(): Promise<number> {
  try {
    // Check if demo bundles already exist
    const existing = await db.bundles
      .filter((b) => b.id.startsWith(DEMO_PREFIX))
      .count();

    if (existing > 0) {
      console.log(`[Toffee] Demo data already seeded (${existing} bundles)`);
      return 0;
    }

    // Insert demo bundles
    const entries: StoredBundle[] = await Promise.all(
      DEMO_BUNDLES_RAW.map(async (bundle, i) => {
        const rawString = JSON.stringify(bundle.bundleDataJson);
        const compressed = await gzipString(rawString);
        const base64 = uint8ArrayToBase64(compressed);

        return {
          displayName: bundle.displayName,
          sourcePlatform: bundle.sourcePlatform,
          sourceModel: bundle.sourceModel,
          compressionProfile: bundle.compressionProfile,
          tokenCountOriginal: bundle.tokenCountOriginal,
          tokenCountBundle: bundle.tokenCountBundle,
          compressionRatio: bundle.compressionRatio,
          tags: bundle.tags,
          hmacSignature: bundle.hmacSignature,
          version: bundle.version,
          createdAt: bundle.createdAt,
          updatedAt: bundle.updatedAt,
          bundleData: base64,
          id: `${DEMO_PREFIX}${uuid().slice(0, 8)}-${i}`,
        } as StoredBundle;
      })
    );

    await db.bundles.bulkPut(entries);
    console.log(`[Toffee] Seeded ${entries.length} demo bundles`);
    return entries.length;
  } catch (err) {
    console.error('[Toffee] Failed to seed demo data:', err);
    return 0;
  }
}

/**
 * Remove all demo bundles from the database.
 */
export async function clearDemoBundles(): Promise<void> {
  try {
    const demoIds = await db.bundles
      .filter((b) => b.id.startsWith(DEMO_PREFIX))
      .primaryKeys();

    if (demoIds.length > 0) {
      await db.bundles.bulkDelete(demoIds);
      console.log(`[Toffee] Cleared ${demoIds.length} demo bundles`);
    }
  } catch (err) {
    console.error('[Toffee] Failed to clear demo data:', err);
  }
}
