// Package entry for other workspace packages (@fm/sync-tests). The composition root is src/main.ts.
export { createServerApp, type Connection, type ServerApp, type ServerAppDeps, type Session } from "./app/server-app";
export { createInMemoryRepository, type InMemoryRepository } from "./app/testing";
export { domainValidator } from "./adapters/domain-validator";
export type { ChangesetValidator, ProjectRepository, ProjectState } from "./app/ports";
// The sample houses and their seeding, for the camera clearance test in @fm/sync-tests (camera3d.45).
export { SAMPLES, type Sample } from "../scripts/samples";
export { seedProject } from "../scripts/seed-kit";
// A large drawing written at once, for the tests of large drawings in @fm/mcp (dormerfix item 3).
export { seedDocument } from "../scripts/seed-grid";
