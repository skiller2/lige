import { build } from "esbuild";

const buildOptions = {
  entryPoints: {
    mess: "src/index.ts",
    // Worker de pdfjs al lado de mess.mjs, de la misma versión que la librería (igual que back)
    "pdf.worker": "node_modules/pdfjs-dist/build/pdf.worker.min.mjs"
  },
  bundle: true,
  outdir: "dist",
  outExtension: { ".js": ".mjs" },
  format: "esm",
  target: "esnext",
  platform: "node",
  logLevel: "info",
  loader:{'.node':'copy'},
  external: ['sharp'],
  banner: {
    js: `
    
    import { createRequire as topLevelCreateRequire } from 'module'
    const require = topLevelCreateRequire(import.meta.url)

    const __dirname = import.meta.dirname
    
    `,
  },
};

await build({
  ...buildOptions,
});
