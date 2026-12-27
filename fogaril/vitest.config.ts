import { defineConfig } from "vitest/config";
// Los archivos se llaman *.check.ts para que la batería de pruebas de la raíz del repo no los tome como suyos.
export default defineConfig({ test: { include: ["tests/**/*.check.ts"], testTimeout: 30_000 } });
