/**
 * 负责：runs 分类的评测演示种子数据。
 * 不负责：写入数据库、日期平移或其他分类的数据。
 * 被谁调用：eval-seed 汇总导出，eval-seed-writer 消费。
 */
import type { SeedRun, SeedConfigVersion, SeedIndexVersion } from './types.js'

export const SEED_RUNS: SeedRun[] = [
  {
    "id": "E-1042",
    "status": "running",
    "progress": 63,
    "configLabel": "v3",
    "indexLabel": "v7",
    "datasetLabel": "v4",
    "passRate": null,
    "p95Seconds": null,
    "costCny": 0.27,
    "startedAt": "2026-11-19T16:02:00+08:00",
    "stage": "生成"
  },
  {
    "id": "E-1041",
    "status": "ok",
    "progress": 100,
    "configLabel": "v3",
    "indexLabel": "v7",
    "datasetLabel": "v4",
    "passRate": 96.7,
    "p95Seconds": 6.9,
    "costCny": 0.42,
    "startedAt": "2026-11-19T14:38:00+08:00",
    "stage": ""
  },
  {
    "id": "E-1040",
    "status": "ok",
    "progress": 100,
    "configLabel": "v2",
    "indexLabel": "v7",
    "datasetLabel": "v4",
    "passRate": 93.3,
    "p95Seconds": 7.4,
    "costCny": 0.41,
    "startedAt": "2026-11-19T11:20:00+08:00",
    "stage": ""
  },
  {
    "id": "E-1039",
    "status": "err",
    "progress": 22,
    "configLabel": "v3",
    "indexLabel": "v6",
    "datasetLabel": "v4",
    "passRate": 0,
    "p95Seconds": null,
    "costCny": 0.09,
    "startedAt": "2026-11-19T10:04:00+08:00",
    "stage": ""
  },
  {
    "id": "E-1038",
    "status": "stop",
    "progress": 43,
    "configLabel": "v2",
    "indexLabel": "v6",
    "datasetLabel": "v3",
    "passRate": null,
    "p95Seconds": null,
    "costCny": 0.16,
    "startedAt": "2026-11-18T19:12:00+08:00",
    "stage": ""
  },
  {
    "id": "E-1037",
    "status": "ok",
    "progress": 100,
    "configLabel": "v2",
    "indexLabel": "v6",
    "datasetLabel": "v3",
    "passRate": 90,
    "p95Seconds": 8.1,
    "costCny": 0.44,
    "startedAt": "2026-11-18T16:40:00+08:00",
    "stage": ""
  }
]

export const SEED_CONFIG_VERSIONS: SeedConfigVersion[] = [
  {
    "label": "v3",
    "note": "阈值 0.35 · 生成 1200",
    "createdBy": "RT",
    "current": true,
    "createdAt": "2026-11-19T16:02:00+08:00"
  },
  {
    "label": "v2",
    "note": "阈值 0.30 · 生成 1000",
    "createdBy": "RT",
    "current": false,
    "createdAt": "2026-11-17T18:20:00+08:00"
  },
  {
    "label": "v1",
    "note": "初始版本",
    "createdBy": "RT",
    "current": false,
    "createdAt": "2026-11-16T09:40:00+08:00"
  }
]

export const SEED_INDEX_VERSIONS: SeedIndexVersion[] = [
  {
    "label": "v7",
    "embedding": "Qwen3-Embedding-0.6B",
    "dimensions": 1024,
    "chunkSize": 420,
    "overlap": 60,
    "documentCount": 30,
    "chunkCount": 1284,
    "storageBytes": 1932735283,
    "status": "ok",
    "current": true,
    "createdAt": "2026-11-19T15:58:00+08:00"
  },
  {
    "label": "v6",
    "embedding": "Qwen3-Embedding-0.6B",
    "dimensions": 1024,
    "chunkSize": 420,
    "overlap": 60,
    "documentCount": 30,
    "chunkCount": 1276,
    "storageBytes": 1932735283,
    "status": "ok",
    "current": false,
    "createdAt": "2026-11-17T22:14:00+08:00"
  },
  {
    "label": "v5",
    "embedding": "qwen3-embedding-8b",
    "dimensions": 1024,
    "chunkSize": 420,
    "overlap": 60,
    "documentCount": 30,
    "chunkCount": 1268,
    "storageBytes": 1932735283,
    "status": "ok",
    "current": false,
    "createdAt": "2026-11-17T02:40:00+08:00"
  },
  {
    "label": "v4",
    "embedding": "qwen3-embedding-8b",
    "dimensions": 1024,
    "chunkSize": 380,
    "overlap": 50,
    "documentCount": 26,
    "chunkCount": 1042,
    "storageBytes": 1932735283,
    "status": "ok",
    "current": false,
    "createdAt": "2026-11-16T10:22:00+08:00"
  }
]
