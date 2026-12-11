// The parts of Monaco `sql/load-monaco.ts` bundles. The package types only its main entry;
// the editor core exports the same API.
declare module "monaco-editor/esm/vs/editor/edcore.main.js" {
  export * from "monaco-editor";
}
declare module "monaco-editor/esm/vs/basic-languages/sql/sql.contribution.js";
