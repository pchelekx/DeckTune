import deckyPlugin from "@decky/rollup";
import { minify } from "terser";

const config = deckyPlugin();
// The installation ZIP contains no source maps. Keep them for watch builds only.
if (!process.env.ROLLUP_WATCH) {
  config.output.sourcemap = false;
  delete config.output.sourcemapPathTransform;
  config.plugins.push({
    name: "minify-release",
    async renderChunk(code) {
      const result = await minify(code, { module: true, ecma: 2020 });
      return { code: result.code, map: null };
    },
  });
}
export default config;
